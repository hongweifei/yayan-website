---
title: "Example Gallery"
description: "Ten representative programs from the 示例 directory, each with an explanation, its core Yayan source, and output verified by compiling and running the program with the current compiler build."
group: reference
order: 11
updated: 2026-12-18
---

# Example Gallery

This page describes Yayan 0.51, the current development version; 0.50 is the latest stable release. The repository's `示例/` directory contains 31 `.雅` source files covering basic sentence patterns, types, containers, multilingual frontends, and bare metal. The ten representative programs below are taken from that directory. The code is quoted from the source files (longer examples are excerpts), and every output shown was verified by compiling the program with `构建/雅言.exe` and running the resulting executable. You can also edit and run these programs in the [Playground](/en/playground/) or read them line by line with the [Learn](/en/learn/) guide.

## 你好: the smallest program

`示例/你好.雅` demonstrates a string used as a comment, a text declaration, and an output call with an annotation that takes no part in evaluation. It prints:

```雅言
“第一个雅言程序。”
名字为“世界”。
输出“你好，”、名字、“！”（第一条消息）。
```

```text
你好，世界！
```

## 文章体: grouping with punctuation

`示例/文章体.雅` shows statement groups built from colons, commas, and periods, an `否则` branch, and the discourse connective `最后，`; indentation is only for reading. It adds the squares of even numbers from one to ten to the odd numbers themselves:

```雅言
平方函数接受甲（数值），返回甲乘甲。

总和为零。
甲为一。

当甲不大于十时：
    如果甲除以二的余数等于零：
        总和加上甲的平方。
    否则：
        总和加上甲。
    甲变为甲加一。

最后，输出总和。
```

```text
245
```

## 阶乘: using the standard library

`示例/阶乘.雅` loads the math module with `引入《数学》。` and calls `十的阶乘`:

```雅言
“引入数学库，计算十的阶乘。”
引入《数学》。
输出“十的阶乘是”、十的阶乘。
```

```text
十的阶乘是3628800
```

## 斐波那契: recursion and loops

`示例/斐波那契.雅` computes Fibonacci numbers with a recursive function and prints the first twenty with a `当` loop. Each term is followed by a full-width space. The first ten lines are:

```雅言
斐波那契函数接受序（数值）：
    如果序不大于二：
        返回一。
    前一为序减一，
    前二为序减二，
    返回前一的斐波那契加前二的斐波那契。

计数为零。
当计数小于二十时：
    计数变为计数加一，
    输出计数的斐波那契、“　”。
输出“”。
```

```text
1　
1　
2　
3　
5　
8　
13　
21　
34　
55　
…
```

The twentieth term is `6765`, and the final `输出“”` prints an empty line.

## 九九表: nested loops

`示例/九九表.雅` prints the lower-triangular multiplication table with two nested `当` loops and a semicolon between statements of the inner group:

```雅言
“九九乘法表。”
行号为一。
当行号不大于九时：
    列号为一，
    当列号不大于行号时：
        输出列号、“×”、行号、“=”、列号乘行号、“　”；
        列号变为列号加一。
    输出“”，
    行号变为行号加一。
```

The first four rows of the output are:

```text
1×1=1　

1×2=2　
2×2=4　

1×3=3　
2×3=6　
3×3=9　

1×4=4　
2×4=8　
3×4=12　
4×4=16　
```

## 标准库: math, text, and tables

`示例/标准库.雅` imports the math, text, and table modules at once and exercises greatest common divisor, primality, padding, joining, reversing, and statistics. An excerpt:

```雅言
引入《数学》。
引入《文本》。
引入《表》。

输出“最大公约数：”、求十二和十八的最大公约数。
输出“最小公倍数：”、求四和六的最小公倍数。
素（真伪）为十七的是素数。
输出“十七是素数：”、素。
输出求“甲”和三的重复文本。
文本列为表：“甲”、“乙”、“丙”。
输出求文本列和“、”的连接文本。
数列为表：三、九、二、七。
输出“和：”、数列的求和。
```

The full file also demonstrates `是偶数`, `斐波那契`, `补齐`, `左补齐`, `反转`, `求最大值`, `求最小值`, `求平均值`, and `包含`. Its complete output is:

```text
最大公约数：6
最小公倍数：12
十七是素数：真
二十是偶数：真
斐波那契第十项：55
甲甲甲
中    ！
    中！
甲、乙、丙
表：丙、乙、甲
和：21
最大值：9
最小值：2
平均值：5.25
包含九：真
```

## 面向对象: records, enums, and functions

`示例/面向对象.雅` models objects as records, constructors and methods as functions, and shape kinds as an enum. Scaling returns a new record and leaves the original unchanged. An excerpt:

```雅言
形状种类分为圆、矩形。
形状由种类（形状种类）、宽度（数值）、高度（数值）组成。

圆函数接受半径（数值）：
    结果（形状）为记录：［种类为枚举：圆、宽度为半径、高度为零］，
    返回结果。

放大函数接受甲（形状）、倍数（数值）：
    结果（形状）为记录：［种类为甲的字段“种类”、宽度为甲的字段“宽度”乘倍数、高度为甲的字段“高度”乘倍数］，
    返回结果。

甲（形状）为二的圆。
乙（形状）为求三和四的矩形。
丙为柱：底面为乙、高为五。
丁（形状）为以甲、三放大。
显示甲。
显示乙。
显示丁。
输出“柱体积：”、丙的体积。
```

The full source also defines `面积`, `介绍`, `显示`, and `体积`, and sums the areas of a table of shapes into `合计`:

```text
圆，面积为12
矩形，面积为12
圆，面积为108
柱体积：60
合计：132
```

## 英文: the English frontend

`示例/英文.雅` switches the frontend with `#语言 英文`. All three frontends share one AST, one type checker, and one native backend:

```雅言
#language 英文
"Multilingual example".
function square(a):
    return a * a.
let total = 0.
let numbers (table(number)) = table: 1, 2.
for i from 1 to 3:
    set total = total + i.
print total.
print square(3).
```

```text
6
9
```

## 日文: the Japanese frontend

`示例/日文.雅` uses `#语言 日文` and the Japanese sentence patterns to compute the same result:

```雅言
#语言 日文
「多言語の例」。
関数平方（甲）を定義する：
    甲 * 甲を返す。
合計は零である。
列は表（数値）である。
甲を一から三まで繰り返す：
    合計を合計 + 甲に設定する。
合計を出力する。
平方（三）を出力する。
```

```text
6
9
```

## 尾调用: self tail-call reuse

`示例/尾调用.雅` sums from 100,000 down to zero with a self-recursive function in tail position. The call reuses the current stack frame, so 100,000 iterations do not overflow the stack:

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

```text
十万的和是5000050000
```

## More examples

`示例/裸机.雅` demonstrates loops, text accumulation, and table length for the bare-metal target. It must be compiled with `--目标 裸机` and booted through QEMU, so no host output is listed here. Other examples include `素数表`, `命令行参数`, `记录`, `映射`, `枚举`, and `自然句式`; see the repository's `示例/` directory ([GitHub](https://github.com/hongweifei/yayan/tree/main/示例)) or the [Command-Line Reference](/en/docs/cli/).
