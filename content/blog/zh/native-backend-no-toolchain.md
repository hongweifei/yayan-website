---
title: "不依赖外部工具链的原生后端：七个目标如何直出可执行文件"
summary: "雅言内置原生编译后端由 x86_64 与 AArch64 架构后端、PE32+、ELF64 与 Mach-O 64 写出器组成，直接生成七个目标的可执行文件。本文梳理映像材料、导入机制、裸机镜像、寄存器池与可替换后端接口。"
date: 2026-12-14
category: engineering
tags: ["工程", "原生后端", "交叉编译"]
author: "雅言团队"
cover: native
featured: false
---

前端分析、降级、链接、校验、优化与活跃根规划完成后，雅言把已校验的中间模块交给编译后端，由后端返回可执行文件字节。当前内置注册表只注册原生编译后端：它由 x86_64 与 AArch64 架构后端以及 PE32+、ELF64、Mach-O 64 写出器组成，直接生成目标文件，不调用外部 外部编译器、汇编器或链接器，七个可解析目标因此不需要交叉工具链。

## 从中间表示到映像材料

目标无关中间表示位于 `源/核心/后端/中间表示`，指令通过槽位号引用字槽与值槽，不接触物理寄存器。`源/核心/后端/公共` 提供目标校验、槽位布局、调用布局、导入规划、裸机布局、寄存器分配与编码工具；`接口/映像材料.d` 定义映像材料、修正记录、文本常量、全局变量与外部导入结构，架构后端生成映像材料，格式写出器把它写成具体格式。`公共/目标校验.d` 的 `原生支持组合()` 是七个可解析目标与原生后端能力矩阵的单一来源，`原生材料组合()` 另含架构后端可生成的 AArch64 裸机材料组合，可解析目标仍为七个。

槽位布局分两段：值槽先连续分配，每个十六字节、十六字节对齐；字槽随后按槽位表顺序分配，每个八字节。x86_64 后端用相对 `rbp` 的负偏移映射，AArch64 从帧记录后的偏移 16 开始；序言与自尾调用主体起点由 `中间函数.根序言长度` 确定。

`公共/寄存器分配.d` 负责热点字槽分配：只考虑字槽，排除函数参数槽、返回槽、`返回` 指令源槽与 `取槽地址` 源槽；按统一操作码模式统计结果、源、次与参数槽位访问次数，阈值固定为三，候选按访问度降序、同分按槽位号升序排序，映射到寄存器池序号。x86_64 使用 `rbx`、`r12` 至 `r15` 五寄存器池，AArch64 使用 `x19` 至 `x28` 十寄存器池；独立保存区不改变槽位编号、两段式布局或根帧基址，序言保存并清零映射寄存器，尾声恢复，跨调用依靠被调用者保存约定保活，自尾调用复用当前帧、保存区与根帧并跳到根序言之后的主体起点。

## 七个目标与三种格式

| 目标 | 架构 | 系统 | 输出格式 |
| --- | --- | --- | --- |
| `windows-x86_64` | x86_64 | windows | PE32+ |
| `windows-aarch64` | aarch64 | windows | PE32+ |
| `linux-x86_64` | x86_64 | linux | ELF64 |
| `linux-aarch64` | aarch64 | linux | ELF64 |
| `macos-x86_64` | x86_64 | macos | Mach-O 64 |
| `macos-arm64` | aarch64 | macos | Mach-O 64 |
| `裸机` | x86_64 | baremetal | ELF64 |

ELF 写出器同时服务 Linux 与裸机。Linux 有外部导入时生成动态链接的 `ET_EXEC`（不是 PIE），包含 `PT_PHDR`、`PT_INTERP`、RX 与 RW 两个 `PT_LOAD`、`PT_DYNAMIC` 与不可执行的 `PT_GNU_STACK`；x86_64 解释器为 `/lib64/ld-linux-x86-64.so.2`，AArch64 为 `/lib/ld-linux-aarch64.so.1`。动态段含字符串表、符号表、SysV `DT_HASH`、按首次出现去重的 `DT_NEEDED`、`DT_DEBUG` 与 `.rela.dyn` 的 GLOB_DAT 重定位（x86_64 类型 6，AArch64 类型 1025）；每个导入生成 GOT 槽与 PLT 桩，`外部导入` 解析到 PLT 桩，`导入槽` 解析到 GOT 槽。x86_64 的 PLT 桩为 `jmp [rip+disp32]`，AArch64 为 ADRP、LDR、BR。GLOB_DAT 立即绑定，空库名默认 `libc.so.6`；无外部导入时输出静态 `ET_EXEC`，裸机禁止外部导入。

PE 写出器生成按 DLL 分组的导入表，外部符号写 `库名!符号名`，空库名默认 `ucrtbase.dll`，Windows 平台适配模块通过 kernel32 与 ucrtbase 的外部导入实现平台操作。Mach-O 写出器生成导入、GOT、绑定流与桩，为 ARM64 写入 ad-hoc 代码签名，空库名默认 `libSystem.B.dylib`。三种格式也都写出符号表：ELF 追加 `.symtab`、`.strtab`、`.shstrtab` 与节区头；PE 写 COFF 符号表与字符串表；Mach-O 写 `LC_SYMTAB` 与 `LC_DYSYMTAB`，置于 `__LINKEDIT`。

Linux 与 macOS 上，外部名恰为 `__syscall` 的声明仍降级为系统调用指令，首实参是调用编号，其余实参依次传入。外部调用按目标 ABI 拆箱与装箱：x86_64 Linux 与 macOS 用 System V AMD64，Windows x86_64 用 Microsoft x64 并预留 32 字节 shadow 空间，AArch64 用 AAPCS64；布局由 `公共/调用布局.d` 按标量类型规划。

## 裸机：高地址 ELF 与可启动镜像

`--目标 裸机` 生成 x86_64 裸机 ELF64，装载基址为 `0xffffffff80000000`。入口桩启用 x87/SSE 并初始化浮点单元：清 CR0 的 EM/TS 并置 MP，置 CR4 的 OSFXSR 与 OSXMMEXCPT，执行 `fninit`，随后设置栈指针。可写段映射区预留 64 MiB 堆区（相对基址偏移 `0x01000000`，地址 `0xffffffff81000000` 到 `0xffffffff85000000`）与 64 KiB 栈区（栈顶 `0xffffffff85010000`）。`运行库/平台/BareMetal/平台.雅` 把标准输出、标准错误与运行期诊断写到 COM1 串口（115200 波特率、8N1），退出状态通过 QEMU `isa-debug-exit` 的 `0x501` 端口报告。

```sh
雅言 编译 示例/裸机.雅 --目标 裸机 -o 构建/裸机.elf
雅言 编译 源/主程序.雅 --目标 linux-x86_64 -o 主程序
雅言 构建 --目标 裸机
雅言 运行 --目标 裸机
```

`构建 --目标 裸机` 总是生成 `构建/<名称>.elf`；Limine 与 xorriso 可用时同时生成同名 ISO，内含 `boot/kernel.elf`、`boot/limine/limine.conf`、`limine-bios-cd.bin`、`limine-bios.sys` 与 `limine-uefi-cd.bin`，由 `limine bios-install` 写入 BIOS 引导，配置为 `protocol: limine` 与 `kernel_path: boot():/boot/kernel.elf`。`运行` 与 `测试` 的裸机目标随后用 QEMU 启动 ISO：`-M q35`、默认 256 MiB 内存、`-cdrom`、`-boot d`、`-serial stdio`、`-display none`、`-monitor none`、`-no-reboot` 与 `isa-debug-exit,iobase=0x501,iosize=0x04`，串口接到终端，退出状态还原为命令退出码。工具缺失时 `构建` 仍产出 ELF 并提示，`运行` 与 `测试` 返回 1。交叉目标产物只写出文件，`运行` 与 `测试` 遇到时同样返回 1 并提示。

## 可替换的编译后端接口

`接口/编译后端.d` 定义 `后端标识`（`原生`/`native`、`LLVM`/`llvm`）、`解析后端标识`、`后端能力` 与 `编译后端` 接口。`后端能力` 保存架构、系统、格式与裸机目标组合矩阵，标明是否依赖外部工具链；`编译后端` 定义标识、名称、说明、能力、支持目标与 `生成可执行文件`。`注册表.d` 拒绝空实例与重复注册，支持查找、列举并生成可用后端文本；`内置.d` 当前只注册原生编译后端。

命令行 `--后端 原生|LLVM`（英文 `--backend`）或清单 `项目.后端` 选择后端，命令行值覆盖清单值，默认原生；`检查`、`转译` 与 `语法树` 拒绝该选项。选择 `LLVM` 时，编译器在分析源文件与生成中间表示之前返回错误，列出可用后端 `原生`，不生成输出。LLVM 后端需新增实现 `编译后端` 接口的模块并在 `源/核心/后端/内置.d` 注册后才可用。后端标识参与构建缓存摘要，切换后端会触发重新构建。细节见[目标文档](/docs/targets/)、[架构概览](/docs/architecture/)与[规范第 15 章](/docs/spec-15/)。
