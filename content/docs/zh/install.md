---
title: 安装雅言
description: "介绍雅言 0.51 开发版 在 Windows 上的解压安装方式、Linux 与 macOS 的源码构建步骤，以及环境变量与可选工具配置。"
group: getting-started
order: 1
updated: 2026-12-16
---

## 当前版本与发行包

雅言当前版本为 0.50。Windows x86_64 提供免安装发行包，解压即用，不需要运行安装程序，也不需要把编译器加入 `PATH`。发行包由打包工具组装到源码仓库的 `发行` 目录，压缩包命名为 `雅言-<版本>-<平台>.zip`，例如 `雅言-0.50-windows-x86_64.zip`；压缩包旁的 `.zip.sha256` 文件记录其 SHA-256 校验和，格式为“摘要  文件名”。

解压后得到 `雅言-<版本>-<平台>` 目录，内容如下。

| 路径 | 内容 |
| --- | --- |
| `雅言.exe`（Linux 与 macOS 为 `雅言`） | 编译器可执行文件 |
| `标准库/` | 数学、文本、表等标准库模块 |
| `运行库/雅言/`、`运行库/平台/` | 运行库源码与各平台适配模块 |
| `文档/` | 语言规范等文档 |
| `示例/` | 多语言示例与文章体示例程序 |
| `README.md` | 项目说明 |

编译器按可执行文件的相邻目录自动定位标准库与运行库，保持目录完整即可直接使用。检查安装是否可用：

```powershell
.\雅言.exe 版本
.\雅言.exe 帮助
```

`版本` 输出 `雅言编译器 0.51 开发版`；`帮助` 列出全部命令、选项与说明，不带参数运行编译器同样打印帮助。Linux 与 macOS 写 `./雅言 版本`。

## 从源码构建

构建编译器需要 DUB 1.43.0 或兼容版本，以及 DMD 2.114.0 或兼容版本，也可以使用 LDC。Linux 与 macOS 的构建与试运行如下：

```sh
dub build --build=release
./构建/雅言 编译 ./示例/文章体.雅 -o ./文章体
./文章体
```

Windows 上使用 PowerShell：

```powershell
dub build --build=release
.\构建\雅言.exe 编译 .\示例\文章体.雅 -o .\文章体.exe
.\文章体.exe
```

编译器产物写入 `构建/雅言`（Windows 为 `构建\雅言.exe`），核心库产物写入 `构建/库`。`dmd` 不在 `PATH` 时用 `--compiler` 指定，例如 `dub build --build=release --compiler=/path/to/dmd`。Windows 上使用 LDC 时，`dub.sdl` 自动附加 `-link-internally`，改由 LDC 自带的 LLD 链接，避免 MSVC 链接器按本地代码页解析中文符号时失配；手动调用 `ldc2` 同样需要这个开关。

## 自行打包发行包

根目录的 `dub.sdl` 提供 `打包` 配置，用于构建可直接分发的压缩包：

```sh
dub run --config=打包
dub run --config=打包 -- --目标 linux-x86_64 --可执行 构建/交叉/雅言-linux-x86_64
```

`--目标` 指定平台，未写时取构建机的宿主目标名，例如 `windows-x86_64`、`macos-arm64`、`linux-x86_64`；`--可执行` 指定该平台已有的编译器，非宿主目标必须提供；`--版本` 指定版本号，未写时读取源码版本号。打包时先组装 `发行/雅言-<版本>-<平台>/`，再压缩为同名 `.zip` 并写出 `.zip.sha256`。Windows 上打 Linux 包需要在目标平台构建编译器，或使用其他平台产出的编译器经 `--可执行` 组装。宿主打包会执行冒烟检查，确认打包后的编译器能找到相邻的标准库与运行库，交叉打包跳过检查。

## 使用编译器不需要外部工具链

当前内置原生后端经 x86_64 与 AArch64 架构后端以及 PE32+、ELF64、Mach-O 64 写出器直接生成原生可执行文件，编译雅言程序不需要 外部编译器、zig 或其他外部工具链。LLVM 后端接口已经就绪，但尚未接入；选择 `--后端 LLVM` 会在分析源文件之前报错并列出可用后端 `原生`。Linux 动态可执行文件在存在外部导入时由系统解释器与 libc 加载，无外部导入时生成静态 `ET_EXEC`。

通常不需要设置环境变量，仅在移动或单独部署目录时才需要指定标准库与运行库位置。

| 环境变量 | 作用 |
| --- | --- |
| `YAYAN_STDLIB`、`雅言标准库` | 指定标准库目录 |
| `YAYAN_RUNTIME`、`雅言运行库` | 指定运行库根目录，或指向其下的 `雅言` 子目录 |

单文件编译时，标准库依次在环境变量 `YAYAN_STDLIB`、`雅言标准库`、源文件所在目录、可执行文件上一级的 `标准库`、可执行文件所在目录的 `标准库`、可执行文件上一级的 `share/雅言/标准库`、当前目录的 `标准库` 中查找。运行库依次按 `YAYAN_RUNTIME`、`雅言运行库`、可执行文件相邻的 `../运行库/雅言`、`运行库/雅言`、`../share/雅言/运行库/雅言`、当前目录及上级目录的 `运行库/雅言` 定位，平台适配模块取运行库根目录同级的 `平台` 目录。项目构建先查找当前包与直接依赖包，再接入上述顺序。

## 裸机目标的可选工具

宿主编译与运行不依赖额外工具。只有 `--目标 裸机` 的 ISO 打包与 QEMU 运行涉及以下工具：`编译 --目标 裸机` 直接生成 ELF，不需要它们；`构建 --目标 裸机` 在工具齐全时附加生成 Limine ISO，缺失时仍产出 ELF 并给出提示；`运行` 与 `测试` 的裸机模式缺少工具时返回退出码 1。

| 工具 | 用途 | 环境变量 | 默认查找位置 |
| --- | --- | --- | --- |
| Limine | 提供引导程序与引导文件 | `YAYAN_LIMINE`、`雅言LIMINE` | Windows 为 `C:\BuildTools\limine`，Linux 与 macOS 为 `/usr/local/share/limine`，再查 `PATH` |
| xorriso | 生成 ISO 镜像 | `YAYAN_XORRISO`、`雅言XORRISO` | 先查 `PATH`，Windows 另查 `C:\BuildTools\xorriso\xorriso.exe` |
| QEMU | 以 `qemu-system-x86_64` 启动镜像 | `YAYAN_QEMU`、`雅言QEMU` | 先查 `PATH`，Windows 另查 `C:\Program Files\qemu\qemu-system-x86_64.exe` |
| QEMU 内存 | 覆盖默认 256 MiB 内存 | `YAYAN_QEMU_MEMORY`、`雅言QEMU内存` | 默认 256 MiB |

Limine 目录中需要同时存在 `limine`（Windows 为 `limine.exe`）与 `limine-bios-cd.bin`、`limine-bios.sys`、`limine-uefi-cd.bin`。环境变量指向 Limine 可执行文件或其所在目录均可。QEMU 使用 `-M q35`、`-cdrom`、`-boot d`、`-serial stdio`、`-display none`、`-monitor none`、`-no-reboot` 与 `isa-debug-exit,iobase=0x501,iosize=0x04` 启动，串口输出接到当前终端，退出状态还原为程序退出码。

安装完成后可继续阅读[快速开始](/docs/quickstart/)，了解编译、运行与项目命令。
