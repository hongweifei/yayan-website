---
title: "Yayan 0.51 progress: the native backend is usable"
summary: "v0.51 is in development: the compiler now uses its own native backend, with a unified frontend, target-independent IR, seven optimization passes, precise root frames and root planning. It can produce executables for seven targets today. A Windows native development snapshot is available."
date: 2026-12-18
category: announcement
tags: ["Development", "0.51", "Native backend"]
author: "Yayan Team"
cover: native
featured: true
---

v0.51 is being developed on the main branch and has not been formally released; the native backend is already usable. Download the Windows native development snapshot, or build from source, to generate target executables directly.

## Seven targets, written directly

The native backend includes x86_64 and AArch64 architecture backends, image materials, and PE32+/ELF64/Mach-O 64 writers. It covers Windows, Linux and macOS on both architectures, plus an x86_64 bare-metal ELF image, with a bootable ISO when Limine and xorriso are available. Compiling user programs requires no external toolchain.

## IR and optimization

The frontend lowers Chinese, English and Japanese into one AST, then into a target-independent low-level IR. The opcode-mode table is the single authority for fields, slots and attributes. Seven optimization passes — original inlining, fast value-operation expansion, constant folding, copy propagation, unreachable cleanup, dead-code elimination and address hoisting — iterate to a fixed point of at most 16 rounds. A hot word-slot register pool keeps frequent slots in registers: five on x86_64 and ten on AArch64.

## Precise root frames and reclamation

Value functions carry bitmap root frames. Before every safe point that may trigger collection, the root planner writes a liveness mask for the active value slots; the collector follows global roots and set slots, reclaiming reference cycles as well. The runtime, platform adapters and numeric algorithms are written in Yayan and shipped with the compiler.

## A pluggable backend

The compiler-backend interface, capability matrix and registry are separate. The native backend is registered today; an LLVM backend can join by implementing the same interface and registering. Selecting `--后端 LLVM` currently fails before analysis, lists the available `原生` backend and writes no output.

## Try it

- Download the [Windows native development snapshot](/en/download/).
- Build from source on GitHub or Gitee following the [installation guide](/en/docs/install/).
- v0.50 remains the current stable release; the 0.51 version number, interfaces and performance are still being polished and will be updated at release.

Report issues and suggestions through our [communication channels](/en/communicate/).
