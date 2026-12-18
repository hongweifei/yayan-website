---
title: "Yayan 0.47: stack protection makes overflow a reportable error"
summary: "Yayan 0.47 adds stack protection: overflow now reports `R9001` with exit code 3 instead of crashing."
date: 2026-12-10
category: release
tags: ["Release", "0.47"]
author: "Yayan Team"
cover: release
---

When recursion goes the wrong way, the usual outcome used to be a crash after the stack had already been corrupted — no error code, no clue where execution stopped. 0.47 moves that boundary into the runtime library. When the stack runs short, the program gets an ordinary run-time error, prints its call stack and exits with code 3.

## Checking headroom on entry

On function entry the runtime checks how much stack remains, and reports `R9001` (“call stack overflow”) when the headroom is insufficient. The call-depth limit is derived from the platform's stack capacity: 1 MiB on Windows, 8 MiB on Linux and macOS, and 64 KiB on bare metal. Tail calls reuse the same frame and do not count toward call depth, so self-recursion in tail position never triggers the guard; mutual recursion between functions still uses ordinary calls, one frame per layer, until the limit stops it.

The message keeps the standard run-time error format: error code, source file, line and column, and the user call stack from innermost to outermost. The exit code is 3, the same class as out-of-memory and distinct from the code 2 used by ordinary run-time errors.

```雅言
下沉甲函数接受甲（数值）：
    返回求甲加一的下沉乙。

下沉乙函数接受甲（数值）：
    返回求甲加一的下沉甲。

输出求零的下沉甲。
```

This program bounces between the two functions until the runtime reports `R9001` and prints the call stack; the process no longer crashes by writing past its stack.

## Probing large frames page by page

Comparing pointers alone leaves one gap: if a frame is larger than a page and the stack pointer is lowered by the whole frame in one step, it can jump straight over the operating system's guard page into other writable memory, defeating the protection. The x86_64 and AArch64 backends therefore probe frames larger than one page in 4 KiB steps, touching each page in turn as the frame is allocated, so growth always stays within reach of the guard page.

## Upgrading

Code that relied on a silent crash on stack exhaustion was already broken; after upgrading it gets a readable `R9001` diagnostic instead. Healthy programs need no changes. See [diagnostics](/en/docs/diagnostics/) and [language specification §11.6 (Chinese)](/docs/spec-11/) for run-time error codes and exit codes, [§12](/docs/spec-12/) and [§6.3](/docs/spec-06/) for stack protection and recursion limits, and [§16](/docs/spec-16/) for the release notes.
