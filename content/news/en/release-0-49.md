---
title: "Yayan 0.49: enum payloads accept both `、` and `，`"
summary: "Yayan 0.49 lets enum payloads separate fields with `、` or `，`, and documents error handling in the spec."
date: 2026-12-10
category: release
tags: ["Release", "0.49"]
author: "Yayan Team"
cover: release
---

Payload-carrying enums are how Yayan programs say “here is a result, and here is why it failed”. Starting with 0.49, an enum literal may introduce payload fields after the case name with either the enumeration comma (`、`) or the ordinary comma (`，`).

## Either separator works

The type definition is unchanged: `结果分为成功、失败；成功带有值（数值）。` The change is on the literal side. Both `结果：成功、值为三` and `结果：成功，值为三` are now valid, and multiple fields may mix the two separators, as in `成功、值为三，说明为“好”`. When the target type is already known from a declaration or assignment, the type name can be omitted and the literal written `成功、值为三`.

A comma already separates statements inside a statement group, so it is read as a payload separator only when it is immediately followed by `名称 为` and the case still has unfilled fields. Once the payload is complete, any following comma belongs to the enclosing statement group again: in `甲（结果）为结果：成功，值为三，输出甲的值。`, the second comma separates two statements as usual. The enumeration comma carries no such ambiguity: when a case declares payload fields, a `、` after the case name always introduces a payload. Supplying too many or too few fields is still reported by the type checker.

```雅言
结果分为成功、失败；成功带有值（数值）；失败带有原因（文本）。

甲（结果）为结果：成功、值为三。
乙（结果）为结果：失败，原因为“除数为零”。
丙（结果）为成功，值为七。
输出甲的值、乙的原因、丙的值。
```

## Error handling in the specification

0.49 also adds an “Error handling” section to the runtime semantics, spelling out a pattern the language already supported. Yayan has no exceptions. Failures a program can anticipate are returned as payload-carrying enums; callers inspect the case with `枚举名` and read the matching payload, and a table can collect messages when several failures are reported together. Runtime-library errors indicate bugs in the program: they still print the error and call stack and terminate.

## Upgrading

This release only relaxes the separator rule for literals. Existing enum code written with `、` is unaffected and needs no changes. See the [language specification, §8.11 (Chinese)](/docs/spec-08/) for enum definitions, payload access and equality, [§11.7](/docs/spec-11/) for error handling and [§16](/docs/spec-16/) for the release notes; the [diagnostics guide](/en/docs/diagnostics/) covers error codes.
