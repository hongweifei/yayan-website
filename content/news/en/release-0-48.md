---
title: "Yayan 0.48: programs can read command-line arguments"
summary: "Yayan 0.48 adds built-ins for reading command-line arguments, including UTF-8 arguments on Windows."
date: 2026-12-10
category: release
tags: ["Release", "0.48"]
author: "Yayan Team"
cover: release
---

Yayan programs can now inspect their own command line. The compiler hands the process arguments to the runtime library, which exposes them through two built-ins. The program name is not counted, the table preserves command-line order, and indexing starts at one, matching every other table in the language.

## Two built-ins

`命令行参数` returns the whole argument table, with text elements; `命令行参数个数` returns just the count. Read the nth argument with `以参数、一求项`; an out-of-range index raises `R3001` like any other table access. The English and Japanese frontends expose local spellings: `command_line_arguments` and `command_line_argument_count`, and `コマンドライン引数` and `コマンドライン引数の数`.

```雅言
参数为命令行参数，
输出“共”、参数的长度、“个参数。”
如果参数的长度大于零：
    输出“第一个是”、以参数、一求项。
```

## Where the arguments come from

While developing, pass arguments after `--` with `雅言 运行 -- 甲 乙`; anything after `--` is handed to the program untouched. A compiled executable receives whatever the operating system supplies. The bare-metal target does not accept program arguments after `--`.

On Windows the system provides arguments in the local code page. The runtime parses quoting, backslashes, empty arguments and Unicode according to the Microsoft C runtime rules and converts each argument to UTF-8, so Chinese arguments survive intact. On Linux and macOS the process's own arguments are copied into runtime-owned buffers. Argument counts and individual lengths are allocated dynamically and have no fixed ceiling. The standard input path in the runtime likewise handles arbitrarily long lines and multi-line pipes, which is enough to write small filter-style tools that read from a pipe and switch behaviour on a flag.

## Upgrading

Existing programs need no changes; the built-ins are additions. See the [CLI reference](/en/docs/cli/) for command syntax, [language specification §10.1 (Chinese)](/docs/spec-10/) for the built-in table and [diagnostics](/en/docs/diagnostics/) for run-time errors such as `R3001`.
