---
title: "Runtime and Memory Management"
description: "Yayan's runtime is written in Yayan and provides sixteen-byte boxed values, precise root frames and safepoint bitmaps, block allocation with mark-sweep collection, ordered maps, UTF-8 text, exact decimal conversion, input, arguments, random numbers, runtime errors, and platform memory handling."
group: internals
order: 8
updated: 2026-12-18
---

# Runtime and Memory Management

This page describes Yayan 0.51, the current release (0.50 is the previous release). The runtime is written in Yayan under `运行库/雅言`; the compiler loads `运行库.雅` and the platform adapter in raw-function mode. User programs use sixteen-byte boxed values and runtime primitives.

## Module organization

`运行库.雅` handles the state block, initialization and shutdown, root frames, and public wrappers; `运行库/` holds implementation modules, and `数值.雅` fronts `数值/`. Platform adapters in `运行库/平台` serve Windows, Linux, macOS, and bare metal, providing output, input, heap allocation and release, memory copy, exit, random numbers, time, command-line arguments, port access, and stack capacity. The compiler finds the runtime via `YAYAN_RUNTIME`, `雅言运行库`, or adjacent directories.

## Boxed values and precise root frames

Values fall into eleven categories: number, integer, long integer, address, byte, text, truth, table, map, enum, and null. Each sixteen-byte slot carries a tag and payload: scalars are inline, while tables, maps, records, and enums reference managed objects. Collection scans only exact live slots.

- Global value variables register in a separate global root table at entry via `注册全局`.
- On entry a value function calls `根帧进入(slot base, value slot count, bitmap address)`; before a normal return it calls `根帧离开`, popping frames last-in-first-out. Self tail calls reuse the current root frame.
- Each frame records 24 bytes `{slot base, value slot count, bitmap address}`; state-block offsets 192, 200, and 208 hold the frame-array address, count, and capacity. Growth avoids collection; failure exits with code 3.
- A bitmap has `(value slot count + 63) / 64` eight-byte word slots; slot `i` is at `slot base + i × 16`, bit `i % 64` of word `i / 64` marking it live.

After the root-prologue boundary, root planning writes `立即数(bitmap word slot, mask)` before each collection-capable safepoint, using the live value-slot root set just before that instruction, or zero if none is live. Multi-word bitmaps handle any slot count without new slots or a longer root prologue.

## Block allocation, mark-sweep collection, and thresholds

Allocations up to 4 KiB are carved from blocks at sixteen-byte alignment, with freed blocks reused through size-classed free lists; larger ones use separate platform regions returned on release, and reallocation reuses a block when capacity allows.

Managed objects use non-moving mark-sweep collection at the allocation threshold or when a platform allocation fails. It scans the global root table, then each frame's bitmap and only set value slots, marks reachable objects and their children, and sweeps unmarked objects. Unset bits retain nothing, zero words and high bits beyond the slot count are skipped, and cycles are collected. The threshold becomes the larger of 4 MiB and twice the surviving volume, and allocation retries.

## Maps, text, and numeric algorithms

A map keeps key-value pairs in insertion order plus an open-addressing hash index over keys, rebuilding near two-thirds load. Lookup follows runtime equality; later writes overwrite repeated keys, and missing keys report `R3001`. `映射键` and `映射值` return tables in insertion order.

Text is UTF-8; length, indexing, and slicing count one-to-four-byte Unicode characters and handle invalid bytes. `文本地址` returns a zero-terminated pointer valid while the text lives. Copies go through overlap-safe `平台·复制内存`.

Numbers use IEEE 754 double precision; integers, long integers, addresses, and bytes keep their widths. Conversions use exact big-integer decimal algorithms: integral values with absolute value below `1e15` are written `.0f` without a decimal point, other finite values use 15 significant digits with round-to-nearest-even, and parsing accepts `strtod`-compatible syntax including subnormals and extremes. Math routines cover NaN, ±Inf, ±0, subnormals, and high-precision reduction of large angles.

## Input, arguments, and random numbers

`输入` reads one line from standard input, stripping the trailing break and a preceding carriage return (CRLF-safe). Empty lines and end of input return empty text; a final line without a break returns normally, and a persistent buffer prevents loss across reads.

`命令行参数` returns a table of text indexed from one without the program name; `命令行参数个数` gives the count. Windows parses quotes, backslashes, empty arguments, and Unicode with Microsoft runtime rules into UTF-8; Linux and macOS copy process arguments. `雅言 运行 -- 参数` passes everything after the double dash.

`随机数` uses Xoshiro256**, seeded from time, platform random data, a stack address, and argument count, taking the high 53 bits for a uniform number in [0, 1).

## Runtime errors, stack depth, and page probing

Runtime errors use `R` codes:

| Code | Meaning |
| --- | --- |
| `R1001` | Value and type |
| `R2001` | Arithmetic |
| `R3001` | Index and key |
| `R4001` | Assertion failure |
| `R5001` | Built-in call |
| `R9001` | Resource or text conversion, including stack overflow and cyclic text conversion |

Messages have the form `运行错误[R2001]（文件：第 行第 列）：说明。` and list the user call stack innermost first. Ordinary runtime errors exit with code 2; out-of-memory and stack overflow exit with 3. On entry the runtime converts platform stack capacity into a call-depth limit: 1 MiB on Windows, 8 MiB on Linux and macOS, 64 KiB on bare metal; exceeding it reports `R9001`. The x86_64 and AArch64 backends probe frames larger than one page at 4 KiB granularity so a frame never skips the guard page.

## Platform memory copy and bare metal

`平台·复制内存(destination, source, length)` is the unified interface; `基础·复制字节` delegates to it. Windows calls `kernel32.dll!RtlMoveMemory`. Linux, macOS, and bare metal copy non-overlapping ranges in eight-byte chunks plus a tail loop, and overlapping ranges byte by byte backwards from the end. Bare metal writes standard output, standard error, and diagnostics to COM1 and reports exit status through QEMU's `isa-debug-exit` port `0x501`.

## Further reading

- [Runtime semantics](/docs/spec-11/) (Chinese spec)
- [Diagnostics codes](/docs/spec-12/) (Chinese spec)
- [Compiler Architecture](/en/docs/architecture/)
