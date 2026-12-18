// 雅言中文词法分析器。
// 复刻真实编译器的动态最长匹配策略：已登记的名称优先于关键字，
// 未登记的名称在遇到关键字或标点时切开；解析器可在需要时按原文读取名称。

import { lexError } from './diagnostics.mjs';

// 关键字写法到规范键的映射，与编译器 源/核心/前端/词法/关键字.d 一致。
export const KEYWORDS = {
  为: '为', 等于: '等于', 记作: '记作',
  输出: '输出',
  如果: '如果', 则: '则', 否则: '否则',
  对于: '对于', 每一个: '每一个', 每个: '每一个', 变为: '变为', 增加: '增加', 追加: '追加',
  末尾: '末尾', 是: '是', 不是: '不是', 属于: '属于',
  函数: '函数', 由外部提供: '由外部提供', 没有字段: '没有字段', 如下: '如下', 将: '将',
  映射到: '映射到', 基于: '基于', 编译时校验: '编译时校验', 运行时校验: '运行时校验',
  由: '由', 有: '有', 组成: '组成', 分为: '分为', 带有: '带有', 接受: '接受', 字段: '字段',
  当: '当', 时: '时', 的时候: '时', 重复: '重复', 执行: '重复', 循环: '重复',
  中的: '中的', 从: '从', 到: '到', 每次: '每次', 每轮: '每次',
  外部名: '外部名', 返回: '返回',
  以: '以', 求: '求', 用: '以', 和: '和', 的: '的',
  真: '真', 假: '假', 空: '空', 表: '表', 记录: '记录', 映射: '映射', 枚举: '枚举',
  引: '引', 引入: '引', 跳出: '跳出', 继续: '继续',
  加: '加', 加上: '加', 减: '减', 减去: '减', 乘: '乘', 乘以: '乘', 除以: '除以', 除: '除',
  余数: '余数', 次方: '次方',
  大于: '大于', 小于: '小于', 大于等于: '大于等于', 小于等于: '小于等于',
  不小于: '大于等于', 不低于: '大于等于', 不大于: '小于等于', 不高于: '小于等于',
  等于: '等于', 不等于: '不等于', 比: '比',
  且: '且', 或: '或', 或者: '或', 要么: '要么', 不但: '不但', 不: '不', 负: '负',
  相反数: '相反数', 不成立: '不成立',
  按位与: '按位与', 位与: '按位与', 按位或: '按位或', 位或: '按位或',
  按位异或: '按位异或', 位异或: '按位异或', 左移: '左移', 右移: '右移',
  取反: '取反', 按位取反: '取反',
};

// 中文篇章连接词：仅在语句开头且后接逗号时生效。
export const CONNECTIVES = [
  '接着', '随后', '然后', '接下来', '此后', '从此', '紧接着', '后来', '最后', '最终',
  '于是', '因此', '所以', '故而', '从而', '由此可见',
  '然而', '不过', '但是', '可是', '只是', '相反', '反之',
  '而且', '并且', '况且', '甚至', '更进一步', '不仅如此',
  '首先', '其次', '再次', '一方面', '另一方面',
  '另外', '此外', '同时', '与此同时',
  '例如', '比如', '譬如',
  '也就是说', '换言之', '换句话说',
  '总之', '综上', '总的来说',
];

// 运行库直接提供的内置函数（与编译器 源/核心/语言/内置.d 一致）。
export const CORE_BUILTINS = [
  '长度', '文本', '数值', '整数', '长整数', '地址', '字节', '类型', '项', '置项',
  '取字段', '置字段',
  '取映射', '置映射', '映射含键', '映射长度', '映射键', '映射值',
  '枚举名', '枚举序',
  '开方', '绝对值', '向下取整', '向上取整', '四舍五入',
  '正弦', '余弦', '正切', '最大值', '最小值', '输入', '随机数', '断言',
  '读内存字节', '写内存字节', '读内存半字', '写内存半字',
  '读内存双字', '写内存双字', '读内存长字', '写内存长字',
  '读端口字节', '写端口字节', '读端口双字', '写端口双字', '内存屏障',
  '命令行参数', '命令行参数个数', '文本地址', '读内存数值', '写内存数值',
];

// 内置常量。
export const BUILTIN_CONSTANTS = {
  圆周率: 3.14159265358979323846,
  自然常数: 2.71828182845904523536,
};

// 标准名别名：中文写法到规范名。
export const STANDARD_ALIASES = {
  整数形式: '整数', 数值形式: '数值', 长整数形式: '长整数', 地址形式: '地址',
  字节形式: '字节', 文本形式: '文本', 素数: '是素数', 偶数: '是偶数',
};

// 标准库函数（数学、文本、表）。实验场直接内置，无需引入语句即可调用。
export const STDLIB_ARITY = {
  平方: 1, 立方: 1, 阶乘: 1, 最大公约数: 2, 最小公倍数: 2, 是偶数: 1, 是素数: 1, 斐波那契: 1,
  重复文本: 2, 补齐: 2, 左补齐: 2, 连接文本: 2,
  求和: 1, 求最大值: 1, 求最小值: 1, 求平均值: 1, 包含: 2, 反转: 1,
};

export const PUNCTUATION = new Set('，。；：、（）“”‘’《》？！·［］'.split(''));

const DIGIT_HAN = {
  零: 0, 〇: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9,
};
const UNIT_HAN = { 十: 10, 百: 100, 千: 1000, 万: 10000, 亿: 100000000 };
const DIGIT_HAN_CHARS = new Set(Object.keys(DIGIT_HAN).concat(Object.keys(UNIT_HAN)));

// 数字用字包含零到九、两、〇以及单位用字十百千万亿。
export function isDigitHan(c) {
  return c !== undefined && DIGIT_HAN_CHARS.has(c);
}

// 汉字范围：扩展 A、基本区、兼容区与 U+3005。
export function isHan(c) {
  if (!c) return false;
  const code = c.codePointAt(0);
  return (code >= 0x3400 && code <= 0x4dbf) || (code >= 0x4e00 && code <= 0x9fff) ||
    (code >= 0xf900 && code <= 0xfaff) || code === 0x3005;
}

export function isNameChar(c) {
  return isHan(c);
}

function isInlineWs(c) {
  return c === ' ' || c === '\t' || c === '\u3000';
}

function isHexDigit(c) {
  return (c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F');
}

export function parseChineseInteger(text) {
  let total = 0;
  let section = 0;
  let current = 0;
  let sawUnit = false;
  let digits = '';
  for (const c of text) {
    if (Object.prototype.hasOwnProperty.call(DIGIT_HAN, c)) {
      current = DIGIT_HAN[c];
      digits += String(current);
      continue;
    }
    const unit = UNIT_HAN[c];
    if (unit === undefined) throw new Error('bad digit');
    sawUnit = true;
    if (unit === 10000) {
      section += current;
      total += section * 10000;
      section = 0;
      current = 0;
    } else if (unit === 100000000) {
      section += current;
      total = (total + section) * 100000000;
      section = 0;
      current = 0;
    } else {
      if (current === 0) current = 1;
      section += current * unit;
      current = 0;
    }
  }
  if (!sawUnit) {
    if (digits.length === 0) throw new Error('empty');
    return Number(digits);
  }
  return total + section + current;
}

export function parseChineseNumber(text) {
  const idx = text.indexOf('点');
  const intPart = idx < 0 ? text : text.slice(0, idx);
  let result = parseChineseInteger(intPart);
  if (idx >= 0) {
    let place = 0.1;
    for (const c of text.slice(idx + 1)) {
      if (!Object.prototype.hasOwnProperty.call(DIGIT_HAN, c)) throw new Error('bad fraction');
      result += DIGIT_HAN[c] * place;
      place /= 10;
    }
  }
  return result;
}

export class Lexer {
  constructor(source) {
    this.src = source;
    this.pos = 0;
    this.line = 1;
    this.col = 1;
    this.buffer = [];
    this.names = new Set();
    for (const n of CORE_BUILTINS) this.names.add(n);
    for (const n of Object.keys(STDLIB_ARITY)) this.names.add(n);
    for (const n of Object.keys(BUILTIN_CONSTANTS)) this.names.add(n);
    for (const n of Object.keys(STANDARD_ALIASES)) this.names.add(n);
    for (const n of CONNECTIVES) this.registerName(n);
  }

  registerName(name) {
    if (name.length > 0 && !Object.prototype.hasOwnProperty.call(KEYWORDS, name)) {
      this.names.add(name);
    }
  }

  // 读取当前字符（按码点处理增补平面字符）。
  charAt(pos = this.pos) {
    if (pos >= this.src.length) return '';
    const code = this.src.charCodeAt(pos);
    if (code >= 0xd800 && code <= 0xdbff && pos + 1 < this.src.length) {
      return this.src.slice(pos, pos + 2);
    }
    return this.src[pos];
  }

  peekCharAt(offset) {
    let p = this.pos;
    for (let i = 0; i < offset; i++) {
      p += this.charAt(p).length || 1;
      if (p >= this.src.length) return '';
    }
    return this.charAt(p);
  }

  advanceChar() {
    if (this.pos >= this.src.length) return;
    const c = this.charAt(this.pos);
    if (c === '\n') {
      this.line++;
      this.col = 1;
    } else {
      this.col++;
    }
    this.pos += c.length;
  }

  advanceBy(n) {
    for (let i = 0; i < n; i++) this.advanceChar();
  }

  consumeNewline() {
    if (this.src[this.pos] === '\r') {
      this.pos++;
      if (this.src[this.pos] === '\n') this.pos++;
    } else if (this.src[this.pos] === '\n') {
      this.pos++;
    }
    this.line++;
    this.col = 1;
  }

  skipInlineWs() {
    while (this.pos < this.src.length && isInlineWs(this.src[this.pos])) this.advanceChar();
  }

  skipTypeWs() {
    for (;;) {
      const c = this.src[this.pos];
      if (c === undefined) return;
      if (isInlineWs(c)) {
        this.advanceChar();
      } else if (c === '\r' || c === '\n') {
        this.consumeNewline();
      } else {
        return;
      }
    }
  }

  skipParenAnnotation() {
    // 当前位置为“（”，跳过可嵌套、不可跨行的圆括号附注。
    this.advanceChar();
    let depth = 1;
    while (this.pos < this.src.length) {
      const c = this.charAt(this.pos);
      if (c === '\r' || c === '\n') lexError(this.line, this.col, '圆括号附注不能跨行。');
      if (c === '（') {
        depth++;
        this.advanceChar();
        continue;
      }
      if (c === '）') {
        depth--;
        this.advanceChar();
        if (depth === 0) return;
        continue;
      }
      this.advanceChar();
    }
    lexError(this.line, this.col, '圆括号附注缺少右半括号。');
  }

  // ---- 词流接口 ----

  scanToken() {
    const src = this.src;
    for (;;) {
      this.skipInlineWs();
      if (this.pos >= src.length) {
        return { kind: 'eof', text: '', key: '', line: this.line, column: this.col, start: this.pos };
      }
      const c = this.charAt(this.pos);
      if (c === '\r' || c === '\n') {
        this.consumeNewline();
        continue;
      }
      if (c === '（') {
        this.skipParenAnnotation();
        continue;
      }
      if (c === '）') lexError(this.line, this.col, '出现了多余的右圆括号。');
      break;
    }

    const start = this.pos;
    const line = this.line;
    const col = this.col;
    const c = this.charAt(this.pos);

    if (c === '“' || c === '‘') return this.scanString(start, line, col);
    if (c === '负' && isDigitHan(this.peekCharAt(1))) return this.scanChineseNumber(start, line, col);
    if (isDigitHan(c)) {
      if (this.longestWordLen(this.pos) > this.digitRunLen(this.pos)) {
        return this.scanNameWord(start, line, col);
      }
      return this.scanChineseNumber(start, line, col);
    }
    if (c >= '0' && c <= '9') return this.scanArabicNumber(start, line, col);
    if (isNameChar(c)) return this.scanNameWord(start, line, col);
    if (c === '…') lexError(line, col, '省略号“……”只用于字符串，不参与语法。');
    if (c === '—') lexError(line, col, '连接号“—”只用于字符串；表示范围请写“到”。');
    if (PUNCTUATION.has(c)) {
      this.advanceChar();
      return { kind: 'punct', text: c, key: c, line, column: col, start };
    }
    if (c.codePointAt(0) < 128) {
      lexError(line, col, `无法识别的字符“${c}”。请使用当前语言支持的标点。`);
    }
    lexError(line, col, `无法识别的字符“${c}”。`);
    return null;
  }

  peek(k = 0) {
    while (this.buffer.length <= k) this.buffer.push(this.scanToken());
    return this.buffer[k];
  }

  next() {
    const w = this.peek(0);
    this.buffer.shift();
    return w;
  }

  // 回退到某个词的起点。
  resetTo(token) {
    this.buffer = [];
    this.pos = token.start;
    this.line = token.line;
    this.col = token.column;
  }

  // 把扫描器对齐到预读缓冲的起点，供按原文读取使用。
  syncScanner() {
    if (this.buffer.length > 0) {
      const w = this.buffer[0];
      this.buffer = [];
      this.pos = w.start;
      this.line = w.line;
      this.col = w.column;
    }
  }

  // ---- 名称与类型标注的原文读取 ----

  hasWordAt(p) {
    return this.longestWordLen(p) > 0;
  }

  longestWordLen(p) {
    const src = this.src;
    let end = p;
    while (end < src.length && isNameChar(this.charAt(end))) end += this.charAt(end).length;
    for (let len = end - p; len > 0; len--) {
      const s = src.slice(p, p + len);
      if (this.names.has(s) || Object.prototype.hasOwnProperty.call(KEYWORDS, s)) return len;
    }
    return 0;
  }

  digitRunLen(p) {
    const src = this.src;
    let q = p;
    while (q < src.length) {
      const c = this.charAt(q);
      if (isDigitHan(c)) {
        q += c.length;
        continue;
      }
      if (c === '点' && isDigitHan(this.charAt(q + 1))) {
        q += 1;
        continue;
      }
      break;
    }
    return q - p;
  }

  scanNameWord(start, line, col) {
    const src = this.src;
    let end = start;
    while (end < src.length && isNameChar(this.charAt(end))) end += this.charAt(end).length;
    for (let len = end - start; len > 0; len--) {
      const s = src.slice(start, start + len);
      if (this.names.has(s)) {
        this.advanceBy(len);
        return { kind: 'ident', text: s, key: s, line, column: col, start };
      }
      if (Object.prototype.hasOwnProperty.call(KEYWORDS, s)) {
        this.advanceBy(len);
        return { kind: 'keyword', text: s, key: KEYWORDS[s], line, column: col, start };
      }
    }
    let p = start + 1;
    while (p < end && !this.hasWordAt(p)) p++;
    const s = src.slice(start, p);
    this.advanceBy(p - start);
    return { kind: 'ident', text: s, key: s, line, column: col, start };
  }

  scanString(start, line, col) {
    const open = this.charAt(this.pos);
    const close = open === '“' ? '”' : '’';
    this.advanceChar();
    let out = '';
    while (this.pos < this.src.length) {
      const c = this.charAt(this.pos);
      if (c === close) {
        this.advanceChar();
        return { kind: 'string', text: out, key: out, value: out, line, column: col, start };
      }
      if (c === '\r' || c === '\n') lexError(line, col, '字符串缺少右引号。');
      if (c === '\\') {
        this.advanceChar();
        if (this.pos >= this.src.length) lexError(line, col, '字符串缺少右引号。');
        const e = this.charAt(this.pos);
        this.advanceChar();
        if (e === 'n') out += '\n';
        else if (e === 't') out += '\t';
        else if (e === '\\') out += '\\';
        else out += e;
        continue;
      }
      out += c;
      this.advanceChar();
    }
    lexError(line, col, '字符串缺少右引号。');
    return null;
  }

  scanChineseNumber(start, line, col) {
    let negative = false;
    if (this.charAt(this.pos) === '负') {
      negative = true;
      this.advanceChar();
    }
    const digitsStart = this.pos;
    while (this.pos < this.src.length) {
      const c = this.charAt(this.pos);
      if (isDigitHan(c)) {
        this.advanceChar();
        continue;
      }
      if (c === '点' && isDigitHan(this.charAt(this.pos + 1))) {
        this.advanceChar();
        continue;
      }
      break;
    }
    const text = this.src.slice(digitsStart, this.pos);
    let value;
    try {
      value = parseChineseNumber(text);
    } catch {
      lexError(line, col, `无法解析中文数字“${text}”。`);
    }
    if (negative) value = -value;
    return { kind: 'number', text: this.src.slice(start, this.pos), key: '', value, isInt: Number.isInteger(value), line, column: col, start };
  }

  scanArabicNumber(start, line, col) {
    const src = this.src;
    let p = this.pos;
    let hex = false;
    let sawDot = false;
    if (src[p] === '0' && (src[p + 1] === 'x' || src[p + 1] === 'X')) {
      hex = true;
      p += 2;
      const digitsStart = p;
      while (p < src.length && isHexDigit(src[p])) p++;
      if (p === digitsStart) lexError(line, col, '十六进制常量应在“0x”之后写数字。');
      const text = src.slice(start, p);
      let big;
      try {
        big = BigInt(src.slice(start + 2, p));
      } catch {
        lexError(line, col, `十六进制常量“${text}”超出六十四位范围。`);
      }
      if (big > 0xffffffffffffffffn) lexError(line, col, `十六进制常量“${text}”超出六十四位范围。`);
      while (this.pos < p) this.advanceChar();
      const value = Number(big);
      return { kind: 'number', text, key: '', value, isInt: Number.isInteger(value), line, column: col, start };
    }
    while (p < src.length) {
      const c = src[p];
      if (c >= '0' && c <= '9') {
        p++;
        continue;
      }
      if (c === '.' && !sawDot && src[p + 1] >= '0' && src[p + 1] <= '9') {
        sawDot = true;
        p++;
        continue;
      }
      break;
    }
    const text = src.slice(start, p);
    while (this.pos < p) this.advanceChar();
    let value;
    if (!sawDot) {
      let big;
      try {
        big = BigInt(text);
      } catch {
        lexError(line, col, `整数常量“${text}”超出六十四位范围。`);
      }
      if (big > 0xffffffffffffffffn) lexError(line, col, `整数常量“${text}”超出六十四位范围。`);
      value = Number(big);
    } else {
      value = Number(text);
      if (Number.isNaN(value)) lexError(line, col, `无法解析数字“${text}”。`);
    }
    return { kind: 'number', text, key: '', value, isInt: !sawDot, line, column: col, start };
  }

  // 按原文读取一个名称，遇终止关键字/标点或数字边界停止。
  readName(terminators, { stopAtDigit = false, allowKeyword = false } = {}) {
    this.syncScanner();
    this.skipInlineWs();
    const start = this.pos;
    const line = this.line;
    const col = this.col;
    const src = this.src;
    while (this.pos < src.length && isNameChar(this.charAt(this.pos))) {
      if (this.pos > start) {
        let stop = false;
        for (const t of terminators) {
          if (this.isTerminatorAt(this.pos, t)) {
            stop = true;
            break;
          }
        }
        if (stop) break;
        if (stopAtDigit) {
          const c = this.charAt(this.pos);
          if (isDigitHan(c) || c === '负') break;
        }
      }
      this.advanceChar();
    }
    if (this.pos === start) lexError(line, col, '此处应为一个名称。');
    const name = src.slice(start, this.pos);
    this.validateName(name, line, col, allowKeyword);
    return name;
  }

  isTerminatorAt(pos, term) {
    if (this.src.startsWith(term, pos)) return true;
    for (const raw of Object.keys(KEYWORDS)) {
      if (KEYWORDS[raw] === term && this.src.startsWith(raw, pos)) return true;
    }
    return false;
  }

  validateName(name, line, col, allowKeyword) {
    if (!allowKeyword) {
      if (Object.prototype.hasOwnProperty.call(KEYWORDS, name)) {
        lexError(line, col, `名称“${name}”与关键字冲突。`);
      }
      if ([...name].length > 1) {
        for (const k of Object.keys(KEYWORDS)) {
          if (k.length > name.length && k.startsWith(name)) {
            lexError(line, col, `名称“${name}”是关键字“${k}”的开头，容易混淆。`);
          }
        }
        if (name.includes('的')) lexError(line, col, '名称不得包含“的”。');
      }
    }
    if (name.length === 0) lexError(line, col, '名称不能为空。');
    if (isDigitHan(name[0]) && !(allowKeyword && name === '四舍五入')) {
      lexError(line, col, '名称不得以数字用字开头。');
    }
    if (name[0] >= '0' && name[0] <= '9') lexError(line, col, '名称不得以数字开头。');
  }

  hasParenTypeAnnotation() {
    this.skipTypeWs();
    return this.src[this.pos] === '（';
  }

  readParenTypeAnnotation() {
    this.skipTypeWs();
    const line = this.line;
    const col = this.col;
    if (this.src[this.pos] !== '（') lexError(line, col, '类型标注应以“（”开始。');
    this.advanceChar();
    this.skipInlineWs();
    if (this.src[this.pos] === '\r' || this.src[this.pos] === '\n') lexError(line, col, '类型标注不能跨行。');
    if (this.pos >= this.src.length || this.src[this.pos] === '）') lexError(line, col, '类型标注不能为空。');
    const type = this.readTypeExpression();
    this.skipInlineWs();
    if (this.src[this.pos] === '\r' || this.src[this.pos] === '\n') lexError(line, col, '类型标注不能跨行。');
    if (this.pos >= this.src.length || this.src[this.pos] !== '）') {
      lexError(line, col, '类型标注缺少右半“）”。');
    }
    this.advanceChar();
    return type;
  }

  readTypeExpression() {
    this.skipInlineWs();
    const type = this.readTypeName();
    this.skipInlineWs();
    if (this.src[this.pos] !== '（') return type;
    if (type !== '表') lexError(this.line, this.col, '只有表类型可以写元素类型。');
    this.advanceChar();
    this.skipInlineWs();
    if (this.src[this.pos] === '\r' || this.src[this.pos] === '\n') lexError(this.line, this.col, '表元素类型不能跨行。');
    if (this.pos >= this.src.length || this.src[this.pos] === '）') lexError(this.line, this.col, '表元素类型不能为空。');
    const elem = this.readTypeExpression();
    this.skipInlineWs();
    if (this.pos >= this.src.length || this.src[this.pos] !== '）') {
      lexError(this.line, this.col, '表元素类型缺少右半“）”。');
    }
    this.advanceChar();
    return elem.length === 0 || elem === '任意' ? '表' : `表<${elem}>`;
  }

  readTypeName() {
    this.skipInlineWs();
    const line = this.line;
    const col = this.col;
    let type = this.readTypeSegment();
    if (type.length === 0) lexError(line, col, '此处应写类型名。');
    for (;;) {
      this.skipInlineWs();
      if (this.src[this.pos] !== '·') break;
      const dotLine = this.line;
      const dotCol = this.col;
      this.advanceChar();
      this.skipInlineWs();
      const seg = this.readTypeSegment();
      if (seg.length === 0) lexError(dotLine, dotCol, '“·”之后应写类型名。');
      type += `·${seg}`;
    }
    return type;
  }

  readTypeSegment() {
    this.skipInlineWs();
    const start = this.pos;
    while (this.pos < this.src.length) {
      const c = this.charAt(this.pos);
      if (isNameChar(c) || (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c === '_') {
        this.advanceChar();
        continue;
      }
      break;
    }
    return this.src.slice(start, this.pos);
  }

  // 读取书名号中的模块名。
  readBookTitle() {
    this.skipInlineWs();
    const line = this.line;
    const col = this.col;
    if (this.src[this.pos] !== '《') lexError(line, col, '导入关键字之后应写模块名的左书名号。');
    this.advanceChar();
    this.skipInlineWs();
    const start = this.pos;
    while (this.pos < this.src.length && this.src[this.pos] !== '》') {
      if (this.src[this.pos] === '\r' || this.src[this.pos] === '\n') lexError(this.line, this.col, '书名号缺少右半。');
      this.advanceChar();
    }
    if (this.pos >= this.src.length) lexError(this.line, this.col, '书名号缺少右半。');
    const name = this.src.slice(start, this.pos);
    this.advanceChar();
    return name;
  }
}
