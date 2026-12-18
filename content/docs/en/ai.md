---
title: "AI-Native Guide"
description: "AI-native describes a design stance for the Yayan language and toolchain rather than a built-in model: complete sentences, indentation-independent syntax, a deterministic specification with snapshots, stable diagnostic codes, machine-readable checks, normalized ASTs, and refinement types."
group: reference
order: 10
updated: 2026-12-18
---

# AI-Native Guide

This page describes Yayan 0.51, the current release (0.50 is the previous release). "AI-native" in Yayan refers to a design orientation for the language and toolchain, not an embedded model. Complete sentences, indentation-independent syntax, a deterministic specification, stable diagnostic codes, and machine-readable check and syntax-tree output reduce uncertainty when models and tools generate, check, and repair code. Yayan exposes no built-in model-calling interface, and has no keyword or runtime function named after AI.

## Features designed for models and tools

- **Complete sentences with explicit structure.** Definitions, assignments, calls, conditions, and loops are full sentences. A colon opens a statement group, commas separate its statements, a period closes it, and a semicolon separates clauses that already contain commas or closes a conditional's true branch.
- **Indentation-independent syntax.** Spaces, tabs, full-width spaces, and line breaks are layout only and never take part in grouping. Indenting four spaces per level is recommended, but changing indentation never alters meaning.
- **Deterministic specification and syntax snapshots.** `文档/语言规范.md` defines all lexis, sentence patterns, types, and runtime semantics for the current version. Section 17 defines syntax freezing: the syntax and AST shape of `0.20` are the frozen baseline, with Chinese, English, and Japanese consistency snapshots compared character by character.
- **Stable diagnostic codes.** Compile-time diagnostics use `Y` and runtime errors use `R`; each code maps to a fixed stage, so scripts can branch on codes reliably.
- **Progressive typing and refinement types.** Type checking is progressive: fuller annotations leave fewer static ambiguities. A refinement type constrains values with a validation program: `编译时校验` decides literal arguments at compile time, `运行时校验` runs at declarations, assignments, and argument passing, and the judgment `甲是偶数` evaluates the validation program.

Refinement types express constraints directly in the type system. The following program compiles and prints `8`; assigning `七` instead of `八` raises runtime error `R1001` because the value fails the refinement type:

```雅言
偶数基于整数，甲在运行时校验：
    返回甲除以二的余数等于零。

值（偶数）为八。
输出值。
```

## Machine-readable diagnostics and syntax trees

| Command | Output | Performs type checking |
| --- | --- | --- |
| `雅言 检查 源文件 --json` | One-line JSON diagnostics for a single file | Yes |
| `雅言 检查项目 --json` | One-line JSON diagnostics for the project entry and all source files | Yes |
| `雅言 语法树 源文件` | Normalized syntax-tree JSON | No |

```sh
雅言 检查 源/主程序.雅 --json
雅言 检查项目 --json
雅言 语法树 源/主程序.雅
```

When `检查 --json` and `检查项目 --json` succeed, they print:

```json
{"ok":true,"file":"源/主程序.雅","diagnostics":[]}
```

When they fail, they print one line whose contents vary with the diagnostics:

```json
{"ok":false,"file":"源/主程序.雅","diagnostics":[{"file":"源/主程序.雅","code":"Y3001","severity":"error","line":2,"column":1,"message":"类型不匹配：变量“乙”声明为“文本”，却得到“数值”。"}]}
```

Diagnostic codes are separated by stage: `Y1001` lexical, `Y2001` syntax, `Y3001` type, `Y3002` name resolution and declaration conflicts, `Y4001` module or project configuration, `Y5001` input/output, and `Y0001` internal compiler error. `severity` is currently always `error`. Configuration or command-line errors without a source position use `line: 0` and `column: 0`. Multiple recoverable errors in one file are collected item by item. Type checking is skipped when lexical, syntax, or module-structure diagnostics exist, which avoids cascading errors. `检查项目` determines each module's language along the actual import chain from the entry; each diagnostic's `file` points to its specific source file.

`语法树` performs no type checking. It prints the AST JSON normalized by the lexical and syntax stages. The Chinese, English, and Japanese frontends produce the same node categories, so tools can analyze or rewrite all three languages with one structural model. The three frontends share the canonical token stream, AST, symbol table, type checker, and native backend; language configuration supplies word forms, and dialect modules supply sentence order. Equivalent programs therefore yield the same AST shape. For the declaration `甲为三。`, the output is:

```json
{"类别":"程序","子":[{"类别":"声明","名称":"甲","初值":{"类别":"字面数","值":3}}]}
```

## Workflow for models and tools

Use the compiler in the following order to keep generation separate from verification:

1. **Generate.** State the target, version `0.51`, and input/output constraints, and ask for formal written Yayan. Write complex expressions as intermediate variables first; do not use parentheses for grouping and do not rely on indentation for hierarchy.
2. **Check.** Run `雅言 检查 源文件 --json` for one file or `雅言 检查项目 --json` for a multi-module project, and parse the single line of JSON.
3. **Repair.** Use each diagnostic's `code`, `file`, `line`, `column`, and `message` to locate and fix the problem. One response may contain several independent errors; handle each item, then check again.
4. **Verify behavior.** Compile with `雅言 编译` and run the product, or use `雅言 运行` and `雅言 测试`. To inspect the compiler's result, run `雅言 转译 源文件 --最终`, which shows the final intermediate representation after merging, linking, validation, optimization, and live-root planning. Default `转译` prints only the unlinked user program and does not load the runtime.

A prompt can state these constraints directly and define what to do on failure:

```text
Write a program in Yayan 0.51 using the formal written style and full-width punctuation.
Do not use parentheses for grouping; introduce an intermediate variable when you need to change evaluation order.
When finished, run: 雅言 检查 <file> --json
If ok is false, fix each diagnostic in diagnostics by code, line, and column, then check again.
```

## What not to assume

Yayan has no built-in model calls. It does not provide exceptions, threads, coroutines, locks, or atomics, and it has no syntax for directly iterating a map. Express expected failures with payload-carrying enums; to iterate a map, first take the table returned by `映射键` or `映射值`. `--后端` is accepted only by `编译`, `构建`, `运行`, and `测试`; `检查`, `转译`, and `语法树` reject the option. Only the native compile backend is registered built in; selecting `LLVM` reports an error before analysis.

## Further reading

- [Diagnostics and error codes](/en/docs/diagnostics/)
- [Diagnostics](/docs/spec-12/) (Chinese spec)
- [Syntax freezing and consistency](/docs/spec-17/) (Chinese spec)
