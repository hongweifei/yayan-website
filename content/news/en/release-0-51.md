---
title: "Yayan 0.51 released: the native backend and natural Chinese syntax"
summary: "Yayan 0.51 is now officially released (commit be3d2d6): a self-developed native backend for seven targets with no external toolchain, global optimization fixed points, precise root frames, versioned AST JSON, and a standard library split into five explicit modules."
date: 2026-12-19
category: release
tags: ["Release", "0.51"]
author: "Yayan Team"
cover: native
featured: true
---

Yayan 0.51 was officially released on December 19 (commit `be3d2d6`). It is the current release, and the official Windows x86_64 package is available on the download page.

## A self-developed native backend

The compiler consists of a unified frontend, lowerer, target-independent low-level IR, merge/link/validation, a global optimization fixed point, and a pluggable compiler-backend interface. The built-in native backend combines x86_64 and AArch64 architecture backends, image materials, and PE32+/ELF64/Mach-O 64 writers to emit executables directly for Windows, Linux and macOS on both architectures plus x86_64 bare metal — seven targets in total. Compiling user programs needs no external toolchain. The LLVM extension interface is reserved but not connected yet.

Optimization passes iterate to a fixed point: original inlining, fast value-operation expansion, global constant propagation, global copy propagation, available-expression elimination, loop-invariant code motion, dead-code elimination and address hoisting. Both backends share a hot word-slot register-allocation plan — five registers on x86_64 and ten on AArch64. All three executable formats now emit symbol and string tables for debuggers, profilers and disassemblers.

## Runtime and precise reclamation

Value functions use a precise live-root-frame ABI, and the root planner writes live value-slot bitmaps before safe points. Function entry records exact stack usage and reports stack-overflow diagnostics; x86_64 and AArch64 probe stack pointers page by page for large frames as precise stack-pointer protection. The runtime, platform adapters, numeric algorithms and text containers are written in Yayan and ship with the compiler; bare-metal output goes to COM1 and reports exit status through QEMU `isa-debug-exit`.

## Standard library refactored

The standard library is split into five explicit import modules — math, map, command line, text and table — and the core built-ins are narrowed to 43. Standard-library files declare a Chinese language directive on their first line, while runtime and platform modules omit it and resolve by the calling language. The runtime, platform adapters, standard library and examples were adapted to natural Chinese writing.

## Natural Chinese syntax and versioned AST JSON

Chinese source supports natural spacing-free writing and covers patient, evaluation, instrumental and verb-object sentence patterns plus judgment sentences, multiple patients and postfix chains. Instrumental sentences may omit `求` by context; verb-object sentences capture results with `记作`. Commas and semicolons group by meaning, and enumeration commas in output are disambiguated by predicate arity. A space is required after the `#语言` / `#language` directive word.

`语法树` emits AST JSON in a versioned envelope containing `格式`, `版本` and `根`; node categories are explicitly registered in `节点类别表` and dispatched exhaustively by visitors, with AST regression snapshots maintained per release.

## Upgrade and download

Running `雅言 版本` should print `雅言编译器 0.51`. The 0.50 additions — the `用` preposition, result capture with `记作`, and the text-address and memory-value built-ins — remain available in 0.51.

Get the official Windows x86_64 package from the [download page](/en/download/). For syntax details see the [language specification](/docs/spec-01/) (Chinese) and the [syntax reference](/docs/spec-13/), and see the [0.50 release notes](/en/news/release-0-50/) for the previous release.
