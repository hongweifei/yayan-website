---
title: "Quick Start"
description: "Write your first Yayan program, compile and run it on Windows, Linux, or macOS, create and run a project, and verify a loop with real output."
group: "getting-started"
order: 2
updated: 2026-12-16
---

# Quick Start

This page takes you from a first program to a compiled native executable with Yayan 0.51 development build. Yayan source reads like an article: in Chinese, words are written without spaces and punctuation alone groups statements; line breaks and indentation are for readability and do not affect the grammar. The examples below assume `雅言` is available as `.\构建\雅言.exe` on Windows or `./构建/雅言` on Linux and macOS; a packaged install uses the same commands with its own `雅言.exe` path.

## Your first program

Save the following as `你好.雅`.

```雅言
“第一个雅言程序。”
名字为“世界”。
输出“你好，”、名字、“！”（第一条消息）。
```

The first line is a standalone string, which acts as a comment and generates no code. `名字为“世界”` declares the name `名字` with the text value `世界`. `输出` prints its arguments in order, separated by the enumeration comma `、` in the source. The parenthesized `（第一条消息）` after the statement is an annotation; the compiler ignores its content.

On Windows:

```powershell
.\构建\雅言.exe 编译 .\你好.雅 -o .\你好.exe
.\你好.exe
```

On Linux and macOS:

```sh
./构建/雅言 编译 ./你好.雅 -o ./你好
./你好
```

Both print:

```text
你好，世界！
```

When `-o` is omitted, `编译` replaces the source extension with the target suffix: `.exe` on Windows, `.elf` for bare metal, and no suffix on Linux and macOS. Missing parent directories of the output path are created automatically.

## Create and run a project

A project groups sources, modules, tests, and build output around a `项目.json` manifest. `新建` creates the skeleton.

```powershell
.\构建\雅言.exe 新建 我的项目
cd 我的项目
..\构建\雅言.exe 构建
..\构建\雅言.exe 运行
```

`新建` creates `我的项目/` in the current directory with `项目.json`, `源/主程序.雅`, and `测试/主程序.雅`. `构建` compiles the entry and writes `构建/我的项目.exe` on Windows. `运行` builds when necessary and runs the product; the generated entry prints `你好，雅言！`.

The project commands are summarized below.

| Command | Role |
| --- | --- |
| `雅言 新建 名称` | Create a project skeleton in the current directory |
| `雅言 构建` | Read `项目.json` and compile the entry |
| `雅言 运行` | Build and run; arguments after `--` are passed to the program |
| `雅言 测试` | Build and run the test entry, judging by exit code |
| `雅言 清理` | Delete the project's `构建` directory |
| `雅言 锁定` | Resolve the dependency graph and write `项目.lock.json` |

The conventional layout is:

```text
我的项目/
  项目.json
  项目.lock.json (optional; written by 雅言 锁定)
  源/
    主程序.雅
  模块/
    工具.雅
  测试/
    主程序.雅
  构建/
```

From inside `我的项目`, call the compiler by relative or absolute path as shown above. Program arguments are passed as `雅言 运行 -- 参数1 参数2`. To check types without producing an executable, run `雅言 检查 源/主程序.雅`; add `--json` for machine-readable output. `雅言 语法树 源/主程序.雅` prints the normalized syntax tree as JSON.

## Build modes

`编译`, `构建`, `运行`, and `测试` accept `--调试` (`--debug`) and `--发布` (`--release`).

| Mode | Behavior |
| --- | --- |
| Default or `--调试` | Keeps assertions; currently does not change the generated code |
| `--发布` | Disables runtime assertion calls; arguments are still evaluated |

The two flags cannot be combined. Project caches are separated by build mode, target, and backend, so switching modes triggers a rebuild.

## Verify with a real result

The following program computes the sum of the squares from one to ten. The `平方` function returns its argument times itself; the count loop binds `序` to each value from one to ten and adds `序的平方` to `总和`.

```雅言
“计算一到十的平方和。”
平方函数接受甲（数值），返回甲乘甲。

总和为零。
对于从一到十的每一个序：
    总和加上序的平方。
最后，输出总和。
```

Compile and run it:

```powershell
.\构建\雅言.exe 编译 .\平方和.雅 -o .\平方和.exe
.\平方和.exe
```

The output is:

```text
385
```

`最后，` is a discourse connective that marks the closing sentence; connectives must be followed by a comma and do not change execution order.

## Next steps

- [Install Yayan](/en/docs/install/) — package contents, building from source, and environment variables.
- [Projects and Dependencies](/en/docs/project/) — `项目.json`, version constraints, lock files, and modules.
- [Chinese language spec](/en/docs/spec-01/) — the normative specification (in Chinese).
- [Learn](/en/learn/) — the guided learning path.
- [Playground](/en/playground/) — try programs in the browser.
