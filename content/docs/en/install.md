---
title: "Install Yayan"
description: "Install Yayan 0.51 development build on Windows, Linux, or macOS, inspect the Windows x86_64 package, build the compiler from source, create release archives, and configure standard library, runtime, and optional bare-metal tools."
group: "getting-started"
order: 1
updated: 2026-12-16
---

# Install Yayan

Yayan (雅言) 0.51 development build is a general-purpose programming language written in a natural-language article style. The compiler itself is written in D and built with DUB. You do not need an external compiler to compile Yayan programs: the built-in native backend writes PE32+, ELF64, and Mach-O 64 executables directly, so neither an external compiler, zig, nor any external toolchain is required on the machine that runs the compiler.

## Windows x86_64 package

Release archives are produced as `发行/雅言-<version>-<platform>.zip` together with a `.sha256` checksum file. The Windows x86_64 package for 0.51 development build contains the following items.

| Item | Purpose |
| --- | --- |
| `雅言.exe` | The compiler, shipped as a single executable |
| `标准库/` | The `数学`, `文本`, and `表` standard library modules |
| `运行库/雅言/` | Runtime sources written in Yayan |
| `运行库/平台/` | Platform adapter modules for Windows, Linux, macOS, and BareMetal |
| `文档/` | The language specification (Chinese) |
| `示例/` | Article-style and multilingual example programs |
| `README.md` | Project overview |

There is no installer and no setup step. Extract the archive and run the compiler; it locates the adjacent `标准库/` and `运行库/` directories on its own. Check the installation with the version and help commands.

```powershell
.\雅言.exe 版本
.\雅言.exe 帮助
```

`版本` prints `雅言编译器 0.51 开发版`. Add the directory to your `PATH` if you want to invoke `雅言` from anywhere. Command names and options also have English aliases such as `build`, `run`, and `--target`; see the [Command-Line Reference](/en/docs/cli/).

## Build from source

The repository root `dub.sdl` describes the build. You need the following tools only if you build the compiler itself.

| Requirement | Version and notes |
| --- | --- |
| DUB | 1.43.0 or later, or a compatible version |
| DMD | 2.114.0 or later, or a compatible version |
| LDC | An alternative to DMD as the D compiler |

On Linux and macOS:

```sh
dub build --build=release
./构建/雅言 版本
```

On Windows (PowerShell):

```powershell
dub build --build=release
.\构建\雅言.exe 版本
```

The compiler is written to `构建/雅言` (`构建/雅言.exe` on Windows), and the core library package goes to `构建/库`. If `dmd` is not on `PATH`, pass `--compiler=/path/to/dmd` to DUB. When you use LDC on Windows, `dub.sdl` automatically adds `-link-internally`: LDC emits module references as weak aliases containing Chinese characters, which the MSVC linker resolves using the local code page and fails to match, so linking is delegated to LDC's bundled LLD. Pass the same switch if you invoke `ldc2` manually.

## Create a release archive

```sh
dub run --config=打包
```

The packaging options are listed below.

| Option | Meaning |
| --- | --- |
| `--目标 <platform>` | Target platform; defaults to the build machine's host target, such as `windows-x86_64`, `macos-arm64`, `linux-x86_64`, or `linux-aarch64` |
| `--可执行 <path>` | A compiler already built for that platform; required when the target is not the host |
| `--版本 <version>` | Version number; read from the source version when omitted |

Without `--可执行`, a host package first runs `dub build --build=release`. When `--可执行` is given, packaging uses that compiler directly. The tool assembles the executable, `标准库/`, `运行库/雅言/`, `运行库/平台/`, `文档/`, `示例/`, and `README.md` into `发行/雅言-<版本>-<平台>/`, compresses the directory into a `.zip` of the same name, and writes the `.sha256` checksum. A host package runs smoke checks inside the package directory: the version command, example checks, and compiling and running a minimal program to confirm the package finds its adjacent standard library and runtime. Cross packages skip the smoke checks. To assemble a Linux package, obtain a compiler built on or for that platform first.

```sh
dub run --config=打包 -- --目标 linux-x86_64 --可执行 <yayan-for-linux>
```

## Environment variables and lookup order

The packaged compiler finds the adjacent `标准库/` and `运行库/` automatically. You can override the locations with environment variables.

| Environment variable | Purpose |
| --- | --- |
| `YAYAN_STDLIB` / `雅言标准库` | Standard library directory |
| `YAYAN_RUNTIME` / `雅言运行库` | Runtime root, or the `雅言` subdirectory inside it |
| `YAYAN_QEMU_MEMORY` / `雅言QEMU内存` | Memory size for QEMU when running bare-metal targets |

For single-file compilation, the standard library is searched in this order: `YAYAN_STDLIB`, `雅言标准库`, the source file's directory, `标准库` one level above the executable, `标准库` beside the executable, `share/雅言/标准库` one level above the executable, and `标准库` in the current directory. Project builds search the current package and its direct dependencies first, then follow the same order.

The runtime is searched through `YAYAN_RUNTIME`, `雅言运行库`, `../运行库/雅言` next to the executable, `运行库/雅言`, `../share/雅言/运行库/雅言`, and `运行库/雅言` in the current and parent directories. Platform adapters are selected from the `平台` directory next to the runtime root, by target system and architecture.

## Optional bare-metal tools

Generating a bare-metal ELF with `编译 --目标 裸机` or with a project build requires no extra tools. Limine and xorriso are used only to add a bootable ISO image to a project build, and QEMU is used only by `运行 --目标 裸机` and `测试 --目标 裸机`. If a tool is missing, the ELF build still succeeds and reports what is missing.

| Tool | Purpose | Environment variable |
| --- | --- | --- |
| Limine | Bootloader and ISO layout | `YAYAN_LIMINE` / `雅言LIMINE` |
| xorriso | ISO image creation | `YAYAN_XORRISO` / `雅言XORRISO` |
| QEMU (`qemu-system-x86_64`) | Booting the ISO image | `YAYAN_QEMU` / `雅言QEMU` |

A Limine directory must contain the `limine` executable (`limine.exe` on Windows) together with `limine-bios-cd.bin`, `limine-bios.sys`, and `limine-uefi-cd.bin`. See [Targets, Cross-Compilation and Bare Metal](/en/docs/targets/) for the full layout and QEMU flags. Next, continue with the [Quick Start](/en/docs/quickstart/) to compile your first program.
