---
title: "目标平台、交叉编译与裸机"
description: "雅言原生后端直接生成七个目标的可执行文件，涵盖外部函数 ABI、ELF 动态导入、PE 与 Mach-O 导入、裸机 Limine 镜像以及交叉编译工具。"
group: "internals"
order: 9
updated: 2026-12-16
---

内置原生编译后端直接生成目标平台的可执行文件，不调用外部 外部编译器、汇编器或链接器。`--目标` 省略或写 `宿主` 时编译当前平台；写 `系统-架构` 或 `裸机` 时进入交叉或裸机编译。

## 七个目标

| 目标 | 架构 | 系统 | 输出格式 |
| --- | --- | --- | --- |
| `windows-x86_64` | x86_64 | windows | PE32+ |
| `windows-aarch64` | aarch64 | windows | PE32+ |
| `linux-x86_64` | x86_64 | linux | ELF64 |
| `linux-aarch64` | aarch64 | linux | ELF64 |
| `macos-x86_64` | x86_64 | macos | Mach-O 64 |
| `macos-arm64` | aarch64 | macos | Mach-O 64 |
| `裸机` | x86_64 | baremetal | ELF64 |

`编译` 未写 `-o` 时把源文件扩展名替换为目标后缀：Windows 为 `.exe`，裸机为 `.elf`，Linux 与 macOS 不写后缀。原生能力矩阵以 `后端/公共/目标校验.d` 的 `原生支持组合()` 为单一来源，恰好覆盖上述七个可解析目标。`运行` 与 `测试` 不执行交叉目标产物，遇到交叉目标返回退出码 1 并提示到对应平台运行。

## 外部函数与调用约定

外部函数用 `由外部提供` 声明，只有签名，没有函数体；参数与返回类型限于 `空`、`数值`、`整数`、`长整数`、`地址`、`字节` 与 `真伪`。`外部名是“……”` 指定导入符号；写 `库名!符号名` 时，`!` 之前为动态库名，之后为符号名；省略 `外部名` 时以雅言函数名本身作为导入符号。中间表示用 `标量类型` 枚举保存外部声明的 ABI 类型，与语言诊断使用的类型名称字符串分开。

调用外部函数时，参数按目标本机 ABI 拆箱为标量，返回值再装箱为雅言值。`数值` 为 IEEE 754 双精度，`整数` 为 32 位有符号，`长整数` 为 64 位有符号，`地址` 为 64 位无符号，`字节` 为 8 位无符号，`真伪` 以零为假、非零为真，`空` 无返回值。

| 平台 | 调用约定 | 整数参数 | 浮点参数 | 超出部分 |
| --- | --- | --- | --- | --- |
| Linux、macOS x86_64 | System V AMD64 | 6 个整数寄存器 | 8 个向量寄存器，`al` 记录所用个数 | 经栈传递 |
| Windows x86_64 | Microsoft x64 | `rcx`、`rdx`、`r8`、`r9` 与 `xmm0`–`xmm3` 按位置分配前 4 个参数 | 同左 | 经栈传递，调用方预留 32 字节 shadow 空间 |
| AArch64 | AAPCS64 | 8 个通用寄存器 | 8 个向量寄存器 | 经栈传递 |

```雅言
输出字符由外部提供，接受字符（整数），返回整数，外部名是“putchar”。

结果（整数）为以六十五求输出字符。
输出结果。
```

这段程序在 PE、ELF 与 Mach-O 目标上通过默认动态库的 `putchar` 输出 `A`，随后雅言输出返回值 `65`。

## 各格式的导入机制

| 目标格式 | 库名含义 | 空库名默认库 | 调用机制 |
| --- | --- | --- | --- |
| PE32+ | DLL 名称 | `ucrtbase.dll` | 导入表与导入地址表，按 DLL 分组 |
| ELF64 | `DT_NEEDED` 库名 | `libc.so.6` | GOT、GLOB_DAT 重定位与 PLT 桩 |
| Mach-O 64 | 动态库加载路径 | `libSystem.B.dylib` | GOT、绑定流与桩 |

Linux ELF64 为有导入的程序生成 `PT_PHDR`、`PT_INTERP`、RX 与 RW 两个 `PT_LOAD`、`PT_DYNAMIC` 及不可执行的 `PT_GNU_STACK`。x86_64 解释器为 `/lib64/ld-linux-x86-64.so.2`，AArch64 为 `/lib/ld-linux-aarch64.so.1`。动态段包含字符串表、符号表、按首次出现去重的 `DT_NEEDED`、SysV `DT_HASH`、`DT_DEBUG`，以及 `.rela.dyn` 中的 GLOB_DAT 重定位（x86_64 类型 6，AArch64 类型 1025）。每个导入生成 GOT 槽与 PLT 桩，`外部导入` 解析到 PLT 桩，`导入槽` 解析到 GOT 槽；x86_64 的 PLT 桩为 `jmp [rip+disp32]`，AArch64 为 ADRP/LDR/BR。动态可执行文件类型为 `ET_EXEC`，通过 GLOB_DAT 立即绑定，不生成 PIE；无外部导入时生成静态 `ET_EXEC`。裸机目标禁止外部导入。Linux 与 macOS 上外部名恰为 `__syscall` 的声明降级为系统调用指令，第一个实参是调用编号，其余实参依次传入，供平台适配模块使用。

PE 写出器生成导入表并按 DLL 分组，空库名默认 `ucrtbase.dll`，支持 x86_64 与 AArch64。Mach-O 写出器生成导入、GOT、绑定流与桩，为 ARM64 生成 ad-hoc 代码签名，空库名默认 `libSystem.B.dylib`。

## 裸机目标

`--目标 裸机` 生成 x86_64 裸机 ELF64 镜像，装载基址为 `0xffffffff80000000`。入口桩先启用 x87/SSE（清 CR0 的 EM/TS、置 MP，置 CR4 的 OSFXSR 与 OSXMMEXCPT，执行 `fninit`），再设置栈指针。可写段预留 64 MiB 堆区 `0xffffffff81000000..0xffffffff85000000`（相对装载基址偏移 `0x01000000`）与 64 KiB 栈区（栈顶 `0xffffffff85010000`）。平台适配模块 `运行库/平台/BareMetal/平台.雅` 把标准输出、标准错误与运行期诊断写到 COM1 串口（115200 波特率、8N1），并通过 QEMU `isa-debug-exit` 的 `0x501` 端口报告退出状态。

项目 `构建 --目标 裸机` 总是生成 `.elf`；Limine 与 xorriso 可用时同时生成同名 `.iso`。ISO 包含 `boot/kernel.elf`、`boot/limine/limine.conf`、`limine-bios-cd.bin`、`limine-bios.sys`、`limine-uefi-cd.bin`，并用 `limine bios-install` 写入 BIOS 引导；配置为 `protocol: limine` 与 `kernel_path: boot():/boot/kernel.elf`。工具缺失时仍成功产出 ELF 并给出提示。

`运行 --目标 裸机` 与 `测试 --目标 裸机` 通过 QEMU 启动 ISO：`-M q35`、默认 256 MiB 内存、`-cdrom`、`-boot d`、`-serial stdio`、`-display none`、`-monitor none`、`-no-reboot` 与 `isa-debug-exit,iobase=0x501,iosize=0x04`。工具路径可用 `YAYAN_LIMINE`/`雅言LIMINE`、`YAYAN_XORRISO`/`雅言XORRISO`、`YAYAN_QEMU`/`雅言QEMU` 指定，内存大小可用 `YAYAN_QEMU_MEMORY`/`雅言QEMU内存` 覆盖；未设置时先查平台默认目录再查 PATH。`编译 --目标 裸机` 不需要这些工具。

## 交叉编译与开发工具

用户程序交叉编译由内置原生后端直接完成，不需要外部工具链：

```sh
雅言 编译 源/主程序.雅 --目标 linux-x86_64 -o 主程序
雅言 编译 源/主程序.雅 --target windows-aarch64 -o 主程序.exe
```

`转译 --目标` 只在 `--最终` 模式下选择对应的运行库与平台适配模块；默认转译不加载运行库与平台适配模块。`--调试` 不改变转译输出，`--发布` 禁用断言原语。

交叉构建雅言编译器本体是另一项开发工具：`dub run --config=交叉构建 -- --目标 linux-x86_64`，需要 LDC 与 zig，支持 `linux-x86_64` 与 `linux-aarch64`。工具分三步：下载当前 LDC 版本的源码到 `构建/交叉/<目标>/源码`；用 zig 作 外部编译器构建目标平台的 druntime 与 phobos；用 `ldc2 -mtriple` 编译核心源码与入口，再用 `zig cc` 链接，产物为 `构建/交叉/雅言-<目标>`。可选参数有 `--ldc`、`--源码`、`--运行时`、`--输出`。Windows 目标与 musl 目标不在工具表内。

## 延伸阅读

- [函数与调用规范](/docs/spec-06/)
- [项目规范](/docs/spec-15/)
- [命令行参考](/docs/cli/)
- [运行库与内存回收](/docs/runtime/)
