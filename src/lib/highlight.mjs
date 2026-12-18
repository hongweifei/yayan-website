// 语法着色：同时供构建期 Markdown 渲染与浏览器端实验场使用。
// 返回的 HTML 片段只包含受控的 span 标签，所有文本均经过转义。

const escapeHtml = (value) =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');

const token = (kind, text) => `<span class="tok tok-${kind}">${escapeHtml(text)}</span>`;

export function normalizeCodeLang(lang) {
  const value = String(lang || '').trim().toLowerCase();
  if (!value) return 'text';
  if (['雅言', 'yayan', 'zh', '中文', 'article', 'wenyuan'].includes(value)) return 'yayan';
  if (['en', 'english', '英文'].includes(value)) return 'yayan';
  if (['ja', 'japanese', '日文'].includes(value)) return 'yayan';
  if (['sh', 'bash', 'shell', 'zsh', 'console'].includes(value)) return 'shell';
  if (['ps', 'powershell', 'pwsh'].includes(value)) return 'powershell';
  if (value === 'json' || value === 'jsonc') return 'json';
  if (['d', 'dlang'].includes(value)) return 'd';
  if (['js', 'javascript', 'ts', 'typescript'].includes(value)) return 'js';
  if (['text', 'txt', 'plain', 'tree', 'diff', 'xml', 'html', 'css', 'toml', 'yaml', 'yml'].includes(value)) return 'text';
  return value;
}

const ZH_KEYWORDS = [
  '由外部提供', '在运行时校验', '在编译时校验', '外部名是', '没有字段', '的键是', '每一个',
  '函数', '接受', '返回', '如下', '如果', '否则', '当', '对于', '从', '到', '中的',
  '引入', '变为', '加上', '减去', '乘以', '除以', '余数', '次方', '按位与', '按位或',
  '按位异或', '按位取反', '左移', '右移', '取反', '位与', '位或', '位异或', '等于',
  '不等于', '不大于', '不小于', '大于等于', '小于等于', '大于', '小于', '且', '或', '不是',
  '是', '为', '分为', '组成', '没有', '映射到', '将', '带有', '记作', '基于', '断言',
  '输出', '真', '假', '空', '空值', '幂', '除', '模', '的', '有', '由', '时', '之',
];

const ZH_TYPES = [
  '数值', '整数', '长整数', '地址', '字节', '文本', '真伪', '表', '记录', '映射', '枚举', '任意',
];

const ZH_BUILTINS = [
  '平方', '立方', '阶乘', '最大公约数', '最小公倍数', '是偶数', '是素数', '斐波那契',
  '重复文本', '左补齐', '补齐', '连接文本', '求最大值', '求最小值', '求平均值', '求和',
  '包含', '反转', '长度', '平方根', '圆周率', '文本地址', '读内存字节', '写内存字节',
  '读内存半字', '写内存半字', '读内存双字', '写内存双字', '读内存长字', '写内存长字',
  '读内存数值', '写内存数值', '内存屏障', '取反', '整数形式', '长整数形式', '地址形式',
  '字节形式', '数值形式', '取映射', '置映射', '映射含键', '映射长度', '映射键', '映射值',
  '求', '以', '用',
];

const ZH_NUMERALS = new Set('零一二三四五六七八九十百千万亿〇壹贰叁肆伍陆柒捌玖拾佰仟兩两'.split(''));
const ZH_WORD_CHAR = /[\p{Script=Han}A-Za-z0-9_\u3007]/u;

const JA_KEYWORDS = [
  '定義する', '出力する', '設定する', '繰り返す', '返す', 'もし', 'なら', '間', 'から', 'まで',
  '関数', 'は', 'を', 'に', 'が', 'より', 'の', 'である', 'だ', '真', '偽', '空', '各', 'について',
];
const JA_TYPES = ['数値', '整数', '長整数', 'アドレス', 'バイト', 'テキスト', '真理値', '表', '記録', '対応', '列挙', '任意'];

const EN_KEYWORDS = new Set([
  'let', 'set', 'print', 'if', 'else', 'while', 'for', 'each', 'in', 'from', 'to', 'function',
  'return', 'break', 'continue', 'true', 'false', 'null', 'and', 'or', 'not', 'assert',
  'record', 'map', 'enum', 'table', 'external', 'as', 'is', 'then', 'do', 'end',
]);
const EN_TYPES = new Set([
  'number', 'integer', 'byte', 'long', 'address', 'text', 'bool', 'table', 'record', 'map',
  'enum', 'any', 'void', 'null',
]);

const D_KEYWORDS = new Set([
  'module', 'import', 'public', 'private', 'package', 'protected', 'extern', 'static', 'const',
  'immutable', 'struct', 'class', 'interface', 'enum', 'union', 'alias', 'template', 'mixin',
  'function', 'delegate', 'auto', 'ref', 'out', 'in', 'return', 'if', 'else', 'while', 'for',
  'foreach', 'switch', 'case', 'default', 'break', 'continue', 'goto', 'try', 'catch', 'throw',
  'finally', 'scope', 'new', 'this', 'super', 'cast', 'is', 'in', 'typeof', 'true', 'false',
  'null', 'void', 'bool', 'byte', 'ubyte', 'short', 'ushort', 'int', 'uint', 'long', 'ulong',
  'float', 'double', 'real', 'char', 'wchar', 'dchar', 'string', 'size_t', 'ptrdiff_t',
]);
const D_TYPES = new Set([
  'bool', 'byte', 'ubyte', 'short', 'ushort', 'int', 'uint', 'long', 'ulong', 'float', 'double',
  'real', 'char', 'wchar', 'dchar', 'string', 'void', 'size_t', 'ptrdiff_t',
]);

const PUNCT = new Set(' \t\r\n，。：；、？！（）【】［］《》〈〉「」『』“”‘’·…—–-+*/%<>=!&|^~()[]{},.:;?\'"#@\\$'.split(''));

function isCjkNumeralChar(ch) {
  return ZH_NUMERALS.has(ch);
}

function isPunct(ch) {
  return PUNCT.has(ch) || /[\p{P}\p{S}]/u.test(ch);
}

function scanString(line, index) {
  const open = line[index];
  const pairs = { '“': '”', '‘': '’', '"': '"', "'": "'", '「': '」', '『': '』' };
  const close = pairs[open];
  if (!close) return null;
  let cursor = index + 1;
  while (cursor < line.length) {
    const ch = line[cursor];
    if (ch === '\\' && open !== '“' && open !== '‘') {
      cursor += 2;
      continue;
    }
    if (ch === close) {
      return { text: line.slice(index, cursor + 1), end: cursor + 1 };
    }
    cursor += 1;
  }
  return null;
}

function tokenizeYayanZhLine(line, dialect) {
  const keywords = dialect === 'ja' ? [...JA_KEYWORDS, ...ZH_KEYWORDS] : ZH_KEYWORDS;
  const types = dialect === 'ja' ? [...JA_TYPES, ...ZH_TYPES] : ZH_TYPES;
  const keywordSet = new Set(keywords);
  const typeSet = new Set(types);
  const builtinSet = new Set(ZH_BUILTINS);
  const maxKeyword = Math.max(...keywords.map((k) => k.length));
  const maxType = Math.max(...types.map((t) => t.length));
  const trimmed = line.trim();
  const commentLine =
    trimmed.startsWith('#语言') || trimmed.startsWith('#language') ||
    ((trimmed.startsWith('“') || trimmed.startsWith('‘') || trimmed.startsWith('「')) &&
      /[。！？][”’」]$/.test(trimmed));

  if (commentLine) {
    return token('c', line);
  }

  let out = '';
  let i = 0;
  while (i < line.length) {
    const ch = line[i];

    if (ch === ' ' || ch === '\t') {
      out += escapeHtml(ch);
      i += 1;
      continue;
    }

    if (ch === '“' || ch === '‘' || ch === '"' || ch === "'" || ch === '「' || ch === '『') {
      const str = scanString(line, i);
      if (str) {
        out += token('s', str.text);
        i = str.end;
        continue;
      }
    }

    if (/[0-9]/.test(ch)) {
      let j = i;
      if (ch === '0' && /[xX]/.test(line[i + 1] || '')) {
        j += 2;
        while (j < line.length && /[0-9a-fA-F]/.test(line[j])) j += 1;
      } else {
        while (j < line.length && /[0-9_]/.test(line[j])) j += 1;
        if (line[j] === '.' && /[0-9]/.test(line[j + 1] || '')) {
          j += 1;
          while (j < line.length && /[0-9]/.test(line[j])) j += 1;
        }
      }
      out += token('n', line.slice(i, j));
      i = j;
      continue;
    }

    if (isPunct(ch)) {
      out += token('p', ch);
      i += 1;
      continue;
    }

    // 多字关键字与类型，最长优先。
    let matched = false;
    for (let len = Math.min(maxKeyword, line.length - i); len >= 1; len -= 1) {
      const piece = line.slice(i, i + len);
      if (keywordSet.has(piece)) {
        // 关键字前若是名称字符，则只有当它是中文且不是单字虚词时才截断。
        const prev = line[i - 1];
        const prevIsWord = prev && /[\p{Script=Han}A-Za-z0-9_]/u.test(prev);
        if (prevIsWord && /^[A-Za-z]/.test(piece) && len <= 3) continue;
        out += token('k', piece);
        i += len;
        matched = true;
        break;
      }
    }
    if (matched) continue;
    for (let len = Math.min(maxType, line.length - i); len >= 1; len -= 1) {
      const piece = line.slice(i, i + len);
      if (typeSet.has(piece)) {
        out += token('t', piece);
        i += len;
        matched = true;
        break;
      }
    }
    if (matched) continue;

    // 连续的非关键字字符合并为标识符，再判断全数字或内置函数。
    let j = i + 1;
    while (j < line.length) {
      const c = line[j];
      if (isPunct(c) || c === '\n') break;
      if (!ZH_WORD_CHAR.test(c)) break;
      const window = line.slice(j, j + maxKeyword);
      let stops = false;
      for (const kw of keywordSet) {
        if (window.startsWith(kw)) { stops = true; break; }
      }
      if (stops) break;
      let typeStop = false;
      for (const t of typeSet) {
        if (line.slice(j, j + t.length) === t) { typeStop = true; break; }
      }
      if (typeStop) break;
      j += 1;
    }
    const word = line.slice(i, j);
    if ([...word].every(isCjkNumeralChar)) {
      out += token('n', word);
    } else if (builtinSet.has(word)) {
      out += token('f', word);
    } else if (word === '函数' || line.slice(j, j + 2) === '函数') {
      out += token('f', word);
    } else {
      out += token('i', word);
    }
    i = j;
  }
  return out;
}

function tokenizeYayanEnLine(line) {
  const trimmed = line.trim();
  if (trimmed.startsWith('#language') || trimmed.startsWith('//')) {
    return token('c', line);
  }
  if (trimmed.startsWith('“') || trimmed.startsWith('"')) {
    // 独立字符串注释
    if (/[。.！？!?][”"]$/.test(trimmed) && (trimmed.match(/[“"]/g) || []).length <= 2 && !/\b(let|print|return|set|function)\b/.test(trimmed)) {
      return token('c', line);
    }
  }
  let out = '';
  let i = 0;
  while (i < line.length) {
    const rest = line.slice(i);
    let m = rest.match(/^[ \t]+/);
    if (m) { out += escapeHtml(m[0]); i += m[0].length; continue; }
    m = rest.match(/^(#language\b|\/\/).*/);
    if (m) { out += token('c', m[0]); break; }
    m = rest.match(/^"(?:\\.|[^"\\])*"|^'(?:\\.|[^'\\])*'/);
    if (m) { out += token('s', m[0]); i += m[0].length; continue; }
    m = rest.match(/^0[xX][0-9a-fA-F]+|^\d+(?:\.\d+)?/);
    if (m) { out += token('n', m[0]); i += m[0].length; continue; }
    m = rest.match(/^[A-Za-z_][A-Za-z0-9_]*/);
    if (m) {
      const w = m[0];
      if (EN_TYPES.has(w)) out += token('t', w);
      else if (EN_KEYWORDS.has(w)) out += token('k', w);
      else if (rest[m[0].length] === '(') out += token('f', w);
      else out += token('i', w);
      i += m[0].length;
      continue;
    }
    m = rest.match(/^[+\-*/%<>=!&|^~.]+/);
    if (m) { out += token('o', m[0]); i += m[0].length; continue; }
    out += token('p', rest[0]);
    i += 1;
  }
  return out;
}

export function detectYayanDialect(code) {
  if (/[\u3040-\u30ff]/.test(code)) return 'ja';
  if (/\b(function|let|set|print|for|return)\b/.test(code)) return 'en';
  return 'zh';
}

function tokenizeYayanLine(line, dialect) {
  if (dialect === 'en') return tokenizeYayanEnLine(line);
  return tokenizeYayanZhLine(line, dialect);
}

function tokenizeJsonLine(line) {
  let out = '';
  let i = 0;
  const re = /("(?:\\.|[^"\\])*")(\s*:)?|(-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b)|\b(true|false|null)\b|([{}\[\],:])/g;
  let m;
  while ((m = re.exec(line))) {
    out += escapeHtml(line.slice(i, m.index));
    if (m[1]) {
      out += token(m[2] ? 'k' : 's', m[1]);
      if (m[2]) out += token('p', m[2]);
    } else if (m[3]) out += token('n', m[3]);
    else if (m[4]) out += token('t', m[4]);
    else if (m[5]) out += token('p', m[5]);
    i = m.index + m[0].length;
  }
  out += escapeHtml(line.slice(i));
  return out;
}

function tokenizeShellLine(line) {
  const trimmed = line.trim();
  if (trimmed.startsWith('#')) return token('c', line);
  let out = '';
  let i = 0;
  while (i < line.length) {
    const rest = line.slice(i);
    let m = rest.match(/^[ \t]+/);
    if (m) { out += escapeHtml(m[0]); i += m[0].length; continue; }
    m = rest.match(/^#.*/);
    if (m) { out += token('c', m[0]); break; }
    m = rest.match(/^"(?:\\.|[^"\\])*"|^'(?:[^'])*'|^`(?:\\.|[^`\\])*`/);
    if (m) { out += token('s', m[0]); i += m[0].length; continue; }
    m = rest.match(/^\$[A-Za-z_][A-Za-z0-9_]*|^\$\{[^}]+\}/);
    if (m) { out += token('n', m[0]); i += m[0].length; continue; }
    m = rest.match(/^--?[A-Za-z][\w-]*/);
    if (m) { out += token('t', m[0]); i += m[0].length; continue; }
    m = rest.match(/^[A-Za-z_][\w./-]*/);
    if (m) {
      const w = m[0];
      const isCmd = /^\s*$/.test(line.slice(0, i));
      out += token(isCmd ? 'f' : 'i', w);
      i += m[0].length;
      continue;
    }
    m = rest.match(/^[|&;<>()=]+/);
    if (m) { out += token('o', m[0]); i += m[0].length; continue; }
    out += escapeHtml(rest[0]);
    i += 1;
  }
  return out;
}

function tokenizeDLine(line, state) {
  let out = '';
  let i = 0;
  const trimmed = line.trim();
  if (state.blockComment) {
    const end = line.indexOf('*/');
    if (end === -1) return token('c', line);
    out += token('c', line.slice(0, end + 2));
    state.blockComment = false;
    i = end + 2;
  }
  if (trimmed.startsWith('//')) return out + token('c', line.slice(i));
  while (i < line.length) {
    const rest = line.slice(i);
    if (rest.startsWith('/*')) {
      const end = rest.indexOf('*/');
      if (end === -1) { out += token('c', rest); state.blockComment = true; break; }
      out += token('c', rest.slice(0, end + 2));
      i += end + 2;
      continue;
    }
    if (rest.startsWith('//')) { out += token('c', rest); break; }
    let m = rest.match(/^[ \t]+/);
    if (m) { out += escapeHtml(m[0]); i += m[0].length; continue; }
    m = rest.match(/^"(?:\\.|[^"\\])*"|^'(?:\\.|[^'\\])*'|^`(?:\\.|[^`\\])*`/);
    if (m) { out += token('s', m[0]); i += m[0].length; continue; }
    m = rest.match(/^0[xX][0-9a-fA-F_]+|^\d[\d_]*(?:\.\d+)?/);
    if (m) { out += token('n', m[0]); i += m[0].length; continue; }
    m = rest.match(/^[A-Za-z_][A-Za-z0-9_]*/);
    if (m) {
      const w = m[0];
      if (D_TYPES.has(w)) out += token('t', w);
      else if (D_KEYWORDS.has(w)) out += token('k', w);
      else if (rest[m[0].length] === '(') out += token('f', w);
      else out += token('i', w);
      i += m[0].length;
      continue;
    }
    m = rest.match(/^[~!%^&*()\-+=|\\{}[\]:;,.?/<>@]+/);
    if (m) { out += token('p', m[0]); i += m[0].length; continue; }
    out += escapeHtml(rest[0]);
    i += 1;
  }
  return out;
}

function tokenizeJsLine(line) {
  const trimmed = line.trim();
  if (trimmed.startsWith('//')) return token('c', line);
  let out = '';
  let i = 0;
  const keywords = new Set(['const', 'let', 'var', 'function', 'return', 'if', 'else', 'for', 'while', 'import', 'export', 'from', 'new', 'class', 'extends', 'async', 'await', 'true', 'false', 'null', 'undefined', 'type', 'interface', 'of', 'in']);
  while (i < line.length) {
    const rest = line.slice(i);
    let m = rest.match(/^[ \t]+/);
    if (m) { out += escapeHtml(m[0]); i += m[0].length; continue; }
    m = rest.match(/^\/\/.*|^#.*/);
    if (m) { out += token('c', m[0]); break; }
    m = rest.match(/^"(?:\\.|[^"\\])*"|^'(?:\\.|[^'\\])*'|^`(?:\\.|[^`\\])*`/);
    if (m) { out += token('s', m[0]); i += m[0].length; continue; }
    m = rest.match(/^\d+(?:\.\d+)?/);
    if (m) { out += token('n', m[0]); i += m[0].length; continue; }
    m = rest.match(/^[A-Za-z_$][\w$]*/);
    if (m) {
      out += token(keywords.has(m[0]) ? 'k' : (rest[m[0].length] === '(' ? 'f' : 'i'), m[0]);
      i += m[0].length;
      continue;
    }
    m = rest.match(/^[+\-*/%<>=!&|^~?:]+/);
    if (m) { out += token('o', m[0]); i += m[0].length; continue; }
    out += token('p', rest[0]);
    i += 1;
  }
  return out;
}

/**
 * 逐行高亮，返回与源码行一一对应的 HTML 行数组。
 */
export function highlightLines(code, lang = 'yayan') {
  const normalized = normalizeCodeLang(lang);
  const lines = String(code).replace(/\r\n/g, '\n').split('\n');
  const state = { blockComment: false };
  let dialect = 'zh';
  if (normalized === 'yayan') dialect = detectYayanDialect(code);
  return lines.map((line) => {
    switch (normalized) {
      case 'yayan': return tokenizeYayanLine(line, dialect);
      case 'json': return tokenizeJsonLine(line);
      case 'shell':
      case 'powershell': return tokenizeShellLine(line);
      case 'd': return tokenizeDLine(line, state);
      case 'js': return tokenizeJsLine(line);
      case 'text':
      default: return escapeHtml(line);
    }
  });
}

export function highlight(code, lang = 'yayan') {
  const normalized = normalizeCodeLang(lang);
  if (normalized === 'mermaid') return '';
  return highlightLines(code, normalized).join('\n');
}

export function highlightBlock(code, lang = '') {
  const normalized = normalizeCodeLang(lang);
  if (normalized === 'mermaid') {
    return `<div class="diagram-block"><pre class="mermaid">${escapeHtml(code)}</pre></div>`;
  }
  const lines = highlightLines(code, lang || 'text');
  const langLabel = lang || 'text';
  const numbered = lines.map((line, index) => `<span class="code-line"><span class="line-no" aria-hidden="true">${index + 1}</span><span class="line-body">${line || ' '}</span></span>`).join('');
  return `<div class="code-block" data-lang="${escapeHtml(langLabel)}" data-code-lang="${normalized}"><div class="code-block-bar"><span class="code-block-lang">${escapeHtml(langLabel)}</span><button type="button" class="copy-code" data-copy-code aria-label="复制代码"><span class="copy-code-label">复制</span></button></div><pre class="code-block-body" tabindex="0"><code>${numbered}</code></pre></div>`;
}

export function highlightInline(code, lang = 'yayan') {
  return highlight(code, lang);
}
