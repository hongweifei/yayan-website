// 经雅言 0.50 真实编译运行核对的展示样本。

export interface DemoProgram {
  id: string;
  label: Record<'zh' | 'en' | 'ja', string>;
  file: string;
  code: string;
  output: string[];
  verified: boolean;
}

export const HERO_DEMOS: DemoProgram[] = [
  {
    id: 'square-sum',
    label: { zh: '平方和', en: 'Squares', ja: '平方和' },
    file: '文章体.雅',
    code: `“计算一到十的平方和。”
平方函数接受甲（数值），返回甲乘甲。

总和为零。
对于从一到十的每一个序：
    总和加上序的平方。
最后，输出总和。`,
    output: ['385'],
    verified: true,
  },
  {
    id: 'factorial',
    label: { zh: '递归', en: 'Recursion', ja: '再帰' },
    file: '阶乘.雅',
    code: `“递归计算十的阶乘。”
阶乘函数接受甲（数值）：
    如果甲不大于一：返回一。
    下一为甲减一，
    返回甲乘以下一的阶乘。

输出“十的阶乘是”、十的阶乘。`,
    output: ['十的阶乘是3628800'],
    verified: true,
  },
  {
    id: 'records',
    label: { zh: '记录与枚举', en: 'Records', ja: '記録と列挙' },
    file: '形状.雅',
    code: `形状种类分为圆、矩形。
形状由种类（形状种类）、宽度（数值）、高度（数值）组成。

圆函数接受半径（数值）：
    结果（形状）为记录：［种类为枚举：圆、宽度为半径、高度为零］，
    返回结果。

面积函数接受甲（形状）：
    如果甲的字段“种类”等于枚举：圆：
        返回三乘甲的字段“宽度”乘甲的字段“宽度”。
    返回甲的字段“宽度”乘甲的字段“高度”。

甲（形状）为二的圆。
输出“面积：”、甲的面积。`,
    output: ['面积：12'],
    verified: true,
  },
];

export const LANGUAGE_SAMPLES = [
  {
    id: 'zh',
    file: '中文.雅',
    code: `“计算一到十的平方和。”
平方函数接受甲（数值），返回甲乘甲。

总和为零。
对于从一到十的每一个序：
    总和加上序的平方。
输出总和。`,
    output: ['385'],
  },
  {
    id: 'en',
    file: 'english.雅',
    code: `#language 英文
"Multilingual example".
function square(a):
    return a * a.
let total = 0.
let numbers (table(number)) = table: 1, 2.
for i from 1 to 3:
    set total = total + i.
print total.
print square(3).`,
    output: ['6', '9'],
  },
  {
    id: 'ja',
    file: '日本語.雅',
    code: `#语言 日文
「多言語の例」。
関数平方（甲）を定義する：
    甲 * 甲を返す。
合計は零である。
列は表（数値）である。
甲を一から三まで繰り返す：
    合計を合計 + 甲に設定する。
合計を出力する。
平方（三）を出力する。`,
    output: ['6', '9'],
  },
] as const;

export const PUNCTUATION_NOTES = [
  { mark: '冒号', symbol: '：', desc: '引出语句组', zh: '冒号之前是引导句，之后是一个完整的语句组。' },
  { mark: '逗号', symbol: '，', desc: '分隔组内语句', zh: '同一语句组内并列的语句，用逗号连续写下。' },
  { mark: '句号', symbol: '。', desc: '关闭当前组', zh: '句号收束当前语句组，嵌套时只关闭最内层。' },
  { mark: '分号', symbol: '；', desc: '收束长分句', zh: '分句内部已有逗号时用分号分隔，也可以直接收束成立分支。' },
  { mark: '顿号', symbol: '、', desc: '并列项之间', zh: '参数、实参、表项、记录字段与映射键值对之间的停顿。' },
  { mark: '引语', symbol: '“”', desc: '注释与文本', zh: '独立成句的字符串是注释，句内出现则是程序的文本值。' },
];
