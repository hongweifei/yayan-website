---
title: "Targets, Cross-Compilation, and Bare Metal"
description: "The built-in native backend writes executables for seven targets directly, covering external-function ABIs, ELF, PE, and Mach-O imports, the bare-metal Limine image, and cross-compilation tools."
group: internals
order: 9
updated: 2026-12-18
---

# Targets, Cross-Compilation, and Bare Metal

This page describes Yayan 0.51, the current release (0.50 is the previous release). The built-in native backend writes target executables directly, with no external toolchain, compiler, assembler, or linker. Omitting `--目标` or writing `宿主` builds for the host; `system-architecture` or `裸机` selects cross or bare-metal compilation.

## The seven targets

| Target | Architecture | System | Output format |
| --- | --- | --- | --- |
| `windows-x86_64` | x86_64 | windows | PE32+ |
| `windows-aarch64` | aarch64 | windows | PE32+ |
| `linux-x86_64` | x86_64 | linux | ELF64 |
| `linux-aarch64` | aarch64 | linux | ELF64 |
| `macos-x86_64` | x86_64 | macos | Mach-O 64 |
| `macos-arm64` | aarch64 | macos | Mach-O 64 |
| `裸机` | x86_64 | baremetal | ELF64 |

Without `-o`, `编译` replaces the source extension with the target suffix: `.exe` on Windows, `.elf` on bare metal, none on Linux and macOS. `原生支持组合()` in `后端/公共/目标校验.d` is the single source of the capability matrix. `运行` and `测试` do not execute cross-target products; they return exit code 1.

## External functions and calling conventions

An external function is declared with `由外部提供`, has only a signature, and limits parameters and return types to `空`, `数值`, `整数`, `长整数`, `地址`, `字节`, and `真伪`. `外部名是“……”` names the imported symbol; `库名!符号名` (`library!symbol`) puts the dynamic library before `!` and the symbol after it; without `外部名`, the Yayan function name is the import symbol. Calls unbox arguments to scalars by native ABI and box the result back: `数值` is IEEE 754 double, `整数` signed 32-bit, `长整数` signed 64-bit, `地址` unsigned 64-bit, `字节` unsigned 8-bit, `真伪` zero or non-zero, and `空` has no return.

| Platform | Calling convention | Integer arguments | Floating-point arguments | Excess arguments |
| --- | --- | --- | --- | --- |
| Linux and macOS x86_64 | System V AMD64 | 6 integer registers | 8 vector registers; `al` = count used | Passed on the stack |
| Windows x86_64 | Microsoft x64 | `rcx`, `rdx`, `r8`, `r9`, `xmm0`–`xmm3` for the first 4 arguments by position | As on the left | Stack; caller reserves 32-byte shadow space |
| AArch64 | AAPCS64 | 8 general-purpose registers | 8 vector registers | Passed on the stack |

```雅言
输出字符由外部提供，接受字符（整数），返回整数，外部名是“putchar”。

结果（整数）为以六十五求输出字符。
输出结果。
```

This prints `A65` on PE, ELF, and Mach-O targets.

## Import mechanisms by format

| Format | Library name | Default when empty | Call mechanism |
| --- | --- | --- | --- |
| PE32+ | DLL name | `ucrtbase.dll` | Import table and import address table, grouped by DLL |
| ELF64 | `DT_NEEDED` name | `libc.so.6` | GOT, GLOB_DAT relocations, PLT stubs |
| Mach-O 64 | Dynamic library load path | `libSystem.B.dylib` | GOT, bind stream, stubs |

Linux ELF64 programs with imports receive `PT_PHDR`, `PT_INTERP`, RX and RW `PT_LOAD` segments, `PT_DYNAMIC`, and a non-executable `PT_GNU_STACK`. The dynamic section carries string and symbol tables, deduplicated `DT_NEEDED` entries in first-occurrence order, SysV `DT_HASH`, and GLOB_DAT relocations in `.rela.dyn` (type 6 on x86_64, type 1025 on AArch64). Each import gets a GOT slot and a PLT stub; `外部导入` resolves to the PLT stub and `导入槽` to the GOT slot. Dynamic executables are `ET_EXEC`, bound immediately through GLOB_DAT, and are not PIE. Bare metal forbids external imports. On Linux and macOS, an external name of exactly `__syscall` lowers to a system-call instruction (first argument = call number).

PE emits an import table grouped by DLL, defaults an empty library to `ucrtbase.dll`, and supports x86_64 and AArch64. Mach-O emits imports, a GOT, a bind stream, and stubs, adds an ARM64 ad-hoc code signature, and defaults an empty library to `libSystem.B.dylib`.

## Bare-metal target

`--目标 裸机` produces an x86_64 bare-metal ELF64 image loaded at `0xffffffff80000000`. The entry stub enables x87 and SSE (clears EM and TS in CR0, sets MP, sets OSFXSR and OSXMMEXCPT in CR4, runs `fninit`) and then sets the stack pointer. The writable segment reserves a 64 MiB heap at `0xffffffff81000000..0xffffffff85000000` (offset `0x01000000`) and a 64 KiB stack with top `0xffffffff85010000`. `运行库/平台/BareMetal/平台.雅` writes standard output, standard error, and diagnostics to COM1 (115200 baud, 8N1) and reports exit status through QEMU's `isa-debug-exit` port `0x501`.

`构建 --目标 裸机` always produces `.elf` and, when Limine and xorriso are available, an `.iso` of the same name containing `boot/kernel.elf`, `boot/limine/limine.conf`, `limine-bios-cd.bin`, `limine-bios.sys`, and `limine-uefi-cd.bin`. `limine bios-install` writes BIOS boot; configuration is `protocol: limine` and `kernel_path: boot():/boot/kernel.elf`. Missing tools still yield a successful ELF build.

`运行 --目标 裸机` and `测试 --目标 裸机` boot the ISO in QEMU with `-M q35`, 256 MiB default memory, `-cdrom`, `-boot d`, `-serial stdio`, `-display none`, `-monitor none`, `-no-reboot`, and `isa-debug-exit,iobase=0x501,iosize=0x04`. Tool paths use `YAYAN_LIMINE`/`雅言LIMINE`, `YAYAN_XORRISO`/`雅言XORRISO`, and `YAYAN_QEMU`/`雅言QEMU`; `YAYAN_QEMU_MEMORY`/`雅言QEMU内存` sets memory. Platform defaults are checked before `PATH` when unset. `编译 --目标 裸机` needs no tools.

## Cross-compilation and developer tools

User programs cross-compile directly with the built-in native backend, with no external toolchain:

```sh
雅言 编译 源/主程序.雅 --目标 linux-x86_64 -o 主程序
雅言 编译 源/主程序.雅 --target windows-aarch64 -o 主程序.exe
```

For `转译`, `--目标` selects the runtime and platform adapter only with `--最终`; `--调试` leaves output unchanged and `--发布` disables assertion primitives.

Cross-building the compiler itself is a separate developer tool: `dub run --config=交叉构建 -- --目标 linux-x86_64`. Using LDC and zig, it supports `linux-x86_64` and `linux-aarch64`: download the current LDC source into `构建/交叉/<target>/源码`; use zig as the cross toolchain driver to build the target druntime and phobos; compile the core sources and entry with `ldc2 -mtriple` and link with zig into `构建/交叉/雅言-<target>`. Windows and musl targets are excluded. This tool is unrelated to user-program compilation.

## Further reading

- [Functions and calling](/docs/spec-06/) (Chinese spec)
- [Command-Line Reference](/en/docs/cli/)
- [Runtime and Memory Management](/en/docs/runtime/)
