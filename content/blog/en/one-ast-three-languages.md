---
title: "One AST, Three Languages: How Chinese, English and Japanese Share Semantics"
summary: "Chinese, English and Japanese frontends share one canonical token stream, AST, type checker and native backend. Language configs supply words while dialect modules supply sentence patterns."
date: 2026-12-11
category: design
tags: ["Design", "Multilingual"]
author: "Yayan Team"
cover: multilang
featured: false
---

The same calculation written in Chinese, English, and Japanese should produce the same tree and compile to the same native code. Yayan does not stack three separate compilers; all three frontends converge on one canonical token stream, one AST, one symbol table, one type checker, and one native backend.

## Three Frontends, One Example

The Chinese version:

```雅言
平方函数接受甲（数值），返回甲乘甲。
总和为零。
对于从一到三的每一个序：
    总和加上序。
输出总和。
输出求三的平方。
```

The English version, with `#language 英文` overriding the default language:

```雅言
#language 英文
function square(a):
    return a * a.
let total = 0.
for i from 1 to 3:
    set total = total + i.
print total.
print square(3).
```

The Japanese version:

```雅言
#语言 日文
関数平方（甲）を定義する：
    甲 * 甲を返す。
合計は零である。
甲を一から三まで繰り返す：
    合計を合計 + 甲に設定する。
合計を出力する。
平方（三）を出力する。
```

All three print `6`, then `9`.

## What a Language Config Owns

A language config is the vocabulary layer, stored under `源/核心/前端/语言`. It records keyword-to-canonical-key mappings, punctuation mappings, allowed name characters, discourse connectives, type aliases, localized standard library names, module aliases, string quote styles, module name brackets, grammar style, and two switches: whether parentheses enter the token stream and whether a name followed by parentheses is a call.

That is why the lexer can be shared. English maps `. , ; : ? ! ( ) { }` onto the same canonical marks that Chinese spells with full-width punctuation; module names use `<Name>` instead of `《名称》`; strings use ASCII quotes. Japanese keeps `。` and `、`, uses `：` to open groups, writes strings with `「」` or `『』`, and needs no spaces between words: keywords, particles, names, and numbers are matched from the registered vocabulary.

Name rules are configurable as well. English names start with a Latin letter or underscore, Chinese names are runs of Han characters, and Japanese names may mix kanji, hiragana, and katakana. English also permits Han-character names so a program can call the Chinese standard library directly. No name may equal a keyword in the active language.

## What a Dialect Module Owns

Word order and sentence shape cannot be reduced to a keyword table, so they live in dialect modules under `源/核心/前端/语法/方言`: `中文语句.d`, `英文语句.d`, and `日文语句.d`, with matching top-level modules `中文顶层.d`, `英文顶层.d`, and `日文顶层.d`; shared type-definition sentences sit in `顶层类型.d`. Dialects are mixed into the shared analyzer as templates, while the shared statement core keeps entry dispatch, statement groups, and common branches.

The split is visible in the surface forms:

| Language | Declaration | Loop | Function |
| --- | --- | --- | --- |
| Chinese | `甲为三。` | `对于从一到十的每一个序：` | `平方函数接受甲（数值），返回甲乘甲。` |
| English | `let a = 3.` | `for i from 1 to 10:` | `function square(a):` |
| Japanese | `甲は三である。` | `甲を一から十まで繰り返す：` | `関数平方（甲）を定義する：` |

Japanese marks grammatical roles with particles and puts the verb last: `甲を四に設定する` assigns, `甲を出力する` prints, `甲が零より大きい間` is a while loop, and `列の中の各甲について` is a traversal loop. English uses natural order, ASCII punctuation, and parenthesized calls. Both implement a finite set of localized sentence patterns; neither claims to accept arbitrary natural language.

## One Semantics After the Token Stream

After lexing, tokens are canonical keys and punctuation. Dialects only rearrange recognized patterns into the shared AST in `源/核心/语言/语法树.d`. Parsing registers variables, parameters, loop variables, and functions in one symbol table (`源/核心/前端/语义/符号表.d`), and AST nodes store symbol numbers. The type checker and AST JSON serializer are both visitors entering through the single `接受` dispatch in `源/核心/语言/节点访问者.d`. Lowering and the native backend consume the same tree regardless of the source language.

Diagnostics are the one place where the source language reappears. Positions are formatted in the source language, and messages are dispatched by `源/核心/公共/诊断目录.d`: English has English wording, Japanese registers common entries, and unregistered entries fall back to Chinese canonical terms. Runtime errors use Chinese canonical terms.

## Standard Library Names and Mixed Projects

Standard library and builtin names have local spellings. English writes `Math`, `Text`, `Table`, and functions such as `square`, `sum`, `length`, and `join_text`; Japanese writes `数学`, `テキスト`, `表`, `平方`, `合計`, `長さ`, and so on. Function resolution maps these spellings to the Chinese canonical function keys. A standard library call keeps its source-level name in the AST for diagnostics, while the lowerer emits calls by function key or canonical builtin name, so the backend only handles indexed targets in the intermediate representation.

Modules can also declare their own language. A file without a directive inherits the language of its importer, and standard library files declare Chinese on their first line, which is why an English or Japanese module can import them directly. The `check-project` command follows the actual import chain from the entry to decide each module's language, and only checks files outside that chain under the project default.

Adding another language with the same word order means adding a config and registering its canonical name, aliases, and factory in `语言/目录.d`. A different word order needs a dialect module. For the full mapping tables, see the [Chinese specification, section 3.4.1](/docs/spec-03/), the [multilingual guide](/en/docs/multilang/), and the [architecture overview](/en/docs/architecture/).
