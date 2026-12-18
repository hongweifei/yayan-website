---
title: "Frequently Asked Questions"
description: "Answers about Yayan's punctuation-based grouping, the dual role of parentheses, expressions without grouping parentheses, how it differs from languages that allow Chinese identifiers, the LLVM backend, generated formats, toolchain requirements, memory collection, arguments, modules, contributing, and syntax stability."
group: reference
order: 12
updated: 2026-12-18
---

# Frequently Asked Questions

This page describes Yayan 0.51, the current release (0.50 is the previous release). The built-in native backend is available and registered by default; answers follow the README and the Chinese specification.

## Why is there no need for spaces or indentation to group code?

Spaces, tabs, full-width spaces, and line breaks are layout only; punctuation decides grouping. A colon opens a group, a comma separates statements, a period closes it, and a semicolon splits long clauses containing commas or closes a conditional's true branch. Indentation is recommended but never changes meaning. See the [lexical spec](/docs/spec-03/) and [statement groups spec](/docs/spec-04/) (Chinese specs).

## How can parentheses both annotate types and act as annotations?

In Chinese source, position distinguishes them: `（数值）` or `（文本）` right after a declaration, parameter, or capture name is a type annotation; elsewhere `（说明）` is an annotation. Annotations may nest, cannot span lines, and are skipped by the scanner without evaluating or affecting order. A name needing both puts the annotation after its type annotation. English and Japanese use parentheses only for declarations, parameters, and calls. See the [type annotation spec](/docs/spec-08/) (Chinese spec).

## Why can expressions not use parentheses for grouping?

Chinese parentheses are reserved for type annotations and annotations, and square brackets only group record and map literals; neither groups general expressions. Bind subexpressions to variables first:

```雅言
下一为甲减一。
结果为一乘以下一的阶乘。
```

This keeps source linear. See the [expression spec](/docs/spec-07/) (Chinese spec).

## How is Yayan different from languages that allow Chinese variable names?

Languages such as Python allow Unicode identifiers, so Chinese variable names work naturally there; that is a mature, general-purpose design. Yayan's difference is scope: keywords, sentence patterns, punctuation, standard-library names, and runtime terms follow Chinese article prose, and all three frontends share one AST, type checker, and native backend. See the [language specification](/docs/spec-01/) (Chinese spec) and [Multilingual Frontends](/en/docs/multilang/).

## Can I write programs in English or Japanese?

Yes. Select it with `--语言`, the manifest's `语言` field, or a first-line directive such as `#language 英文` or `#语言 日文`. English and Japanese accept defined sentence patterns with native keywords and word order, not arbitrary natural text. All three frontends share one AST, symbol table, type checker, and backend. See [Multilingual Frontends](/en/docs/multilang/).

## Is the LLVM backend usable now?

Not yet. `接口/编译后端.d` defines `编译后端`, `后端标识` (`原生`/`native`, `LLVM`/`llvm`), and `后端能力`, but `后端/内置.d` registers only native. Selecting LLVM via `--后端 LLVM` or a manifest fails before analysis, lists available backend `原生`, and produces no output. To enable it, implement `编译后端` and register it in `后端/内置.d`. See [Compiler Architecture](/en/docs/architecture/).

## Which platforms can it target?

The built-in native backend supports seven targets:

| Targets | Format |
| --- | --- |
| `windows-x86_64`, `windows-aarch64` | PE32+ |
| `linux-x86_64`, `linux-aarch64` | ELF64 |
| `macos-x86_64`, `macos-arm64` | Mach-O 64 |
| `裸机` | ELF64 |

Omit `--目标` or write `宿主` to build for the host; write `system-architecture` to cross-compile. `运行` and `测试` do not execute cross-target products. See [Targets, Cross-Compilation, and Bare Metal](/en/docs/targets/).

## Does compiling a program require an external compiler?

No external compiler, assembler, linker, or toolchain is needed: the built-in native backend writes PE32+, ELF64, or Mach-O 64 files directly. Building the compiler from source needs DUB and DMD or LDC. Bare-metal ISO packaging optionally uses Limine and xorriso, QEMU only runs and tests, and the separate compiler cross-build tool uses LDC and zig. External functions resolve at runtime through default libraries such as `libc.so.6`, `ucrtbase.dll`, and `libSystem.B.dylib`. See [Targets, Cross-Compilation, and Bare Metal](/en/docs/targets/).

## How is runtime memory reclaimed?

The runtime uses precise root frames plus a separate global root table with mark-sweep collection. Each value function registers a root frame with a live-slot bitmap; root planning writes live masks before safepoints where collection may occur. Collection runs at the allocation threshold or under memory pressure, marks objects reachable from global roots and live slots, and sweeps the rest. Cycles are collected and objects never move. See [Runtime and Memory Management](/en/docs/runtime/) and the [runtime semantics spec](/docs/spec-11/) (Chinese spec).

## Can a program read command-line arguments?

Yes. `命令行参数` returns a table of text indexed from one, excluding the program name; `命令行参数个数` gives the count. `雅言 运行 -- 参数` passes everything after the double dash. Windows parses quotes, backslashes, empty arguments, and Unicode by Microsoft runtime rules into UTF-8; Linux and macOS copy process arguments.

```雅言
参数为命令行参数。
输出“参数个数：”、参数的长度。
```

See the [built-in functions spec](/docs/spec-10/) (Chinese spec).

## How are modules and dependencies organized?

A project root holds `项目.json`; `雅言 新建` creates the skeleton. Sources import modules with `引入《模块名》。`; `·` separates package and module path; `为别名` shortens qualified calls. Modules contain only type definitions, function definitions, and imports, with no top-level statements; functions and types use per-module namespaces. Dependencies go under `依赖` with local paths and version constraints; `模块.公开` controls visibility; `雅言 锁定` writes `项目.lock.json`, and a stale lock asks you to lock again. See [Projects and Dependencies](/en/docs/project/) and the [modules spec](/docs/spec-09/) (Chinese spec).

## How can I contribute?

The project is on [GitHub](https://github.com/hongweifei/yayan) and [Gitee](https://gitee.com/hongweifei/ya-language); either is fine. Start with issues, documentation, examples, or tests, or submit code: build the compiler per the README, run `dub test`, and for syntax or AST changes update and review consistency snapshots. Explain motivation, scope, and verification.

## Will the syntax change frequently?

Since 0.50, `0.20`'s syntax and AST shape are the frozen baseline. `测试/一致性/快照` stores Chinese, English, and Japanese AST snapshots compared character by character. After changing lexing, sentences, or expressions, run `dub run --config=更新快照` and review the diff. Syntax changes must raise the version and be recorded in section 16; new commands or backend capabilities that leave syntax unchanged need no snapshot update. See the [version notes](/docs/spec-16/) and [syntax freezing](/docs/spec-17/) (Chinese specs).
