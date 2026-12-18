---
title: "Written for Humans and Models Alike: Yayan's AI-Native Design"
summary: "Yayan is called AI-native, yet its compiler embeds no language model. Complete sentences, stable diagnostic codes, JSON diagnostics and canonical AST output make programs easy for tools to inspect and repair."
date: 2026-12-15
category: ai
tags: ["AI", "Language Design"]
author: "Yayan Team"
cover: ai
featured: true
---

Yayan describes itself as AI-native, and the phrase invites a reasonable question: where is the model? There is none in the compiler. Yayan embeds no language model and calls no cloud AI service. Here, AI-native describes how the language and toolchain are shaped: programs are complete, explicit sentences, the grammar is deterministic, errors carry stable codes and exact positions, and the toolchain exposes structured output that a program, editor, or model can read without guessing.

## Sentences That Name Their Parts

Yayan favors sentence patterns with explicit roles over punctuation-dense expressions. A function definition names what it accepts and returns: `平方函数接受甲（数值），返回甲乘甲。`. Declaration and change use different words: `甲为三。` introduces a name, `甲变为四。` updates it, `总和加上序。` accumulates. Calls are grouped by purpose: `求五的平方` asks for a value, `用五求平方` and `以一、二、三求合计三` present the object with a tool phrase, `介绍大黄。` is verb-object, and `作狗“大黄”、“柴犬”，记作狗名（文本）。` captures a result. Judgments read as claims: `甲是学生`, `甲不是六`.

Type definitions are equally explicit: records use `由……组成`, maps use `将……映射到……`, enums use `分为……`. Variables and functions live in separate namespaces; colliding declarations are rejected with `Y3002`, so each name in an expression has one reading. Complex calculations are split into named intermediate variables rather than nested parenthesized expressions, and functions may call each other regardless of definition order. These are finite localized patterns, not open-ended natural language understanding, and that finiteness makes them predictable for generators and reviewers.

## Diagnostics Built for Machines

Compiler diagnostics use stable codes grouped by stage: `Y1001` lexical, `Y2001` syntax, `Y3001` type, `Y3002` name conflict, `Y4001` module, project, or configuration, `Y5001` input/output, and `Y0001` internal. Runtime errors use an `R` series: `R1001` value and type, `R2001` arithmetic, `R3001` index and key, `R4001` assertion, `R5001` builtin call, `R9001` resource and text conversion, and `R0001` unclassified.

The `--json` flag on `check` and `check-project` emits a single JSON line:

```json
{"ok":false,"file":"源/主程序.雅","diagnostics":[{"file":"源/主程序.雅","code":"Y3001","severity":"error","line":4,"column":1,"message":"..."}]}
```

Each diagnostic carries the source file, code, severity, line, and column; severity is currently always `error`. Errors in imported modules point at the module file, and diagnostics without a source location use line and column `0`. Messages are in the source language. `check-project` collects every recoverable diagnostic, orders them by discovery within a file and project source order across files, and deduplicates by file, code, and message.

Recovery is built for repair loops. Independent type errors in one file are reported separately; undefined names become placeholder nodes, undefined functions keep their call nodes, and an arity error is recorded without abandoning the statement. Name diagnostics do not suppress type checking, while lexical, syntax, or module-structure errors do, avoiding cascades from a broken parse.

## Canonical AST and Gradual Types

The `ast` command, also spelled `语法树`, prints the normalized AST as JSON without type checking:

```sh
雅言 check-project --json
雅言 ast 源/主程序.雅 --lang english
```

All three frontends produce this same AST. Nodes store symbol numbers assigned during parsing, and one visitor interface drives both type checking and AST serialization. Snapshot tests compare AST shapes for Chinese, English, and Japanese programs, so a tool that consumes the tree needs no separate parsers. New consumers implement the node visitor in `源/核心/语言/节点访问者.d`.

Typing is gradual, so static checks can be added incrementally. Anything unannotated is treated as `任意` and keeps runtime checks; each annotation adds a compile-time obligation at that declaration, parameter, field, or return without rewriting the program.

Refinement types attach a validation program to a base type. `偶数基于整数，甲在运行时校验：` binds the tested value to `甲` and decides membership with ordinary statements. `编译时校验` runs the checker during compilation and requires literal arguments; `运行时校验` runs it at declarations, assignments, and calls. The base type can be any known type, including another refinement, and layers are checked in order.

```雅言
偶数基于整数，甲在运行时校验：
    返回甲除以二的余数等于零。

甲（偶数）为四。
值（整数）为五。
乙（偶数）为值。
```

The program compiles, passes the first check, and stops at `乙（偶数）为值。` with a runtime error reporting that the value does not satisfy the refinement type “偶数” and exit code 2. The judgment `甲是偶数` is evaluated by the same checker program and folds to `真` when the static type is already the refinement. `类型` reports the base type name, because refinements constrain checking, not representation.

## One Semantics, Three Frontends

Whitespace, newlines, tabs, and indentation are layout only; statement groups come from punctuation, so indentation and line breaks between statements do not change the tree. Chinese, English, and Japanese share one canonical token stream, symbol table, type checker, and native backend, differing only in language config and dialect modules. Diagnostics are dispatched per source language, standard library names such as `Math` or `数学` map to canonical function keys, and `#language 英文` lets one file opt into another frontend. A tool learns one semantics and can read all three.

## What AI-Native Does Not Mean

It does not mean an embedded assistant, an LLM API, or a cloud dependency. The compiler is deterministic, makes no network calls, and knows nothing about prompts. English and Japanese diagnostics for unregistered entries may fall back to Chinese canonical terms, and runtime error text is always Chinese canonical terminology. What the design offers automated readers and writers is a clean interface: explicit sentences, deterministic structure, stable codes, positions, JSON diagnostics, a canonical AST, and checkable refinements. See the [AI design notes](/en/docs/ai/), [diagnostics guide](/en/docs/diagnostics/), [multilingual guide](/en/docs/multilang/), [CLI reference](/en/docs/cli/), and the [Chinese specification, section 12](/docs/spec-12/).
