---
title: "A Native Backend Without External Toolchains: Seven Targets, Written from Scratch"
summary: "Yayan's native backend emits PE32+, ELF64 and Mach-O 64 executables for seven targets without calling an external compiler, assembler or linker, including a bare-metal x86_64 image that boots under QEMU."
date: 2026-12-14
category: engineering
tags: ["Engineering", "Backend"]
author: "Yayan Team"
cover: native
featured: false
---

When Yayan compiles a program, no external compiler, assembler, or linker runs behind the scenes. The compiler carries its own x86_64 and AArch64 backends, an image-material layer, and writers for PE32+, ELF64, and Mach-O 64. A Yayan installation needs no native toolchain: the compiler is a single executable. Building the compiler itself still uses DUB with DMD or LDC.

## The Backend Is a Plugin

The pipeline hands a backend a target-independent intermediate representation already merged, linked, verified, optimized, root-planned, and verified again. The `编译后端` interface in `源/核心/后端/接口/编译后端.d` defines the identifier (`原生`/`native`, `LLVM`/`llvm`), capability queries, and `生成可执行文件`, which receives the linked module, target, and build mode and returns executable bytes.

The registry rejects empty or duplicate registrations. The built-in registry currently registers only the native backend. LLVM can be added by implementing `编译后端` and registering it in `后端/内置.d`. Until then, selecting `LLVM` through the manifest or `--backend` fails before source analysis and IR generation, lists `原生` as available, and writes no output. The `check`, `transpile`, and `ast` commands reject `--backend`.

## Two Architectures, Three Formats, Seven Targets

Architecture backends emit image materials: code, text, data, fixups, globals, and external import requests. x86_64 and AArch64 each have their own encoder and implementation; AArch64 also has floating-point helpers. Shared modules handle target validation, slot and call layout, import planning, bare-metal layout, and hot word-slot registers.

| Target | Architecture | System | Output |
| --- | --- | --- | --- |
| `windows-x86_64` | x86_64 | Windows | PE32+ |
| `windows-aarch64` | AArch64 | Windows | PE32+ |
| `linux-x86_64` | x86_64 | Linux | ELF64 |
| `linux-aarch64` | AArch64 | Linux | ELF64 |
| `macos-x86_64` | x86_64 | macOS | Mach-O 64 |
| `macos-arm64` | AArch64 | macOS | Mach-O 64 |
| `裸机` (`bare`) | x86_64 | bare metal | ELF64 |

Cross-compilation is one flag:

```sh
雅言 编译 源/主程序.雅 --目标 linux-x86_64 -o 主程序
雅言 编译 源/主程序.雅 --target windows-aarch64 -o 主程序.exe
```

`run` and `test` do not execute cross-target products; they return exit code 1 with a message.

Hot word slots are register-allocated per function. Only word slots are considered, never value slots; parameter slots, the return slot, and sources of `返回` or `取槽地址` are excluded, and slots accessed fewer than three times stay in memory. The planner in `后端/公共/寄存器分配.d` assigns pool indices; each architecture maps them to callee-saved registers and saves or restores them in its frame. The x86_64 pool holds five registers (`rbx`, `r12`–`r15`); AArch64 uses up to ten. Stack frames larger than one 4 KiB page are probed page by page on both architectures.

## Linking Without a Linker

External functions are declared with a signature and no body under `由外部提供`. A symbol may name its library as `库名!符号名`. The format gives the library field its meaning and supplies a default when it is empty:

| Format | Library field | Default | Import mechanism |
| --- | --- | --- | --- |
| PE32+ | DLL name | `ucrtbase.dll` | import table and import address table |
| Mach-O 64 | install path | `libSystem.B.dylib` | GOT, bind stream, and stubs |
| ELF64 | `DT_NEEDED` name | `libc.so.6` | GOT, GLOB_DAT relocations, and PLT stubs |

Linux ELF64 dynamic executables receive `PT_PHDR`, `PT_INTERP`, RX and RW `PT_LOAD` segments, `PT_DYNAMIC`, and a non-executable `PT_GNU_STACK`. The dynamic section carries a string table, symbol table, SysV `DT_HASH`, deduplicated `DT_NEEDED`, `DT_DEBUG`, and `.rela.dyn` GLOB_DAT relocations (type 6 on x86_64, 1025 on AArch64). Each import gets a GOT slot and a PLT stub: `jmp [rip+disp32]` on x86_64, ADRP/LDR/BR on AArch64. The result is a non-PIE `ET_EXEC` bound immediately through GLOB_DAT. Without imports the output is a static `ET_EXEC`; bare metal forbids external imports.

PE groups its import table by DLL. Mach-O writes imports, GOT entries, a bind stream, and an ARM64 ad-hoc code signature. External calls follow the target ABI, unboxing scalar arguments and boxing the return value. On Linux and macOS, an external named `__syscall` lowers to a system call instruction, which platform adapters use to implement the runtime.

A small program declares `putchar`, calls it, and prints the result:

```雅言
输出字符由外部提供，接受字符（整数），返回整数，外部名是“putchar”。

结果（整数）为以六十五求输出字符。
输出结果。
```

On PE, ELF, and Mach-O targets it prints `A`, then `65`.

## Bare Metal at 0xffffffff80000000

`--target bare` produces an x86_64 ELF64 image loaded at `0xffffffff80000000`. Its entry stub enables x87/SSE and initializes the FPU before setting the stack pointer. The writable mapping reserves a 64 MiB heap at offset `0x01000000` (`0xffffffff81000000`–`0xffffffff85000000`) and a 64 KiB stack topped at `0xffffffff85010000`. The bare-metal adapter in `运行库/平台/BareMetal/平台.雅` writes standard output, standard error, and runtime diagnostics to the COM1 serial port at 115200 baud, 8N1, and reports exit status through QEMU's `isa-debug-exit` device on port `0x501`.

A project build with `--target bare` always produces the ELF. When Limine and xorriso are available it also produces an ISO with `boot/kernel.elf`, `boot/limine/limine.conf`, the Limine BIOS and UEFI CD files, and BIOS installation via `limine bios-install`; the config uses `protocol: limine` and `kernel_path: boot():/boot/kernel.elf`. Missing tools skip only the ISO. `run` and `test` boot the ISO in QEMU with serial output on stdio and `isa-debug-exit` on port `0x501`, restoring the program's exit status.

See the [targets guide](/en/docs/targets/), [architecture](/en/docs/architecture/), and the [Chinese specification](/docs/spec-03/), sections 3.4.2 and [15](/docs/spec-15/).
