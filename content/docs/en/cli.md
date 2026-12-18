---
title: "Command-Line Reference"
description: "Complete reference for Yayan 0.51 development build commands, options, English aliases, targets, output paths, JSON diagnostics, transpile modes, and exit codes."
group: "tooling"
order: 3
updated: 2026-12-16
---

# Command-Line Reference

The Yayan compiler is driven from a single executable. Commands and options can be written in Chinese or English; both forms are equivalent and can be mixed in one invocation.

```sh
雅言 <command> [arguments] [options]
```

## Commands

| Command | English alias | Purpose |
| --- | --- | --- |
| `编译 源文件` | `compile` | Compile one source file to a native executable |
| `构建` | `build` | Read `项目.json` and compile the project entry |
| `运行` | `run` | Build and run the product; arguments after `--` go to the program |
| `测试` | `test` | Build and run the test entry; judge by exit code |
| `清理` | `clean` | Delete the project's build directory |
| `锁定` | `lock` | Resolve the dependency graph and write `项目.lock.json` |
| `新建 名称` | `new` | Create a project skeleton in the current directory |
| `检查 源文件` | `check` | Analyze and type-check one source file without generating output |
| `检查项目` | `check-project` | Analyze and type-check every `.雅` file in the project |
| `转译 源文件` | `transpile` | Output intermediate representation text (`.ir`) instead of an executable |
| `语法树 源文件` | `ast` | Output the normalized syntax tree as JSON without type checking |
| `版本` | `version` | Print the compiler version (`雅言编译器 0.51 开发版`) |
| `帮助` | `help` | Print command usage |

Project commands read the manifest and let command-line `--后端` override `项目.后端`. `运行` and `测试` do not run cross-target products and return exit code 1 with a message; with `--目标 裸机` they boot the ISO image through QEMU.

## Options

| Option | English aliases | Commands | Meaning |
| --- | --- | --- | --- |
| `-o 路径` | `--output` | `编译`, `转译` | Output path; missing parent directories are created |
| `--语言 名称` | `--lang`, `--language` | `编译`, `检查`, `转译`, `语法树` | Source language: `中文`, `英文`, `日文` (aliases such as `chinese`, `english`, `japanese` are accepted) |
| `--目标 目标` | `--target` | `编译`, `构建`, `运行`, `测试`, `转译` | Compilation target |
| `--后端 名称` | `--backend` | `编译`, `构建`, `运行`, `测试` | Compiler backend: `原生` (default) or `LLVM` |
| `--调试` | `--debug` | `编译`, `构建`, `运行`, `测试`, `转译` | Debug mode |
| `--发布` | `--release` | `编译`, `构建`, `运行`, `测试`, `转译` | Release mode; disables runtime assertion calls |
| `--清单 路径` | `--manifest` | `构建`, `运行`, `测试`, `检查项目`, `清理`, `锁定` | Project manifest; by default `项目.json` is searched upward from the current directory |
| `--强制` | `--force` | `构建`, `运行`, `测试` | Ignore the build cache and rebuild |
| `--json` | — | `检查`, `检查项目` | Print one line of machine-readable JSON |
| `--最终` | `--final` | `转译` | Dump the final module from the full pipeline instead of the unlinked user module |
| `-- 参数…` | — | `运行` | Pass all following arguments to the program; rejected by the bare-metal target |

`--调试` and `--发布` cannot be combined. `检查`, `转译`, and `语法树` reject `--后端` because they do not use a backend. `--最终` is valid only for `转译`.

### Targets

| Value | English | Architecture | System | Output format |
| --- | --- | --- | --- | --- |
| `宿主` | `host` | Current platform | Current platform | Host format |
| `裸机` | `bare` | x86_64 | baremetal | ELF64 |
| `windows-x86_64` | — | x86_64 | windows | PE32+ |
| `windows-aarch64` | — | aarch64 | windows | PE32+ |
| `linux-x86_64` | — | x86_64 | linux | ELF64 |
| `linux-aarch64` | — | aarch64 | linux | ELF64 |
| `macos-x86_64` | — | x86_64 | macos | Mach-O 64 |
| `macos-arm64` | — | aarch64 | macos | Mach-O 64 |

Omitting `--目标` or writing `宿主`/`host` compiles for the current platform. A `system-architecture` value is a cross-compilation target produced directly by the built-in native backend without external tools.

### Backends

`--后端 原生` (`--backend native`) is the default and the only registered backend; its capability matrix covers all seven resolvable targets without external toolchains. Selecting `LLVM` fails before source analysis or intermediate representation generation, lists the available backend `原生`, and produces no output. An LLVM backend is enabled by implementing the `编译后端` interface and registering it in `后端/内置.d`.

## Transpile: default versus `--final`

| Aspect | Default `转译` | `转译 --最终` (`--final`) |
| --- | --- | --- |
| Input to lowering | User program only | User program plus runtime and platform modules |
| Runtime and platform modules | Not loaded | Selected by `--目标` |
| Merge, link, validate, optimize, root plan | None | All, followed by final validation |
| Output | Unlinked intermediate representation of the user module | Final merged, linked, validated, optimized, root-planned module |

Both modes default to the `.ir` extension, print `已生成中间表示文件：<路径>` on success, and create a missing output parent directory. `--调试` does not change transpile output; `--发布` disables the assertion primitive. Default transpile ignores `--目标`; in `--最终` mode it selects the runtime and platform adapter modules.

## JSON output for checks

`检查 --json` and `检查项目 --json` print a single JSON line. The top-level object has `ok`, `file`, and `diagnostics`; each diagnostic has `file`, `code`, `severity`, `line`, `column`, and `message`. `severity` is currently always `"error"`. Configuration, project, and command-line errors without a source position use line `0` and column `0`.

```json
{"ok":false,"file":"源/主程序.雅","diagnostics":[{"file":"源/主程序.雅","code":"Y3002","severity":"error","line":2,"column":1,"message":"名称“甲”已经存在；改写状态请用“变为”。"}]}
```

A successful check prints `{"ok":true,"file":"源/主程序.雅","diagnostics":[]}`.

Diagnostic codes are grouped by stage (`Y1001` lexical, `Y2001` syntax, `Y3001` type, `Y3002` name, `Y4001` module/config, `Y5001` input/output, `Y0001` internal). See [Diagnostics, JSON and ASTs](/en/docs/diagnostics/) for the full tables and recovery rules.

## Default output paths

| Command | Default output |
| --- | --- |
| `编译` | Source path with the extension replaced: `.exe` on Windows, `.elf` for bare metal, no suffix on Linux and macOS |
| `转译` | Source path with the extension replaced by `.ir` (both modes) |
| `构建`, `运行`, `测试` | Manifest `输出`, or `构建/<名称>`, plus the target suffix: `.exe` on Windows, `.elf` for bare metal, none on Linux and macOS |
| `检查`, `检查项目`, `语法树`, `版本`, `帮助` | Standard output only; no files |

## Exit codes

| Code | Meaning |
| --- | --- |
| `0` | Success, including a passing test run |
| `1` | Compilation, check, configuration, option, or command error; also `运行`/`测试` on a cross target or with missing bare-metal tools |
| `2` | Program runtime error, including an assertion failure in a test entry |
| `3` | Runtime resource exhaustion: out of memory or call stack overflow |

Runtime errors are reported by the Yayan runtime with an `R` code, the current source file, line, and column, and a call stack from inner to outer frames. Compile errors print `Y` codes in the source language of the analyzed file.
