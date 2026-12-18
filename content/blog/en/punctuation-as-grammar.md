---
title: "Punctuation Is Grammar: Why Yayan Programs Read Like Essays"
summary: "Yayan uses colons, commas, full stops and semicolons as its block structure. Here is how the punctuation system works and why programs read like short essays."
date: 2026-12-09
category: design
tags: ["Design", "Language"]
author: "Yayan Team"
cover: language
featured: false
---

Most languages use punctuation to decorate expressions. Yayan uses it to build structure. A Yayan source file is a short article: statements are sentences, related statements form a paragraph, and punctuation marks where each paragraph opens and closes. There are no braces, no mandatory semicolons at line ends, and no layout rules. The punctuation is the grammar.

## One Mark, One Job

| Mark | Role in a Chinese source file |
| --- | --- |
| `：` | Opens a statement group, a table literal, or a definition body |
| `，` | Separates short statements inside the same group |
| `。` | Closes the innermost open statement group |
| `；` | Separates long clauses that already contain commas, and can close a true branch before `否则` |
| `、` | Joins parallel items: parameters, arguments, table elements, record fields, output values |
| `“…”` | A string; when it stands alone as a sentence, it is a comment |

A colon after `如果甲大于零` opens the branch, while `颜色分为红、绿、蓝。` uses the enumeration comma to list cases and a full stop to finish the definition. A full stop closes exactly one group: the innermost one. When a nested group sits at the end of its parent, two full stops appear in a row, one for each level.

Semicolons deserve a note. They separate clauses that already contain commas, and when the next sentence starts with an expression rather than a keyword, a semicolon keeps the boundary readable. They also have a structural role: the true branch of a condition can end with `。` or `；` before `否则`, but never with `，`. So `如果甲大于零：输出“正”；否则输出“负”。` is valid, while the comma version is rejected. The reason is consistent: a comma keeps the group open, so it cannot end the branch.

## Reading a Program Aloud

Here is a complete Yayan program:

```雅言
“计算一到十的平方和。”
平方函数接受甲（数值），返回甲乘甲。

阶乘函数接受甲（数值）：
    如果甲不大于一：返回一。
    下一为甲减一，
    返回甲乘以下一的阶乘。

总和为零。
对于从一到十的每一个序：
    总和加上序的平方。
最后，输出总和。
```

The program prints `385`.

Notice what the indentation is doing: nothing. It is a reading aid, and the compiler ignores it. The loop body is the single statement `总和加上序的平方。`; its full stop closes the `对于` group. `最后，` is a discourse connective: it must be followed by a comma, marks the transition, and does not enter the expression or change execution order. `下一为甲减一，` ends with a comma because another statement follows in the same function body; the final `返回甲乘以下一的阶乘。` closes it.

A second sample shows the remaining marks at work:

```雅言
“标点各自收束自己的分句。”
甲（数值）为三。
如果甲大于零：输出“正”；否则输出“负”。
颜色分为红、绿、蓝。
乙（颜色）为枚举：绿。
输出乙、“、”、以乙求枚举序（从一算起）。
```

It prints `正`, then `绿、2`.

## Comments, Notes, and Parentheses

A quoted string that stands as a sentence is a comment. It creates no code and follows the same grouping rules as any other sentence: `“标点各自收束自己的分句。”` closes itself with the full stop inside the quotes. When a quoted string is part of a sentence, the final punctuation stays outside the quotes and a comma or semicolon after it keeps the group open.

Parentheses in Chinese source have two readings, both settled by position. Immediately after a name in a declaration, parameter list, or capture, `（数值）` or `（颜色）` is a type annotation. Anywhere else, `（从一算起）` is a note. Notes may nest, cannot cross a line, and are skipped by the scanner; they never evaluate and never change precedence. That last point matters because Yayan has no parenthesized expression grouping. To break a complex calculation into steps, write an intermediate variable with a name. Square brackets are reserved for grouping record and map literals, not general expressions.

English and Japanese sources map their own punctuation to the same canonical marks: ASCII `. , ; : ? !` for English and `。 、 ：` for Japanese. In those two languages parentheses are syntactic and belong to function declarations and calls, so they are not available for notes.

## Why the Shape Matters

Punctuation-based grouping makes scope visible. Entering a statement group creates a new variable scope; a name introduced with `为` lives only inside that group, while `变为` updates an existing outer name. The text you read is also the structure the parser sees, with no hidden indentation stack and no semicolon insertion rule to memorize.

The rules are small enough to keep in mind and strict enough to catch real mistakes: a missing comma after a connective, half-width punctuation in a Chinese file, or a comma before `否则` all produce diagnostics with a source position. The [Chinese specification, section 4](/docs/spec-04/) lists every sentence and grouping rule, section 3 covers [notes and comments](/docs/spec-03/), and the [examples](/en/docs/examples/) include ready-to-run article-style programs. For the wider pipeline, see [architecture](/en/docs/architecture/).
