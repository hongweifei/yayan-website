// 实验场示例：全部程序均以雅言 0.50 真实编译器核对输出，并可在浏览器解释器中运行。

export const PLAYGROUND_EXAMPLES = [
  {
    id: 'hello',
    file: '你好.雅',
    category: { zh: '入门', en: 'Basics', ja: '入門' },
    title: { zh: '你好，世界', en: 'Hello, World', ja: 'こんにちは、世界' },
    desc: {
      zh: '最小程序：声明文本状态并用多个实参输出，感受完整句子。',
      en: 'The smallest program: declare a text state and print several arguments.',
      ja: '最小のプログラム：テキストの状態を宣言し、複数の実引数を出力します。',
    },
    code: `“第一句雅言。”
名字为“世界”。
输出“你好，”、名字、“！”。`,
    output: ['你好，世界！'],
  },
  {
    id: 'square-sum',
    file: '平方和.雅',
    category: { zh: '函数', en: 'Functions', ja: '関数' },
    title: { zh: '一到十的平方和', en: 'Sum of Squares', ja: '一から十の平方和' },
    desc: {
      zh: '单句函数、计数循环与累加，最后一句收束整段程序。',
      en: 'A one-line function, a counting loop and accumulation.',
      ja: '一行関数、回数ループ、累積。最後の一文でプログラムを締めくくります。',
    },
    code: `“计算一到十的平方和。”
平方函数接受甲（数值），返回甲乘甲。

总和为零。
对于从一到十的每一个序：
    总和加上序的平方。
最后，输出总和。`,
    output: ['385'],
  },
  {
    id: 'factorial',
    file: '阶乘.雅',
    category: { zh: '函数', en: 'Functions', ja: '関数' },
    title: { zh: '递归阶乘', en: 'Recursive Factorial', ja: '再帰的な階乗' },
    desc: {
      zh: '多语句函数与递归调用，函数之间可以相互调用。',
      en: 'A multi-statement function calling itself recursively.',
      ja: '複数文の関数と再帰呼び出し。',
    },
    code: `“递归计算十的阶乘。”
阶乘函数接受甲（数值）：
    如果甲不大于一：返回一。
    下一为甲减一，
    返回甲乘以下一的阶乘。

输出“十的阶乘是”、十的阶乘。`,
    output: ['十的阶乘是3628800'],
  },
  {
    id: 'fibonacci',
    file: '斐波那契.雅',
    category: { zh: '算法', en: 'Algorithms', ja: 'アルゴリズム' },
    title: { zh: '斐波那契数列', en: 'Fibonacci Numbers', ja: 'フィボナッチ数列' },
    desc: {
      zh: '递归定义与当型循环，输出前十二项并用全角空格对齐。',
      en: 'Recursive definition plus a while loop, printing the first twelve terms.',
      ja: '再帰定義と当型ループで最初の十二項を出力します。',
    },
    code: `“斐波那契数列。”
斐波那契函数接受序（数值）：
    如果序不大于二：
        返回一。
    前一为序减一，
    前二为序减二，
    返回前一的斐波那契加前二的斐波那契。

计数为零。
当计数小于十二时：
    计数变为计数加一，
    输出计数的斐波那契、“　”。`,
    output: ['1　', '1　', '2　', '3　', '5　', '8　', '13　', '21　', '34　', '55　', '89　', '144　'],
  },
  {
    id: 'branch',
    file: '成绩.雅',
    category: { zh: '入门', en: 'Basics', ja: '入門' },
    title: { zh: '条件分支', en: 'Conditionals', ja: '条件分岐' },
    desc: {
      zh: '如果、否则与嵌套判断，句号只关闭最内层的语句组。',
      en: 'If / else with nesting; each full stop closes only the innermost group.',
      ja: 'もし／否则と入れ子。句点は最も内側のグループだけを閉じます。',
    },
    code: `“根据分数给出评价。”
分数为八十五。
如果分数大于九十：
    输出“优秀”。
否则：
    输出“良好”。
如果分数小于六十：
    输出“需要努力”。
否则：
    输出“已经通过”。`,
    output: ['良好', '已经通过'],
  },
  {
    id: 'times-table',
    file: '九九表.雅',
    category: { zh: '循环', en: 'Loops', ja: 'ループ' },
    title: { zh: '九九乘法表（前五行）', en: 'Times Table', ja: '九九の表（前半）' },
    desc: {
      zh: '嵌套当型循环与分号：内层输出后继续下一列，句号收束内层。',
      en: 'Nested while loops with semicolons separating inner statements.',
      ja: '入れ子の当型ループとセミコロン。',
    },
    code: `“九九乘法表（前五行）。”
行号为一。
当行号不大于五时：
    列号为一，
    当列号不大于行号时：
        输出列号、“×”、行号、“=”、列号乘行号、“　”；
        列号变为列号加一。
    输出“”，
    行号变为行号加一。`,
    output: ['1×1=1　', '', '1×2=2　', '2×2=4　', '', '1×3=3　', '2×3=6　', '3×3=9　', '', '1×4=4　', '2×4=8　', '3×4=12　', '4×4=16　', '', '1×5=5　', '2×5=10　', '3×5=15　', '4×5=20　', '5×5=25　', ''],
  },
  {
    id: 'table-sum',
    file: '表和.雅',
    category: { zh: '表', en: 'Tables', ja: '表' },
    title: { zh: '遍历表求和', en: 'Sum a Table', ja: '表の要素を合計' },
    desc: {
      zh: '表字面量、末尾追加与遍历循环，元素直接参与算术。',
      en: 'Table literals, append at the end, and a for-each loop.',
      ja: '表リテラル、末尾への追加、各要素の走査。',
    },
    code: `“表与遍历。”
数列（表（数值））为表：三、九、二、七。
总和为零。
对于数列中的每一个元素：
    总和加上元素。
数列末尾追加五。
输出“前四项合计：”、总和。
输出“追加后长度：”、数列的长度。`,
    output: ['前四项合计：21', '追加后长度：5'],
  },
  {
    id: 'gcd',
    file: '最大公约数.雅',
    category: { zh: '算法', en: 'Algorithms', ja: 'アルゴリズム' },
    title: { zh: '辗转相除求最大公约数', en: 'Euclidean GCD', ja: '互除法で最大公約数' },
    desc: {
      zh: '当型循环中的状态更新与“除以……的余数”表达式。',
      en: 'State updates in a while loop using the remainder expression.',
      ja: '当型ループでの状態更新と「除以…的余数」式。',
    },
    code: `“辗转相除。”
甲（数值）为四十八。
乙（数值）为十八。
当乙不等于零时：
    余（数值）为甲除以乙的余数，
    甲变为乙，
    乙变为余。
输出“最大公约数：”、甲。`,
    output: ['最大公约数：6'],
  },
];
