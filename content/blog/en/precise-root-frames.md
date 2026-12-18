---
title: "Precise Root Frames and Mark-Sweep: How Yayan Reclaims Memory"
summary: "Yayan's collector finds live values through bitmap root frames and marks reachable objects from precise roots. A threshold-driven mark-sweep then reclaims the rest, including cycles."
date: 2026-12-12
category: engineering
tags: ["Engineering", "Memory"]
author: "Yayan Team"
cover: memory
featured: false
---

Yayan does not scan stacks conservatively. Every user-level value sits in a boxed slot with a known index, every active function records a bitmap of which slots are live, and the compiler writes that bitmap at each point where a collection can happen. The collector walks precise roots, marks reachable objects, and sweeps the rest.

## Sixteen-Byte Value Slots and Bitmap Frames

A function generated from user source is a value function. Its arguments and locals live in two-segment slots: value slots first, each 16 bytes and 16-byte aligned, then 8-byte word slots; the total frame is aligned to 16 bytes. Slot `i` starts at the root frame base plus `i * 16`. Runtime and platform adapter modules are compiled in raw function mode instead, working directly on machine words.

Each value function has a liveness bitmap of `(valueSlotCount + 63) / 64` consecutive word slots, each 8 bytes, where bit `i % 64` of word `i / 64` describes value slot `i`. On entry, the prologue clears the bitmap words and calls the runtime hook `根帧进入` (enter root frame) with three arguments: slot base, value slot count, and bitmap address.

The runtime keeps root frames in a growable array in its state block; offsets 192, 200, and 208 hold the array address, frame count, and capacity. Each frame record is 24 bytes, exactly `{slot base, value slot count, bitmap address}`. Growing the array uses raw allocation, copy, and release, so it cannot trigger a collection while frames are being walked. Failure reports resource exhaustion and exits with code 3.

Globals have a separate root table. The entry value function registers every value-typed global variable with the `注册全局` hook, so global roots never depend on stack layout.

## Liveness Masks at Safe Points

A bitmap is only useful if its bits are accurate. The compiler's root plan pass selects safe points where an instruction may trigger collection, skipping the frame hooks and global registration. Before each safe point it writes an immediate mask to every bitmap word, holding the value slots that root liveness says may still be needed.

That analysis is slot-precise. It tracks reads and writes made through addresses; a slot whose address is taken becomes a root only when the address resolves to that slot and is actually read or used as an address. An unresolved address read conservatively keeps all value slots live, while an unresolved address write defines nothing. A word with no live roots gets zero. The pass handles multi-word bitmaps for functions with more than 64 value slots, adds no slots, leaves the prologue length unchanged, and changes nothing when re-run with the same masks.

The boundary is explicit: `中间函数.根序言长度` records the length of the garbage-collection prologue, so the optimizer and backends never confuse prologue instructions with ordinary code. Bitmap clearing and frame entry are protected, and tail-call information is synchronized whenever instructions move.

## Tail Calls Reuse the Frame

Every ordinary return calls the runtime hook `根帧离开` (leave root frame), which pops the newest frame in last-in, first-out order. A self call in tail position instead jumps to the function body and reuses the existing root frame: no second frame entry, no leave. Deep self recursion runs in constant stack space. This program from the examples sums 100000 down to zero:

```雅言
“尾调用：尾位置的自递归复用同一个栈帧，十万次也不溢出。”
倒数函数接受甲（数值）、累计（数值）：
    如果甲不大于零：
        返回累计。
    下一为甲减一，
    再下一为累计加甲，
    返回求下一和再下一的倒数。
输出“十万的和是”、求十万和零的倒数。
```

It prints `十万的和是5000050000`, using one frame. The same prologue boundary tells each architecture backend where the reused body begins.

## Mark, Sweep, and Cycles

Collection starts when allocated memory reaches a threshold or when the platform allocator fails. Afterwards the threshold is adjusted from the size of the surviving heap. Marking scans the global root table, then each active root frame's set bits, skipping zero words and ignoring bits beyond the slot count. Anything reachable through tables, maps, records, or enum payloads is marked; sweeping returns unmarked objects to the block allocator.

Because reachability, not reference count, decides liveness, reference cycles are collected. A table that contains itself stays alive only while a root points to it. Marking and sweeping use explicit object and mark stacks with iterative loops, so deep chains and wide tables do not consume the call stack. Objects do not move, so held values remain valid across a collection. Text reference and sharing checks use the same precise roots.

Small allocations up to 4 KiB come from 16-byte-aligned blocks and are reused by size class; larger blocks go to the platform.

## A Runtime Written in Yayan

The runtime lives in `运行库/雅言` and the platform adapters in `运行库/平台`, written in Yayan itself. User code reaches them through nine hooks: initialize, set arguments, shut down, enter function, leave function, set location, enter root frame, leave root frame, and register global. Only value functions carry bitmaps; raw runtime functions do not.

Platform stack capacity comes from the adapter: 1 MiB on Windows, 8 MiB on Linux and macOS, and 64 KiB on bare metal. The runtime converts that capacity into a call-depth limit and reports stack overflow as `R9001` with exit code 3. Stack frames larger than one 4 KiB page are probed page by page on x86_64 and AArch64 so a frame cannot jump over the guard page.

For the normative rules, read the [Chinese specification, section 11](/docs/spec-11/); for module design, see [runtime internals](/en/docs/runtime/) and [architecture](/en/docs/architecture/), or try the [examples](/en/docs/examples/).
