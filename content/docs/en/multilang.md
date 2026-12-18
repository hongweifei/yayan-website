---
title: "Multi-Language Frontends"
description: "Learn how Yayan's Chinese, English, and Japanese frontends resolve source language, map syntax into one canonical token stream and AST, localize the standard library, and dispatch diagnostics."
group: "language"
order: 5
updated: 2026-12-16
---

# Multi-Language Frontends

Yayan 0.51 development build ships three source frontends: Chinese, English, and Japanese. They differ in keywords, punctuation, and word order, but all three produce the same canonical token stream and AST, share one symbol table, one type checker, and one native backend. A function written in one language follows the same typing and runtime semantics as the same function written in another.

## How the source language is chosen

The compiler resolves the language of a source file in this order:

1. `--语言 语言名` on single-file commands (`编译`, `检查`, `转译`, `语法树`).
2. `项目.语言` in the project manifest.
3. Chinese when neither is given.

A language directive on the first line of a source file overrides those defaults. Both `#语言 中文` and `#language 英文` are accepted, with the same language names as the command line, including `#语言 日文`. Before lexing, the directive line is replaced by an equal-length run of spaces, so line numbers of the following lines do not change.

Modules can declare their own language. A module without a directive inherits the language of the file that imports it, and standard library files declare Chinese on their first line, so English and Japanese modules can import the Chinese standard library directly and call its canonical function names.

## The three writing styles

### Chinese: punctuation grouping

Chinese source is written without spaces between words. Full-width punctuation carries the structure: `：` opens a statement group, `，` separates statements inside the group, `。` closes the group, and `、` separates parallel items such as arguments or table elements. Parentheses after a name are type annotations; parentheses elsewhere are notes.

```雅言
平方函数接受甲（数值），返回甲乘甲。

总和为零。
对于从一到十的每一个序：
    总和加上序的平方。
输出总和。
```

### English: ASCII punctuation and parentheses

English uses ASCII punctuation, Latin identifiers, and natural English word order. Parentheses are part of the grammar: they appear in function declarations, parameter lists, and calls.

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

### Japanese: particles and verb endings

Japanese marks grammatical roles with particles and ends clauses with verbs. Words do not require spaces; `、` continues within a sentence and `。` closes it.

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

Japanese tokenization depends on the keywords and particles registered in the language configuration. Source may omit spaces, but running text must be segmentable into registered keywords, names, and numbers; custom words must be added to the corresponding configuration. English and Japanese implement finite localized sentence patterns and do not claim to accept arbitrary natural-language sentences.

## One pipeline behind three syntaxes

Language configuration handles word forms; dialect modules handle word order. After lexing, every frontend shares the same canonical token stream, AST, symbol table, type checker, node visitors, and native backend.

```mermaid
flowchart LR
    源[源文件] --> 配置[语言配置]
    配置 --> 词法[词法分析]
    词法 --> 规范[规范词流]
    规范 --> 分派[语句与顶层分派]
    分派 --> 方言[方言模块]
    方言 --> 树[统一 AST]
    树 --> 符号[共享符号表]
    符号 --> 检查[类型检查]
    树 --> 访问[节点访问者]
    检查 --> 访问
    访问 --> 后端[原生后端]
```

### Language configuration versus dialect modules

| Part | Location | Responsibility |
| --- | --- | --- |
| Language configuration | `源/核心/前端/语言` | Keyword-to-canonical-key mapping, punctuation mapping, name character ranges, discourse connectives, type aliases, standard-name aliases, module aliases, string quotes, module book-title marks, grammar style, and switches for parentheses entering the lexer and parentheses as calls |
| Language registry | `源/核心/前端/语言/目录.d` | Standard name, aliases, and factory function for each language |
| Statement dialects | `源/核心/前端/语法/方言` (`中文语句.d`, `日文语句.d`, `英文语句.d`) | Statement-level word order and sentence patterns for each language |
| Top-level dialects | `中文顶层.d`, `英文顶层.d`, `日文顶层.d` | Function and import top-level syntax; shared type definition patterns live in `顶层类型.d` |
| Shared analysis | `源/核心/前端/分析.d`, `编译状态.d` | Reading source files, applying language directives, loading modules, and entering type checking |

The shared statement core keeps entry dispatch, statement groups, and common branches; the top-level core keeps module imports, namespaces, and entry dispatch. All three frontends build the single AST defined in `源/核心/语言/语法树.d`.

## Localized standard library and builtins

The standard library files are canonical Chinese modules, and English and Japanese provide local spellings for module names, function names, and builtin functions. During function resolution, the compiler maps these spellings to Chinese canonical function keys; builtin aliases are normalized to canonical names at the same time.

| Kind | Chinese (canonical) | English | Japanese |
| --- | --- | --- | --- |
| Standard module | `数学` | `Math` | `数学` |
| Standard module | `文本` | `Text` | `テキスト` |
| Standard module | `表` | `Table` | `表` |
| Standard function | `平方` | `square` | `平方` |
| Builtin function | `长度` | `length` | `長さ` |
| Standard function | `求和` | `sum` | `合計` |

Standard library calls keep their source-level spelling for diagnostics, while lowering emits intermediate representation calls by function key or builtin canonical name. The backend only handles index targets in the intermediate representation, so localization never reaches code generation.

## Diagnostics in each language

Diagnostic positions follow the source language: Chinese prints `第 行第 列`, English prints `line …, column …`, and Japanese prints `… 行 … 列`. Message wording is dispatched by `源/核心/公共/诊断目录.d`. The English frontend provides English wording, Japanese registers common syntax, name, module, and type error entries, and unregistered entries fall back to the Chinese canonical terms. Runtime errors produced by the Yayan runtime keep the Chinese canonical terms.

## Adding a language

1. For a language with the same word order, add a language configuration under `源/核心/前端/语言`, and register its standard name, aliases, and factory in `语言/目录.d`.
2. For a new word order, add a statement dialect module; if function or import syntax also differs, add a top-level dialect. Shared type definition patterns remain in `顶层类型.d`.
3. Register localized standard library names, builtin aliases, module aliases, type aliases, connectives, and punctuation in the configuration.
4. Add diagnostic wording in `源/核心/公共/诊断目录.d`; unregistered entries fall back to Chinese canonical terms.
5. Any new AST consumer implements `接受` dispatch through the node visitor in `源/核心/语言/节点访问者.d`.

For the normative details of tokenization, punctuation, and language configuration, see the [Chinese language spec](/en/docs/spec-03/) (lexical rules) and the [Chinese language spec](/en/docs/spec-06/) (functions and calls).
