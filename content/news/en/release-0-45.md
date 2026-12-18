---
title: "Yayan 0.45: cross-compilation and one-command release packages"
summary: "Yayan 0.45 adds cross-compilation targets and one-command release packages with zip and SHA-256 checksums."
date: 2026-12-10
category: release
tags: ["Release", "0.45"]
author: "Yayan Team"
cover: release
---

“Only runs on the machine that built it” is no longer the default. 0.45 adds cross targets to the `--目标` option of `雅言 编译`, `雅言 构建`, `雅言 运行` and `雅言 测试`, and folds release-package assembly into a single dub configuration.

## Choosing a platform with `--目标`

Omitting `--目标`, or writing `宿主`, compiles for the current platform. Writing `系统-架构` makes the built-in native backend emit an executable for that platform directly, with no external toolchain. The available targets are:

| Target | Architecture | System | Output format |
| --- | --- | --- | --- |
| `windows-x86_64` | x86_64 | Windows | PE32+ |
| `windows-aarch64` | AArch64 | Windows | PE32+ |
| `linux-x86_64` | x86_64 | Linux | ELF64 |
| `linux-aarch64` | AArch64 | Linux | ELF64 |
| `macos-x86_64` | x86_64 | macOS | Mach-O 64 |
| `macos-arm64` | AArch64 | macOS | Mach-O 64 |
| `裸机` | x86_64 | bare metal | ELF64 |

Cross-build products are generated but not run locally: `雅言 运行` and `雅言 测试` return exit code 1 with a notice when given a cross target, and the product has to be copied to the matching system. Without `-o`, the output name takes the target's suffix: `.exe` on Windows, `.elf` for bare metal, and none on Linux or macOS.

```sh
雅言 编译 源/主程序.雅 --目标 linux-x86_64 -o 主程序
雅言 编译 源/主程序.雅 --target windows-aarch64 -o 主程序.exe
```

## Building a release package with one command

`dub run --config=打包` assembles the release package. The packaging tool places the compiler executable, `标准库/`, `运行库/雅言/`, `运行库/平台/`, `文档/`, `示例/` and `README.md` into `发行/雅言-<版本>-<平台>/`, compresses the directory into a zip of the same name, and writes a matching `.sha256` file so the archive can be verified before unpacking. The platform name is the value of `--目标`; when omitted it is the build host's system-architecture name, such as `windows-x86_64`, `macos-arm64`, `linux-x86_64` or `linux-aarch64`.

```sh
dub run --config=打包
dub run --config=打包 -- --目标 linux-x86_64 --可执行 <该平台的雅言>
```

A host build runs smoke checks inside the package directory: the version command, the example check, and compiling and running a minimal program, confirming that the packaged compiler finds the adjacent standard library and runtime. Cross packages skip those checks. When packaging for a non-host target, pass the platform's Yayan compiler with `--可执行`; `--版本` overrides the version read from source. The unpacked package contains a single compiler executable.

## Upgrading

Host builds are unchanged. If a script hard-codes an output filename, let `-o` handle it or expect the target suffix so Linux and macOS do not end up with a stray `.exe`. See [targets](/en/docs/targets/) for the target list and formats, the [CLI reference](/en/docs/cli/) for commands and options, [language specification §15 (Chinese)](/docs/spec-15/) for `--目标` and packaging rules, and [§16](/docs/spec-16/) for the release notes.
