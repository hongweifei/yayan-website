---
title: "Compiler Architecture"
description: "How the Yayan compiler turns one unified frontend into native executables through lowering, target-independent IR, linking, seven optimization passes, root planning, validation, and a replaceable compile backend."
group: internals
order: 7
updated: 2026-12-18
---

# Compiler Architecture

This page describes Yayan 0.51, the current release (0.50 is the previous release). The compiler, written in D, has its core library under `源/核心` and entry at `入口/主程序.d`; one executable writes native binaries directly, with no external toolchain, compiler, assembler, or linker.

## Six layers

Each layer depends only on public modules below it.

| Layer | Directory | Responsibility |
| --- | --- | --- |
| Common | `源/核心/公共` | Diagnostics, target model, build modes, JSON, file system |
| Language | `源/核心/语言` | Types, built-in table, syntax tree, node visitor |
| Frontend | `源/核心/前端` | Language config, lexer, dialects, symbols, progressive and refinement typing |
| Lowering | `源/核心/降级` | Value and raw lowering, scalars, runtime primitives and contracts |
| Backend | `源/核心/后端` | IR, optimization, root planning, layout, backend interface and registry, native backend, writers |
| Driver | `源/核心/驱动` | Command line, pipelines, project model and cache, bare-metal tools |

The Chinese, English, and Japanese frontends share one token stream, AST, symbol table, type checker, and native backend. Language configuration supplies word forms; dialect modules supply sentence order.

## Compilation pipeline

```mermaid
flowchart LR
    Src["Yayan source files"] --> Frontend["Unified frontend: lexer, parser, symbols, types"]
    Frontend --> Lower["Lowering: value functions"]
    Lower --> IR["Target-independent IR"]
    IR --> Merge["Merge modules"]
    Merge --> Link["Link and resolve runtime hooks"]
    Link --> Check1["Validate"]
    Check1 --> Opt["Seven-pass optimization"]
    Opt --> Plan["Root planning: live-root bitmaps"]
    Plan --> Check2["Re-validate"]
    Check2 --> Backend["Compile backend: native"]
    Backend --> Exe["Native executable"]
```

`编译编排` in `源/核心/驱动/编译编排.d` resolves the target, looks up the backend in the registry, validates its capabilities, and calls `构建最终模块` in `编译流水线.d`. The shared pipeline lowers user source in value-function mode, loads `运行库.雅` and the platform adapter in raw-function mode, merges the modules, requires and resolves nine runtime hooks (initialization, shutdown, root-frame enter and leave, register global, and others), then links, validates, optimizes, plans roots, and revalidates. The selected backend's `生成可执行文件` receives the final module, target, and build mode and returns executable bytes. Validation failure stops compilation. `转译` prints the unlinked IR of the user program alone; `--最终` dumps the final module without invoking a backend or writing an executable.

## Intermediate representation, opcodes, and slots

The IR in `源/核心/后端/中间表示` describes functions, slots, and instructions without physical registers. `操作码模式` in `指令/模式.d` is the single authoritative table for opcode metadata and data-flow properties: category, index domain, allowed fields, per-slot requirements and read modes (not read, read content, take address, write-only result), and attributes (writes result, may trigger collection, terminates, branches, calls, pure word operation, removable, reads or writes memory). Validation, control-flow and liveness analysis, and every optimization pass read this table.

User value slots hold sixteen-byte boxed values; runtime and platform modules use raw-function mode on machine words. First all value slots are allocated, each sixteen bytes and aligned to sixteen, so slot `i` (zero-based) starts at root-frame base plus `i × 16`; then eight-byte word slots follow in slot-table order, with the total rounded to sixteen bytes.

`中间函数.根序言长度` records the instruction count of the GC root-prologue prefix. A value-function prologue clears bitmap word slots, takes the first value slot's address, writes the value-slot count and bitmap address, and calls `运行库·根帧进入`. An entry value function also runs `取全局地址` and `运行库·注册全局` for each value-typed global; raw functions have length zero. Normal returns call `运行库·根帧离开`, and self tail calls reuse the current root frame. Optimizer rewrites maintain this boundary through `同步指令映射` and never delete or reorder prefix instructions.

## Optimization pipeline

The optimizer runs seven passes in three stages; all switches are enabled by default. The fixed-point phase is capped at 16 rounds and stops when a round makes no change.

| Stage | Passes |
| --- | --- |
| Preprocessing | Original function inlining, value fast-op expansion |
| Fixed point (at most 16 rounds) | Constant folding, copy propagation, unreachable cleanup, dead-code elimination |
| Finalization | Address hoisting |

Original function inlining handles only straight-line leaf raw functions with no branches, calls, root prologue, or tail-call hints and at most 24 instructions. Value fast-op expansion rewrites the nine linked runtime binary arithmetic and comparison primitive calls into tag checks plus native word or floating-point operations, falling back to the original call when unsafe. Constant folding and copy propagation work inside basic blocks; unreachable cleanup uses control-flow reachability, and dead-code elimination uses liveness. After the fixed point, address hoisting moves a single-definition `取槽地址` or `取全局地址` whose result is a word slot to just after the prologue so it runs once. Every pass protects the root prologue and keeps slot numbers, function-table order, entry and hook indices unchanged; `优化模块` reports fixed-point rounds, per-pass run and modification counts, and instruction reduction.

## Replaceable compile backends

`接口/编译后端.d` defines `后端标识` (`原生`/`native`, `LLVM`/`llvm`), `解析后端标识`, `后端能力`, and `编译后端`. `后端能力` stores the exact architecture, system, format, and bare-metal matrix and whether a backend depends on an external toolchain. A backend provides an identifier, name, description, capabilities, supported targets, and `生成可执行文件`, which takes a linked, optimized, root-planned, validated `中间模块`, a `编译目标`, and a `构建模式` and returns executable bytes.

| Backend | Identifier | Status |
| --- | --- | --- |
| Native | `原生` / `native` | Registered built in; covers all seven targets; no external toolchain |
| LLVM | `LLVM` / `llvm` | Reserved; selecting it errors before analysis and lists backend `原生` |

`后端注册表` rejects empty instances and duplicate registrations and supports lookup and enumeration. `后端/内置.d` registers only the native backend; `原生/后端.d` wraps the x86_64 and AArch64 architecture backends and the PE32+, ELF64, and Mach-O 64 writers. Adding one means implementing `编译后端` and registering it there.

## Further reading

- [Lexing and compilation pipeline](/docs/spec-03/) (Chinese spec)
- [Runtime and Memory Management](/en/docs/runtime/)
- [Targets, Cross-Compilation, and Bare Metal](/en/docs/targets/)
- [Command-Line Reference](/en/docs/cli/)
