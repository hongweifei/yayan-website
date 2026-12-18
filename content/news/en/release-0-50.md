---
title: "Yayan 0.51 development build released: the 用 preposition, result capture, and memory built-ins"
summary: "Yayan 0.51 development build adds 用 as an alternative preposition in instrumental sentences, lets verb-object sentences capture their result with 记作, and introduces three built-ins for text addresses and memory values. Syntax stays backwards compatible."
date: 2026-12-16
category: release
tags: ["Release", "0.50"]
author: "Yayan Team"
cover: release
featured: false
---

Yayan 0.51 development build shipped on December 16 (commit `d631ff9`). The release focuses on three everyday places: a more natural preposition in instrumental sentences, a way to keep the result of verb-object sentences, and three low-level built-ins for text and memory.

## 用 is equivalent to 以

Instrumental sentences previously used `以` to introduce the patient. From 0.50, `用` works the same way:

```雅言
输出用五求平方。
输出用五平方。
输出用三、四相加。
```

The predicate may keep `求` or omit it; a predicate is still required after `用`. Names containing 用, such as `用途`, are unaffected.

## Capture results with 记作

Verb-object sentences put the predicate before the patient. 0.50 accepts `，记作 名称（类型）` after the patient to capture the result:

```雅言
作狗“大黄”、“柴犬”，记作狗名（文本）。
输出狗名。
```

Without `记作`, the result is discarded exactly as before. Evaluation sentences, instrumental sentences and postfix calls remain available.

## Text addresses and memory values

Three built-ins join the language: `文本地址` returns the starting address of a text value's zero-terminated UTF-8 data; `读内存数值` and `写内存数值` read and write an eight-byte double-precision bit pattern. They use the target byte order and perform no alignment or bounds checks; they target bare-metal code, memory-mapped devices and peripheral registers.

## Upgrading

The new sentence forms are backwards compatible. Sections 3.7, 6.2, 13 and the release notes in section 16 of the spec were updated in sync; AST shape and snapshots are unchanged. Run `雅言 版本`, then rebuild.

Read the [syntax reference](/docs/spec-13/) and [release notes](/docs/spec-16/). For the native backend under development, see [0.51 progress](/en/news/roadmap-0-51/).
