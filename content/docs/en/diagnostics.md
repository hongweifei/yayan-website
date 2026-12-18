---
title: "Diagnostics, JSON and ASTs"
description: "Reference for Yayan's Y and R diagnostic codes, exit codes, runtime call stacks, single-line JSON check output, error recovery, and the canonical AST JSON."
group: "tooling"
order: 6
updated: 2026-12-16
---

# Diagnostics, JSON and ASTs

Yayan separates compile-time diagnostics from runtime errors by prefix: compile-time codes start with `Y`, runtime codes start with `R`. Every diagnostic carries a source file, line, column, and message where a source position exists. The `severity` field is currently always `error`; warning and note levels are reserved in the diagnostic structure but not produced.

## Compile-time diagnostic codes

| Code | Stage | Meaning |
| --- | --- | --- |
| `Y0001` | Internal | Unexpected compiler-internal error caught at the command-line entry |
| `Y1001` | Lexical | Lexical error, such as an unrecognized character, unterminated string, or invalid punctuation for the language |
| `Y2001` | Syntax | Syntax error; used by default for syntax failures and overridden when a more precise classification is needed |
| `Y3001` | Type | Type error |
| `Y3002` | Name | Name resolution and declaration conflict, including undefined names, duplicate declarations, and argument count mismatches |
| `Y4001` | Module/config | Module, project, or configuration error: unknown language, failed module import, project-level problems |
| `Y5001` | Input/output | Input/output error, including failing check output by default |

Codes are assigned where a diagnostic is raised: lexical, syntax, name, type, module, and input/output diagnostics all specify their code explicitly. Imported module errors are attributed to the module file, not the importing file. Configuration, project, and command-line errors that have no source position use an independent diagnostic object with line `0` and column `0`.

## Runtime error codes

| Code | Meaning | Exit code |
| --- | --- | --- |
| `R0001` | Uncategorized runtime error | `2` |
| `R1001` | Value and type errors, such as type mismatches and conversion failures | `2` |
| `R2001` | Arithmetic errors: division by zero, integer overflow, shift count out of range, square root of a negative number | `2` |
| `R3001` | Index and key errors: table index out of bounds, missing map key | `2` |
| `R4001` | Assertion failure | `2` |
| `R5001` | Builtin function call error: wrong argument count or unknown function name | `2` |
| `R9001` | Resource and text conversion errors: out of memory, call stack overflow, converting a cyclic table or map to text | `2` (`3` for resource exhaustion) |

Exit codes are `0` for success, `1` for compile, check, configuration, or command errors, `2` for ordinary runtime errors, and `3` for runtime resource exhaustion (out of memory and call stack overflow).

## Runtime error format and call stacks

Runtime errors are produced by the Yayan runtime. The message contains the runtime code, the current statement's source file, line, and column, and a call stack of user functions listed from inner to outer. Runtime messages use the Chinese canonical terms.

```text
运行错误[R2001]（源/主程序.雅：第 12 行第 1 列）：说明。
调用栈：
  在 内层函数 中
  在 外层函数 中
```

The column is the start column of the current statement, not the exact subexpression inside it. The call stack lists the innermost frame first. Tail calls reuse the same stack frame and do not add depth. When the call depth exceeds the platform-derived limit, the runtime reports `R9001` call stack overflow with the call stack and exits with code `3`; out-of-memory conditions also exit with `3`.

## Machine-readable checks: `--json`

`检查 源文件 --json` and `检查项目 --json` print a single line of JSON. Text output is unchanged when `--json` is absent.

| Field | Description |
| --- | --- |
| `ok` | `true` when no diagnostics were produced, `false` otherwise |
| `file` | The source file the diagnostics belong to; for `检查项目`, the checked file |
| `diagnostics[]` | Array of diagnostic objects |
| `diagnostics[].file` | The actual source file of that diagnostic; errors inside imported modules point to the module file |
| `diagnostics[].code` | Stable `Y` code such as `Y3001` |
| `diagnostics[].severity` | Currently always `"error"` |
| `diagnostics[].line` | One-based line, or `0` when no source position exists |
| `diagnostics[].column` | Column within the line, or `0` when no source position exists |
| `diagnostics[].message` | Diagnostic text in the source language |

```json
{"ok":false,"file":"源/主程序.雅","diagnostics":[{"file":"源/主程序.雅","code":"Y3002","severity":"error","line":2,"column":1,"message":"名称“甲”已经存在；改写状态请用“变为”。"}]}
```

For `检查项目`, the compiler collects every recoverable diagnostic in each file. Diagnostics within one file keep discovery order, files follow the project's source file order, and project diagnostics are de-duplicated by file, code, and message. `检查项目` first analyzes the entry and determines each module's language from the actual import chain; files already covered by that analysis are not analyzed again with the project default language, and only uncovered files are checked separately.

## Error recovery

The compiler is designed to report more than one error per run where it can do so safely.

- Syntax analysis recovers within top-level entries and statement-group branches to the next plausible boundary. Type checking recovers per definition, function, statement, and independent subexpression, so a text check can print all diagnostics at once.
- Recovery stops at a lexical error to avoid producing cascading results.
- An undefined name is recorded as a diagnostic while a placeholder node is kept, so several undefined names in one statement can still be reported. When the placeholder reaches type checking it is treated as `任意` and is not reported again.
- An undefined function keeps its call node marked as diagnosed. Argument-count errors are recorded without aborting the statement, and the call node's arguments are still type-checked before the call is treated as `任意`.
- If syntax, lexical, or module-structure diagnostics exist, type checking is skipped to avoid cascades from an incomplete tree. Name diagnostics do not block type checking, so name and type errors can be collected together.

## The canonical AST: `语法树`

`雅言 语法树 源文件` prints the normalized syntax tree as JSON without running type checking. It accepts `--语言` and rejects `--后端`. All three frontends produce the same AST shape. For `你好.雅`, whose source is `名字为“世界”。` followed by the output statement, the result is:

```json
{"类别":"程序","子":[{"类别":"声明","名称":"名字","初值":{"类别":"字面文","值":"世界"}},{"类别":"输出","参数":[{"类别":"字面文","值":"你好，"},{"类别":"名称","名称":"名字"},{"类别":"字面文","值":"！"}]}]}
```

The shape is the same for Chinese, English, and Japanese sources after dialect analysis, and it is this shape that is frozen and compared literally against AST snapshots under `测试/一致性/快照`.

## CI and editor integration

Run a JSON check and turn each diagnostic into a file, line, column, code, and message record:

```sh
if 雅言 检查 源/主程序.雅 --json > check.json; then
  echo "check passed"
else
  jq -r '.diagnostics[] | "\(.file):\(.line):\(.column): \(.code) \(.message)"' check.json
  exit 1
fi
```

In an editor, use `file` to open the document, `line` and `column` to position the caret, `code` to group problems or offer quick fixes, and `message` for display. Diagnostics with line `0` and column `0` have no source position and belong in a project or configuration panel. The command's exit code is non-zero when `ok` is `false`, so it can gate a pipeline directly. `检查` and `检查项目` never write executables.

For the normative diagnostic rules, see the [Chinese language spec](/en/docs/spec-12/). For a workflow built around JSON checks, see the [AI-Native Guide](/en/docs/ai/).
