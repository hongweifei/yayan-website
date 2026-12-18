// 雅言中文递归下降解析器。
// 结构与真实编译器的中文语句分析保持一致：动态登记名称、按原文读取名称、
// 语句组由标点开合决定，换行与缩进不参与语法。

import {
  Lexer, KEYWORDS, CONNECTIVES, CORE_BUILTINS, BUILTIN_CONSTANTS, STANDARD_ALIASES,
  STDLIB_ARITY,
} from './lexer.mjs';
import { syntaxError, nameError, YayanError } from './diagnostics.mjs';

const CONNECTIVE_SET = new Set(CONNECTIVES);
const CORE_BUILTIN_SET = new Set(CORE_BUILTINS);
const BUILTIN_TYPE_NAMES = new Set([
  '数值', '整数', '长整数', '地址', '字节', '文本', '真伪', '表', '记录', '映射', '枚举', '空', '任意',
]);
const COMPARE_KEYS = new Set(['大于', '小于', '大于等于', '小于等于', '等于', '不等于']);

export function isBuiltinTypeName(name) {
  return BUILTIN_TYPE_NAMES.has(name) || (name.startsWith('表<') && name.endsWith('>'));
}

export function parseProgram(source) {
  return new Parser(source).parseProgram();
}

class Parser {
  constructor(source) {
    this.lexer = new Lexer(source);
    this.scopes = [];
    this.symbols = [];
    this.functions = new Map();
    this.functionOrder = [];
    this.records = new Map();
    this.enums = new Map();
    this.maps = new Map();
    this.typeOrder = [];
    this.funcDepth = 0;
    this.loopDepth = 0;
    this.stopSuffix = false;
    this.forbidTypeHead = false;
    this.expectedType = null;
    this.lastEnd = '';
  }

  // ---- 词流辅助 ----

  peek(k = 0) {
    return this.lexer.peek(k);
  }

  next() {
    return this.lexer.next();
  }

  atEof() {
    return this.peek().kind === 'eof';
  }

  checkKey(key, k = 0) {
    const w = this.peek(k);
    return w.kind === 'keyword' && w.key === key;
  }

  checkPunct(text, k = 0) {
    const w = this.peek(k);
    return w.kind === 'punct' && w.text === text;
  }

  expectKey(key, message) {
    if (!this.checkKey(key)) {
      const w = this.peek();
      syntaxError(w.line, w.column, message);
    }
    return this.next();
  }

  expectPunct(text, message) {
    if (!this.checkPunct(text)) {
      const w = this.peek();
      syntaxError(w.line, w.column, message);
    }
    return this.next();
  }

  isStmtEnd(w) {
    return w.kind === 'punct' && (w.text === '。' || w.text === '？' || w.text === '！' || w.text === '；');
  }

  isGroupEnd(w) {
    return w.kind === 'punct' && (w.text === '。' || w.text === '？' || w.text === '！');
  }

  isDeclEnd(w) {
    return this.isStmtEnd(w) || (w.kind === 'punct' && w.text === '，');
  }

  isStmtStart(w) {
    if (w.kind !== 'keyword') return false;
    return ['否则', '输出', '如果', '当', '对于', '返回', '跳出', '继续'].includes(w.key);
  }

  isDeclStart(first, second) {
    return first.kind === 'ident' && second.kind === 'keyword' &&
      (second.key === '为' || second.key === '变为');
  }

  isConnectiveStart(first, second) {
    return first.kind === 'ident' && CONNECTIVE_SET.has(first.text) &&
      second.kind === 'punct' && second.text === '，';
  }

  isStmtSepComma() {
    if (!this.checkPunct('，')) return false;
    const first = this.peek(1);
    const second = this.peek(2);
    return this.isStmtStart(first) || this.isDeclStart(first, second) ||
      this.isConnectiveStart(first, second) || first.text === '并且' || first.text === '而且';
  }

  endStatement() {
    if (this.isStmtEnd(this.peek())) {
      const w = this.next();
      this.lastEnd = w.text;
      return w;
    }
    if (this.isStmtSepComma()) {
      const w = this.next();
      this.lastEnd = '，';
      return w;
    }
    const w = this.peek();
    syntaxError(w.line, w.column, '语句应以“。”“？”“！”或“；”结束。');
    return w;
  }

  skipConnectives() {
    while (this.peek().kind === 'ident' && CONNECTIVE_SET.has(this.peek().text) &&
      this.isConnectiveStart(this.peek(), this.peek(1))) {
      this.next();
      this.next();
    }
  }

  // ---- 作用域与符号 ----

  enterScope() {
    this.scopes.push(new Map());
  }

  exitScope() {
    this.scopes.pop();
  }

  lookup(name) {
    for (let i = this.scopes.length - 1; i >= 0; i--) {
      const sym = this.scopes[i].get(name);
      if (sym) return sym;
    }
    return null;
  }

  isUserFunction(name) {
    return this.functions.has(name);
  }

  isBuiltinConflict(name) {
    if (CORE_BUILTIN_SET.has(name)) return true;
    const canonical = STANDARD_ALIASES[name];
    return !!canonical && CORE_BUILTIN_SET.has(canonical);
  }

  declareVar(name, type, line, col, kind = '局部变量') {
    const current = this.scopes[this.scopes.length - 1];
    if (current.has(name)) nameError(line, col, `名称“${name}”在同一作用域内重复声明。`);
    if (this.isUserFunction(name)) nameError(line, col, `名称“${name}”与已定义的函数同名。`);
    if (this.isBuiltinConflict(name)) nameError(line, col, `名称“${name}”与内置函数同名。`);
    const actualKind = kind === '局部变量' && this.scopes.length === 1 ? '全局变量' : kind;
    const sym = {
      id: this.symbols.length, name, type: type || null, kind: actualKind, line, col, inferred: false,
    };
    this.symbols.push(sym);
    current.set(name, sym);
    this.lexer.registerName(name);
    return sym;
  }

  registerFunction(name, argc, line, col) {
    const existing = this.functions.get(name);
    if (existing) {
      if (!existing.preRegistered) nameError(line, col, `函数“${name}”已经定义。`);
      existing.argc = argc;
      existing.defined = true;
      existing.line = line;
      existing.column = col;
      this.lexer.registerName(name);
      return existing.symbolId;
    }
    if (this.isBuiltinConflict(name)) nameError(line, col, `函数名“${name}”与内置函数冲突。`);
    for (const scope of this.scopes) {
      if (scope.has(name)) nameError(line, col, `函数名“${name}”与已声明的变量同名。`);
    }
    const symbolId = this.symbols.length;
    this.symbols.push({ id: symbolId, name, type: '函数', kind: '函数', line, col });
    const sig = { name, argc, defined: true, preRegistered: false, line, col, node: null, symbolId };
    this.functions.set(name, sig);
    this.lexer.registerName(name);
    return symbolId;
  }

  preRegisterFunctions() {
    const src = this.lexer.src;
    const header = /^[ \t]*([^\s，。、：（）“”‘’`]+?)函数(接受|返回|如下)/gm;
    let m;
    while ((m = header.exec(src)) !== null) {
      const name = m[1];
      const argc = m[2] === '接受' ? this.countParams(m.input.slice(m.index + m[0].length)) : 0;
      this.preRegister(name, argc, m.index);
    }
    const external = /^[ \t]*([^\s，。、：（）“”‘’`]+?)由外部提供/gm;
    while ((m = external.exec(src)) !== null) {
      this.preRegister(m[1], 0, m.index);
    }
  }

  countParams(text) {
    let seg = text;
    for (let i = 0; i < seg.length; i++) {
      const c = seg[i];
      if (c === '：' || c === '，' || c === '。' || c === '\n' || c === '\r') {
        seg = seg.slice(0, i);
        break;
      }
    }
    if (seg.trim().length === 0) return 0;
    let count = 1;
    for (const c of seg) if (c === '、') count++;
    return count;
  }

  preRegister(name, argc, index) {
    if (!name || this.isBuiltinConflict(name)) return;
    if (this.functions.has(name)) return;
    const { line, col } = this.positionOf(index);
    const symbolId = this.symbols.length;
    this.symbols.push({ id: symbolId, name, type: '函数', kind: '函数', line, col });
    this.functions.set(name, {
      name, argc, defined: false, preRegistered: true, line, col, node: null, symbolId,
    });
    this.lexer.registerName(name);
  }

  positionOf(index) {
    let line = 1;
    let col = 1;
    for (let i = 0; i < index; i++) {
      if (this.lexer.src[i] === '\n') {
        line++;
        col = 1;
      } else {
        col++;
      }
    }
    return { line, col };
  }

  resolveFunction(name, line, col) {
    if (name.includes('·')) nameError(line, col, `没有名为“${name}”的函数。`);
    const user = this.functions.get(name);
    if (user) return { kind: 'user', name, sig: user };
    if (Object.prototype.hasOwnProperty.call(STDLIB_ARITY, name)) return { kind: 'stdlib', name };
    const canonical = Object.prototype.hasOwnProperty.call(STANDARD_ALIASES, name) ? STANDARD_ALIASES[name] : name;
    if (Object.prototype.hasOwnProperty.call(STDLIB_ARITY, canonical)) return { kind: 'stdlib', name: canonical };
    if (CORE_BUILTIN_SET.has(canonical)) return { kind: 'builtin', name: canonical };
    nameError(line, col, `没有名为“${name}”的函数。`);
    return null;
  }

  isKnownFunction(name) {
    if (name.includes('·')) return false;
    if (this.functions.has(name)) return true;
    if (Object.prototype.hasOwnProperty.call(STDLIB_ARITY, name)) return true;
    const canonical = Object.prototype.hasOwnProperty.call(STANDARD_ALIASES, name) ? STANDARD_ALIASES[name] : name;
    return Object.prototype.hasOwnProperty.call(STDLIB_ARITY, canonical) || CORE_BUILTIN_SET.has(canonical);
  }

  isCallablePredicate(name) {
    if (name.includes('·')) return false;
    if (this.functions.has(name)) return true;
    if (Object.prototype.hasOwnProperty.call(STDLIB_ARITY, name)) return true;
    const canonical = Object.prototype.hasOwnProperty.call(STANDARD_ALIASES, name) ? STANDARD_ALIASES[name] : name;
    return Object.prototype.hasOwnProperty.call(STDLIB_ARITY, canonical);
  }

  checkArgs(displayName, ref, argc, line, col) {
    if (ref.kind === 'user') {
      if (ref.sig.argc !== argc) {
        nameError(line, col, `函数“${displayName}”需要 ${ref.sig.argc} 个实参，却得到 ${argc} 个。`);
      }
    } else if (ref.kind === 'stdlib') {
      const need = STDLIB_ARITY[ref.name];
      if (need !== argc) nameError(line, col, `函数“${displayName}”需要 ${need} 个实参，却得到 ${argc} 个。`);
    }
  }

  resolveTypeKey(name) {
    if (name.includes('·')) return null;
    if (this.records.has(name) || this.enums.has(name) || this.maps.has(name)) return name;
    return null;
  }

  // ---- 顶层 ----

  parseProgram() {
    this.preRegisterFunctions();
    this.enterScope();
    const body = [];
    for (;;) {
      const startTok = this.peek();
      if (startTok.kind === 'eof') break;
      if (!(this.checkKey('函数') && this.peek(1).kind === 'keyword' && this.peek(1).key === '函数')) {
        this.skipConnectives();
      }
      if (this.atEof()) break;
      if (this.peek().kind === 'keyword' && this.peek().key !== '引') {
        let keywordDef = false;
        for (let i = 1; i < 6; i++) {
          const probe = this.peek(i);
          if (probe.kind === 'eof' || (probe.kind === 'punct' && ['。', '；', '？', '！'].includes(probe.text))) break;
          if (probe.kind === 'keyword' && (probe.key === '函数' || probe.key === '由外部提供' || probe.key === '没有字段')) {
            keywordDef = true;
            break;
          }
        }
        if (keywordDef) {
          const first = this.peek();
          this.lexer.readName(['函数', '由外部提供', '没有字段'], { allowKeyword: true });
          if (this.checkKey('由外部提供')) syntaxError(first.line, first.column, '实验场暂不支持外部函数声明。', 'Y4001');
          if (this.checkKey('没有字段')) {
            this.lexer.resetTo(first);
            this.parseEmptyRecord();
            continue;
          }
          this.lexer.resetTo(first);
          body.push(this.parseNaturalFunction());
          continue;
        }
      }
      if (this.peek().kind === 'ident') {
        const first = this.peek();
        let defKind = '';
        try {
          this.lexer.readName(
            ['函数', '由外部提供', '没有字段', '基于', '由', '有', '将', '分为', '带有', '的'],
            { allowKeyword: true },
          );
          if (this.checkKey('函数')) defKind = 'function';
          else if (this.checkKey('由外部提供')) defKind = 'external';
          else if (this.checkKey('没有字段')) defKind = 'emptyRecord';
          else if (this.checkKey('基于')) defKind = 'refine';
          else if (this.checkKey('由') || this.checkKey('有')) defKind = 'record';
          else if (this.checkKey('将')) defKind = 'map';
          else if (this.checkKey('分为')) defKind = 'enum';
          else if (this.checkKey('带有')) defKind = 'payload';
          else if (this.checkKey('的') && this.peek(1).kind === 'ident' && this.peek(1).text === '键' &&
            this.peek(2).kind === 'keyword' && this.peek(2).key === '是') defKind = 'map';
          else if (this.checkKey('的') && this.peek(1).kind === 'ident' &&
            this.peek(2).kind === 'keyword' && this.peek(2).key === '带有') defKind = 'payload';
        } catch (e) {
          if (!(e instanceof YayanError)) throw e;
        }
        this.lexer.resetTo(first);
        if (defKind === 'function') {
          body.push(this.parseNaturalFunction());
          continue;
        }
        if (defKind === 'external') syntaxError(first.line, first.column, '实验场暂不支持外部函数声明。', 'Y4001');
        if (defKind === 'record') {
          this.parseRecordDefinition();
          continue;
        }
        if (defKind === 'emptyRecord') {
          this.parseEmptyRecord();
          continue;
        }
        if (defKind === 'map') {
          this.parseMapDefinition();
          continue;
        }
        if (defKind === 'enum') {
          this.parseEnumDefinition();
          continue;
        }
        if (defKind === 'refine') syntaxError(first.line, first.column, '实验场暂不支持细化类型定义。', 'Y4001');
        if (defKind === 'payload') syntaxError(first.line, first.column, '实验场暂不支持带载荷的枚举。', 'Y4001');
      }
      if (this.checkKey('引')) {
        this.parseImport();
        continue;
      }
      const stmt = this.parseStatement();
      if (stmt.kind !== 'Comment') body.push(stmt);
    }
    this.exitScope();
    return {
      kind: 'Program',
      body,
      functions: this.functionOrder.map((f) => f.node),
      records: this.records,
      enums: this.enums,
      maps: this.maps,
      symbols: this.symbols,
      functionMap: this.functions,
      typeOrder: this.typeOrder,
    };
  }

  parseImport() {
    this.next();
    this.lexer.readBookTitle();
    if (this.checkKey('为')) {
      this.next();
      const alias = this.lexer.readName(['。', '；', '，']);
      this.lexer.registerName(alias);
    }
    this.expectPunct('。', '导入语句应以句号结束。');
  }

  // ---- 定义 ----

  parseNaturalFunction() {
    const head = this.peek();
    const name = this.lexer.readName(['函数'], { allowKeyword: true });
    if (name.length === 0) syntaxError(head.line, head.column, '函数定义应写“名称函数接受参数，返回结果”。');
    this.expectKey('函数', '函数定义应写“名称函数接受参数，返回结果”。');
    const params = [];
    if (this.checkKey('接受')) {
      this.next();
      params.push(this.readParam());
      while (this.checkPunct('、')) {
        this.next();
        params.push(this.readParam());
      }
      if (this.checkPunct('，')) this.next();
    } else if (this.checkKey('如下')) {
      this.next();
    }
    return this.parseFunctionDeclaration(name, params, head);
  }

  readParam() {
    const tok = this.peek();
    const param = { name: '', type: null, line: tok.line, column: tok.column, symbol: null };
    param.name = this.lexer.readName(['：', '、', '，']);
    if (this.lexer.hasParenTypeAnnotation()) param.type = this.lexer.readParenTypeAnnotation();
    return param;
  }

  parseFunctionDeclaration(name, params, head) {
    const symbolId = this.registerFunction(name, params.length, head.line, head.column);
    this.enterScope();
    const paramSymbols = [];
    for (const p of params) {
      p.symbol = this.declareVar(p.name, p.type, head.line, head.column, '参数');
      paramSymbols.push(p.symbol);
    }
    this.funcDepth++;
    const body = this.readFunctionBody();
    this.funcDepth--;
    this.exitScope();
    const fn = {
      kind: 'FunctionDef', name, params, paramSymbols, body,
      line: head.line, column: head.column, symbol: symbolId,
    };
    const sig = this.functions.get(name);
    sig.node = fn;
    sig.params = params;
    sig.defined = true;
    this.functionOrder.push({ name, node: fn });
    return fn;
  }

  readFunctionBody() {
    if (this.checkPunct('：')) {
      this.next();
      return this.parseBlock(false);
    }
    if (this.checkKey('返回')) {
      return { kind: 'Block', body: [this.parseReturn()] };
    }
    const w = this.peek();
    syntaxError(w.line, w.column, '函数体应以“返回”或“：”开始。');
    return null;
  }

  defineRecord(head, name, fields) {
    if (isBuiltinTypeName(name)) nameError(head.line, head.column, `记录类型名“${name}”与内置类型冲突。`);
    if (this.records.has(name)) nameError(head.line, head.column, `记录类型“${name}”已定义。`);
    if (this.maps.has(name) || this.enums.has(name)) nameError(head.line, head.column, `类型“${name}”已定义。`);
    this.records.set(name, { name, fields, line: head.line, column: head.column });
    this.typeOrder.push({ kind: 'record', name });
  }

  parseRecordDefinition() {
    const head = this.peek();
    const name = this.lexer.readName(['由', '有']);
    const hasForm = this.checkKey('有');
    this.next();
    if (this.checkKey('组成') || this.checkPunct('。')) {
      const w = this.peek();
      syntaxError(w.line, w.column, '记录类型应至少有一个字段；空记录请写“名称没有字段。”');
    }
    const fields = [];
    for (;;) {
      const fieldTok = this.peek();
      const field = this.lexer.readName(['（', '组成']);
      if (field.length === 0) syntaxError(fieldTok.line, fieldTok.column, '记录字段缺少名称。');
      if (fields.some((f) => f.name === field)) {
        nameError(fieldTok.line, fieldTok.column, `记录字段“${field}”重复定义。`);
      }
      if (!this.lexer.hasParenTypeAnnotation()) {
        syntaxError(fieldTok.line, fieldTok.column, '记录字段名之后应写类型标注。');
      }
      const type = this.lexer.readParenTypeAnnotation();
      fields.push({ name: field, type, line: fieldTok.line, column: fieldTok.column });
      if (this.checkPunct('、')) {
        this.next();
        continue;
      }
      if (this.checkPunct('，')) syntaxError(this.peek().line, this.peek().column, '记录字段之间应以“、”分隔。');
      break;
    }
    if (!hasForm) this.expectKey('组成', '记录字段之后应写“组成”。');
    this.expectPunct('。', '记录类型定义应以句号结束。');
    this.defineRecord(head, name, fields);
  }

  parseEmptyRecord() {
    const head = this.peek();
    const name = this.lexer.readName(['没有字段']);
    this.expectKey('没有字段', '空记录定义应写“名称没有字段。”');
    this.expectPunct('。', '记录类型定义应以句号结束。');
    this.defineRecord(head, name, []);
  }

  parseEnumDefinition() {
    const head = this.peek();
    const name = this.lexer.readName(['分为']);
    this.expectKey('分为', '枚举定义应写“名称分为案例……”。');
    if (this.checkPunct('。')) syntaxError(head.line, head.column, '枚举类型应至少有一个案例。');
    const cases = [];
    for (;;) {
      const caseTok = this.peek();
      const c = this.lexer.readName(['、', '，', '。', '；']);
      if (c.length === 0) syntaxError(caseTok.line, caseTok.column, '枚举案例缺少名称。');
      if (cases.includes(c)) nameError(caseTok.line, caseTok.column, `枚举案例“${c}”重复定义。`);
      cases.push(c);
      if (this.checkPunct('、')) {
        this.next();
        continue;
      }
      if (this.checkPunct('，')) syntaxError(this.peek().line, this.peek().column, '枚举案例之间应以“、”分隔。');
      break;
    }
    if (this.checkPunct('；')) syntaxError(this.peek().line, this.peek().column, '实验场暂不支持带载荷的枚举。', 'Y4001');
    this.expectPunct('。', '枚举类型定义应以句号结束。');
    if (isBuiltinTypeName(name)) nameError(head.line, head.column, `枚举类型名“${name}”与内置类型冲突。`);
    if (this.records.has(name) || this.maps.has(name) || this.enums.has(name)) {
      nameError(head.line, head.column, `类型“${name}”已定义。`);
    }
    this.enums.set(name, { name, cases, line: head.line, column: head.column });
    this.typeOrder.push({ kind: 'enum', name });
  }

  readNaturalType() {
    const w = this.peek();
    if (w.kind !== 'ident' && w.kind !== 'keyword') syntaxError(w.line, w.column, '此处应写类型名。');
    const first = this.next();
    if (first.text === '真' && this.peek().text === '伪' && this.peek().start === first.start + first.text.length) {
      this.next();
      return '真伪';
    }
    return first.text;
  }

  parseMapDefinition() {
    const head = this.peek();
    const name = this.lexer.readName(['将', '的']);
    let keyType;
    let valueType;
    if (this.checkKey('的')) {
      this.next();
      if (!(this.peek().kind === 'ident' && this.peek().text === '键')) {
        syntaxError(this.peek().line, this.peek().column, '映射定义应写“名称的键是键类型，值是值类型”。');
      }
      this.next();
      this.expectKey('是', '映射定义应写“名称的键是键类型，值是值类型”。');
      keyType = this.readNaturalType();
      this.expectPunct('，', '映射定义应以逗号写出值的类型。');
      if (!(this.peek().kind === 'ident' && this.peek().text === '值')) {
        syntaxError(this.peek().line, this.peek().column, '映射定义应写“名称的键是键类型，值是值类型”。');
      }
      this.next();
      this.expectKey('是', '映射定义应写“名称的键是键类型，值是值类型”。');
      valueType = this.readNaturalType();
      this.expectPunct('。', '映射类型定义应以句号结束。');
    } else {
      this.expectKey('将', '映射定义应写“名称将键类型映射到值类型”。');
      keyType = this.readNaturalType();
      this.expectKey('映射到', '映射定义应写“将键类型映射到值类型”。');
      valueType = this.readNaturalType();
      this.expectPunct('。', '映射类型定义应以句号结束。');
    }
    if (isBuiltinTypeName(name)) nameError(head.line, head.column, `映射类型名“${name}”与内置类型冲突。`);
    if (this.records.has(name) || this.maps.has(name) || this.enums.has(name)) {
      nameError(head.line, head.column, `类型“${name}”已定义。`);
    }
    this.maps.set(name, { name, keyType, valueType, line: head.line, column: head.column });
    this.typeOrder.push({ kind: 'map', name });
  }

  // ---- 语句组与语句 ----

  parseBlock(allowSemicolonElse = false) {
    this.enterScope();
    const stmts = [];
    let closed = false;
    while (!this.atEof() && !this.checkKey('否则')) {
      const stmt = this.parseStatement();
      stmts.push(stmt);
      if (this.isBlockStmt(stmt)) {
        if (this.isGroupEnd(this.peek())) {
          this.next();
          closed = true;
          break;
        }
        if (this.checkPunct('；') && allowSemicolonElse && this.peek(1).text === '否则') {
          this.next();
          closed = true;
          break;
        }
        if (this.checkPunct('；') || this.checkPunct('，')) {
          this.next();
          continue;
        }
        if (this.checkKey('否则')) {
          const w = this.peek();
          syntaxError(w.line, w.column, '分支之后应写句号或分号收束。');
        }
        if (this.atEof()) {
          const w = this.peek();
          syntaxError(w.line, w.column, '分支缺少收组标点。');
        }
        continue;
      }
      if (this.lastEnd === '；' || this.lastEnd === '，') continue;
      if (this.lastEnd === '。' || this.lastEnd === '？' || this.lastEnd === '！') {
        closed = true;
        break;
      }
      const w = this.peek();
      syntaxError(w.line, w.column, '分支缺少收组标点。');
    }
    if (!closed) {
      if (allowSemicolonElse && this.checkKey('否则') && this.lastEnd === '；') {
        closed = true;
      } else {
        const w = this.peek();
        syntaxError(w.line, w.column, '分支应以句号或分号收束。');
      }
    }
    this.exitScope();
    return { kind: 'Block', body: stmts };
  }

  isBlockStmt(stmt) {
    return stmt.kind === 'If' || stmt.kind === 'While' || stmt.kind === 'ForEach';
  }

  parseSingleBranch() {
    this.enterScope();
    const stmt = this.parseStatement();
    this.exitScope();
    return { kind: 'Block', body: [stmt] };
  }

  readBody(hasComma, hint) {
    if (this.checkPunct('：')) {
      this.next();
      return this.parseBlock(true);
    }
    if (hasComma) return this.parseSingleBranch();
    const w = this.peek();
    syntaxError(w.line, w.column, hint);
    return null;
  }

  parseStatement() {
    while (this.peek().text === '并且' || this.peek().text === '而且') {
      this.next();
      if (this.checkPunct('，')) this.next();
    }
    this.skipConnectives();
    const w = this.peek();
    if (w.kind === 'ident' && CONNECTIVE_SET.has(w.text)) {
      syntaxError(w.line, w.column, `篇章连接词“${w.text}”之后应写逗号。`);
    }
    return this.parseChineseStatement();
  }

  parseChineseStatement() {
    const w = this.peek();
    if (w.kind === 'string' && !this.isAddStatement()) return this.parseComment();
    if (w.kind === 'ident') {
      if (this.isFieldStateStmt()) return this.parseFieldState();
      if (this.isShortFieldStateStmt()) return this.parseShortFieldState();
      if (this.isMapStateStmt()) return this.parseMapState();
      if (this.isIndexStateStmt()) return this.parseIndexState();
    }
    const stateKind = this.detectStateKind();
    if (stateKind) return this.parseStateStatement(stateKind);
    if (this.isAddStatement()) return this.parseAddStatement();
    if (w.kind === 'keyword') {
      switch (w.key) {
        case '输出': return this.parseOutput();
        case '如果': return this.parseIf();
        case '当': return this.parseWhile();
        case '对于': return this.parseFor();
        case '返回': return this.parseReturn();
        case '跳出': return this.parseBreak();
        case '继续': return this.parseContinue();
        case '以':
        case '求':
        case '表':
          return this.parseExprStatement();
        case '引':
          syntaxError(w.line, w.column, '“引”只能位于顶层。');
          break;
        default:
          syntaxError(w.line, w.column, `语句不能以“${w.text}”开头。`);
      }
    }
    if (w.kind === 'ident' && this.isVerbObjectStmt()) return this.parseVerbObject();
    if (w.kind === 'ident' || w.kind === 'number') return this.parseExprStatement();
    syntaxError(w.line, w.column, `语句不能以“${w.text}”开头。`);
    return null;
  }

  quoteEndsSentence(text, first) {
    if (!(text.length > 1 && /[。？！]$/.test(text))) return false;
    if (this.isGroupEnd(first)) {
      syntaxError(first.line, first.column, '引语已在引号内收句，引号外不应再写句末点号。');
    }
    if (first.kind === 'punct' && (first.text === '，' || first.text === '；')) {
      this.next();
      this.lastEnd = first.text;
    } else {
      this.lastEnd = text.slice(-1);
    }
    return true;
  }

  parseComment() {
    const w = this.next();
    if (this.quoteEndsSentence(w.text, this.peek())) {
      return { kind: 'Comment', line: w.line, column: w.column };
    }
    if (this.isGroupEnd(this.peek())) {
      const p = this.peek();
      syntaxError(p.line, p.column, '注释句的句末点号应写在引号之内。');
    }
    this.endStatement();
    return { kind: 'Comment', line: w.line, column: w.column };
  }

  detectStateKind() {
    const first = this.peek();
    let name;
    try {
      name = this.lexer.readName(['（', '为', '变为', '增加', '加上', '追加', '末尾']);
    } catch {
      this.lexer.resetTo(first);
      return '';
    }
    if (name.length > 0 && this.lexer.hasParenTypeAnnotation()) this.lexer.readParenTypeAnnotation();
    let kind = '';
    if (this.checkKey('为')) kind = '为';
    else if (this.checkKey('变为')) kind = '变为';
    this.lexer.resetTo(first);
    return kind;
  }

  parseStateStatement(kind) {
    const head = this.peek();
    const nameLine = head.line;
    const nameCol = head.column;
    const name = this.lexer.readName(['（', kind]);
    let type = null;
    if (this.lexer.hasParenTypeAnnotation()) type = this.lexer.readParenTypeAnnotation();
    this.expectKey(kind, `说明句应写“${kind}”。`);
    if (kind === '变为') {
      if (type) syntaxError(head.line, head.column, '“变为”句不能写类型标注。');
      const sym = this.lookup(name);
      const targetType = sym && sym.type ? sym.type : null;
      const value = targetType ? this.parseExpectedExpr(targetType) : this.parseExpr();
      this.endStatement();
      if (!sym) nameError(nameLine, nameCol, `未定义的名称“${name}”。`);
      return { kind: 'Assign', name, symbol: sym, value, line: head.line, column: head.column };
    }
    if (!type && this.checkKey('表') && this.isDeclEnd(this.peek(1))) {
      this.next();
      this.endStatement();
      const sym = this.declareVar(name, '表', nameLine, nameCol);
      return { kind: 'Decl', name, type: '表', init: null, symbol: sym, line: head.line, column: head.column };
    }
    if (!type && this.checkKey('空') && this.isDeclEnd(this.peek(1))) {
      this.next();
      this.endStatement();
      const sym = this.declareVar(name, '空', nameLine, nameCol);
      return { kind: 'Decl', name, type: '空', init: null, symbol: sym, line: head.line, column: head.column };
    }
    const value = type ? this.parseExpectedExpr(type) : this.parseExpr();
    this.endStatement();
    const existing = this.lookup(name);
    if (!existing) {
      const sym = this.declareVar(name, type, nameLine, nameCol);
      const init = value.kind === 'Null' && type !== '表' ? null : value;
      return { kind: 'Decl', name, type, init, symbol: sym, line: head.line, column: head.column };
    }
    if (type) this.declareVar(name, type, nameLine, nameCol);
    nameError(nameLine, nameCol, `名称“${name}”已经存在；改写状态请用“变为”。`);
    return null;
  }

  // ---- 字段、映射、序号状态句与增加句 ----

  isFieldStateStmt() {
    return this.checkKey('的', 1) && this.checkKey('字段', 2) && this.peek(3).kind === 'string' &&
      this.checkKey('变为', 4);
  }

  parseFieldState() {
    const head = this.peek();
    const mainName = this.lexer.readName(['的']);
    this.expectKey('的', '字段状态句应写“甲的字段“名称”变为值。”');
    this.expectKey('字段', '字段状态句应写“甲的字段“名称”变为值。”');
    const fieldTok = this.peek();
    if (fieldTok.kind !== 'string') syntaxError(fieldTok.line, fieldTok.column, '“字段”之后应写字段名的字符串。');
    this.next();
    this.expectKey('变为', '字段状态句应写“甲的字段“名称”变为值。”');
    const value = this.parseExpr();
    this.endStatement();
    const sym = this.lookup(mainName);
    if (!sym) nameError(head.line, head.column, `未定义的名称“${mainName}”。`);
    const obj = { kind: 'Var', name: mainName, symbol: sym, line: head.line, column: head.column };
    const fieldStr = { kind: 'String', value: fieldTok.value, line: fieldTok.line, column: fieldTok.column };
    const call = { kind: 'Call', name: '置字段', args: [obj, fieldStr, value], line: head.line, column: head.column };
    return { kind: 'ExprStmt', expr: call, line: head.line, column: head.column };
  }

  isRecordFieldName(mainName, field) {
    const sym = this.lookup(mainName);
    if (!sym || !sym.type) return false;
    if (this.isKnownFunction(field)) return false;
    const rec = this.records.get(sym.type);
    return !!rec && rec.fields.some((f) => f.name === field);
  }

  isShortFieldStateStmt() {
    if (this.peek().kind !== 'ident' || !this.checkKey('的', 1)) return false;
    if (this.peek(2).kind !== 'ident' || !this.checkKey('变为', 3)) return false;
    return this.isRecordFieldName(this.peek().text, this.peek(2).text);
  }

  parseShortFieldState() {
    const head = this.peek();
    const mainName = this.lexer.readName(['的']);
    this.expectKey('的', '字段状态句应写“甲的纵变为值”。');
    const fieldTok = this.peek();
    this.next();
    this.expectKey('变为', '字段状态句应写“甲的纵变为值”。');
    const value = this.parseExpr();
    this.endStatement();
    const sym = this.lookup(mainName);
    if (!sym) nameError(head.line, head.column, `未定义的名称“${mainName}”。`);
    const obj = { kind: 'Var', name: mainName, symbol: sym, line: head.line, column: head.column };
    const fieldStr = { kind: 'String', value: fieldTok.text, line: fieldTok.line, column: fieldTok.column };
    const call = { kind: 'Call', name: '置字段', args: [obj, fieldStr, value], line: head.line, column: head.column };
    return { kind: 'ExprStmt', expr: call, line: head.line, column: head.column };
  }

  isMapStateStmt() {
    return this.checkKey('的', 1) && this.peek(2).kind === 'string' && this.checkKey('变为', 3);
  }

  parseMapState() {
    const head = this.peek();
    const mainName = this.lexer.readName(['的']);
    this.expectKey('的', '映射状态句应写“甲的“键”变为值。”');
    const keyTok = this.peek();
    if (keyTok.kind !== 'string') syntaxError(keyTok.line, keyTok.column, '“的”之后应写映射键的字符串。');
    this.next();
    this.expectKey('变为', '映射状态句应写“甲的“键”变为值。”');
    const value = this.parseExpr();
    this.endStatement();
    const sym = this.lookup(mainName);
    if (!sym) nameError(head.line, head.column, `未定义的名称“${mainName}”。`);
    const obj = { kind: 'Var', name: mainName, symbol: sym, line: head.line, column: head.column };
    const keyStr = { kind: 'String', value: keyTok.value, line: keyTok.line, column: keyTok.column };
    const call = { kind: 'Call', name: '置映射', args: [obj, keyStr, value], line: head.line, column: head.column };
    return { kind: 'ExprStmt', expr: call, line: head.line, column: head.column };
  }

  isIndexStateStmt() {
    const first = this.peek();
    if (first.kind !== 'ident') return false;
    let result = false;
    try {
      const name = this.lexer.readName(['的']);
      if (name.length > 0 && this.checkKey('的')) {
        this.next();
        if (this.lexer.readName(['项'], { stopAtDigit: true }) === '第' && this.peek().kind === 'number') {
          this.next();
          if (this.peek().kind === 'ident' && this.peek().text === '项') {
            const next = this.peek(1);
            result = next.kind === 'keyword' && next.key === '变为';
          }
        }
      }
    } catch (e) {
      if (!(e instanceof YayanError)) throw e;
      result = false;
    }
    this.lexer.resetTo(first);
    return result;
  }

  parseIndexState() {
    const head = this.peek();
    const targetName = this.lexer.readName(['的']);
    this.expectKey('的', '序号状态句应写“数列的第一项变为值”。');
    const first = this.lexer.readName(['项'], { stopAtDigit: true });
    if (first !== '第') syntaxError(head.line, head.column, '序号状态句应写“数列的第一项变为值”。');
    const indexTok = this.peek();
    if (indexTok.kind !== 'number') syntaxError(indexTok.line, indexTok.column, '“第”之后应写序号。');
    this.next();
    const itemTok = this.peek();
    if (itemTok.kind !== 'ident' || itemTok.text !== '项') {
      syntaxError(itemTok.line, itemTok.column, '序号之后应写“项”。');
    }
    this.next();
    this.expectKey('变为', '序号状态句应写“数列的第一项变为值”。');
    const value = this.parseExpr();
    this.endStatement();
    const sym = this.lookup(targetName);
    if (!sym) nameError(head.line, head.column, `未定义的名称“${targetName}”。`);
    const obj = { kind: 'Var', name: targetName, symbol: sym, line: head.line, column: head.column };
    const idx = { kind: 'Number', value: indexTok.value, isInt: indexTok.isInt, line: indexTok.line, column: indexTok.column };
    const call = { kind: 'Call', name: '置项', args: [obj, idx, value], line: head.line, column: head.column };
    return { kind: 'ExprStmt', expr: call, line: head.line, column: head.column };
  }

  isAddWord() {
    return this.checkKey('增加') || this.checkKey('追加') ||
      (this.peek().kind === 'keyword' && this.peek().text === '加上');
  }

  isAddStatement() {
    const first = this.peek();
    if (first.kind === 'keyword' || first.kind === 'punct' || first.kind === 'string') return false;
    let result = false;
    try {
      this.lexer.readName(['末尾', '增加', '加上', '追加', '。', '；', '？', '！', '，']);
      if (this.checkKey('末尾')) {
        this.next();
        result = this.isAddWord();
      } else {
        result = this.isAddWord();
      }
    } catch (e) {
      if (!(e instanceof YayanError)) throw e;
      result = false;
    }
    this.lexer.resetTo(first);
    return result;
  }

  parseAddStatement() {
    const head = this.peek();
    const targetTok = this.peek();
    const targetName = this.lexer.readName(['末尾', '增加', '加上', '追加', '。', '；', '？', '！', '，']);
    const sym = this.lookup(targetName);
    if (!sym) nameError(targetTok.line, targetTok.column, `未定义的名称“${targetName}”。`);
    if (this.checkKey('末尾')) this.next();
    const word = this.peek();
    if (!this.isAddWord()) {
      syntaxError(word.line, word.column, '增加句应写“增加”“加上”或“追加”，例如“总和增加序”、“数列追加二”。');
    }
    this.next();
    const value = this.parseExpr();
    this.endStatement();
    const op = word.text === '追加' ? '追加' : '加入';
    const target = { kind: 'Var', name: targetName, symbol: sym, line: targetTok.line, column: targetTok.column };
    const joined = { kind: 'Binary', op, left: target, right: value, line: head.line, column: head.column };
    return { kind: 'AddAssign', name: targetName, symbol: sym, value: joined, line: head.line, column: head.column };
  }

  // ---- 输出、条件、循环、返回 ----

  parseOutput() {
    const head = this.next();
    const args = [];
    if (this.isStmtEnd(this.peek())) {
      this.endStatement();
      return { kind: 'Output', args, line: head.line, column: head.column };
    }
    let arg = this.parseExpr();
    args.push(arg);
    while (this.checkPunct('、')) {
      this.next();
      arg = this.parseExpr();
      args.push(arg);
    }
    if (this.checkPunct('，') && !this.isStmtSepComma()) {
      const w = this.peek();
      syntaxError(w.line, w.column, '输出实参之间应以“、”分隔，逗号只分隔语句。');
    }
    if (arg.kind === 'String' && this.quoteEndsSentence(arg.value, this.peek())) {
      return { kind: 'Output', args, line: head.line, column: head.column };
    }
    this.endStatement();
    return { kind: 'Output', args, line: head.line, column: head.column };
  }

  parseIf() {
    const head = this.next();
    const oldForbid = this.forbidTypeHead;
    this.forbidTypeHead = true;
    const cond = this.parseExpr();
    this.forbidTypeHead = oldForbid;
    let hasComma = false;
    if (this.checkPunct('，')) {
      this.next();
      hasComma = true;
    }
    if (this.checkKey('则')) this.next();
    const node = { kind: 'If', cond, then: null, else: null, line: head.line, column: head.column };
    node.then = this.readBody(hasComma, '条件之后应写冒号引出语句组，或用逗号直接引出单条语句。');
    if (this.checkKey('否则')) {
      this.next();
      if (this.checkPunct('，')) {
        this.next();
        node.else = this.parseSingleBranch();
      } else if (this.checkKey('如果')) {
        node.else = this.parseSingleBranch();
      } else {
        if (this.checkPunct('：')) this.next();
        node.else = this.parseBlock(true);
      }
    }
    return node;
  }

  parseWhile() {
    const head = this.next();
    const oldForbid = this.forbidTypeHead;
    this.forbidTypeHead = true;
    const cond = this.parseExpr();
    this.forbidTypeHead = oldForbid;
    if (this.checkKey('时')) this.next();
    let hasComma = false;
    if (this.checkPunct('，')) {
      this.next();
      hasComma = true;
    }
    if (this.checkKey('重复')) this.next();
    this.loopDepth++;
    const body = this.readBody(hasComma, '循环条件之后应写冒号引出循环体，或用逗号直接引出单条语句。');
    this.loopDepth--;
    return { kind: 'While', cond, body, line: head.line, column: head.column };
  }

  parseFor() {
    const head = this.next();
    if (this.checkKey('从')) {
      this.next();
      const start = this.parseExpr();
      this.expectKey('到', '计数循环应写“到”。');
      const oldStop = this.stopSuffix;
      this.stopSuffix = true;
      const end = this.parseExpr();
      this.stopSuffix = oldStop;
      this.expectKey('的', '范围之后应写“的每一个”。');
      this.expectKey('每一个', '范围之后应写“的每一个”。');
      const nameTok = this.peek();
      const name = this.lexer.readName(['：', '，']);
      let hasComma = false;
      if (this.checkPunct('，')) {
        this.next();
        hasComma = true;
      }
      if (this.checkKey('每次')) this.next();
      this.enterScope();
      const sym = this.declareVar(name, '数值', nameTok.line, nameTok.column, '循环变量');
      this.loopDepth++;
      const body = this.readBody(hasComma, '计数循环应以冒号引出循环体，或用逗号直接引出单条语句。');
      this.loopDepth--;
      this.exitScope();
      return {
        kind: 'ForRange', name, symbol: sym, start, end, body, line: head.line, column: head.column,
      };
    }
    const iterable = this.parseExpr();
    this.expectKey('中的', '遍历语句应写“中的每一个”。');
    this.expectKey('每一个', '遍历语句应写“中的每一个”。');
    const nameTok = this.peek();
    const name = this.lexer.readName(['：', '，']);
    let hasComma = false;
    if (this.checkPunct('，')) {
      this.next();
      hasComma = true;
    }
    this.enterScope();
    const sym = this.declareVar(name, null, nameTok.line, nameTok.column, '循环变量');
    this.loopDepth++;
    const body = this.readBody(hasComma, '遍历语句应以冒号引出循环体，或用逗号直接引出单条语句。');
    this.loopDepth--;
    this.exitScope();
    return {
      kind: 'ForEach', name, symbol: sym, iterable, body, line: head.line, column: head.column,
    };
  }

  parseReturn() {
    const head = this.next();
    if (this.funcDepth === 0) syntaxError(head.line, head.column, '返回语句只能出现在函数体内。');
    const value = this.parseExpr();
    this.endStatement();
    return { kind: 'Return', value, line: head.line, column: head.column };
  }

  parseBreak() {
    const head = this.next();
    if (this.loopDepth === 0) syntaxError(head.line, head.column, '“跳出”只能出现在循环体内。');
    this.endStatement();
    return { kind: 'Break', line: head.line, column: head.column };
  }

  parseContinue() {
    const head = this.next();
    if (this.loopDepth === 0) syntaxError(head.line, head.column, '“继续”只能出现在循环体内。');
    this.endStatement();
    return { kind: 'Continue', line: head.line, column: head.column };
  }

  // ---- 表达式语句、动宾句、工具句、求值句 ----

  parseExprStatement() {
    const expr = this.parseExpr();
    return this.finishValueStatement(expr);
  }

  finishValueStatement(expr) {
    if (this.checkPunct('，') && this.peek(1).kind === 'keyword' && this.peek(1).key === '记作') this.next();
    if (this.checkKey('记作')) {
      this.next();
      const nameTok = this.peek();
      const name = this.lexer.readName(['：', '。', '；', '？', '！']);
      let type = null;
      if (this.lexer.hasParenTypeAnnotation()) type = this.lexer.readParenTypeAnnotation();
      this.endStatement();
      const sym = this.declareVar(name, type, nameTok.line, nameTok.column);
      return {
        kind: 'Decl', name, type, init: expr, symbol: sym, line: expr.line, column: expr.column,
      };
    }
    this.endStatement();
    return { kind: 'ExprStmt', expr, line: expr.line, column: expr.column };
  }

  canStartObject(w) {
    if (w.kind === 'ident' || w.kind === 'number' || w.kind === 'string') return true;
    if (w.kind !== 'keyword') return false;
    return ['以', '求', '表', '记录', '映射', '枚举', '真', '假', '空', '负'].includes(w.key);
  }

  isVerbObjectStmt() {
    const first = this.peek();
    const firstOk = first.kind === 'ident' ||
      (first.kind === 'keyword' && this.peek(1).kind === 'punct' && this.peek(1).text === '·');
    if (!firstOk) return false;
    let n = 1;
    while (this.peek(n).kind === 'punct' && this.peek(n).text === '·' &&
      (this.peek(n + 1).kind === 'ident' || this.peek(n + 1).kind === 'keyword')) n += 2;
    if (!this.canStartObject(this.peek(n))) return false;
    let name = first.text;
    for (let i = 1; i < n; i += 2) name += `·${this.peek(i + 1).text}`;
    return this.isCallablePredicate(name);
  }

  parseVerbObject() {
    const head = this.peek();
    const name = this.readFunctionName('动宾句应写谓语函数名。');
    const args = [this.parseExpr()];
    while (this.checkPunct('、') || this.checkKey('和')) {
      this.next();
      args.push(this.parseExpr());
    }
    const ref = this.resolveFunction(name, head.line, head.column);
    this.checkArgs(name, ref, args.length, head.line, head.column);
    const call = { kind: 'Call', name, ref, args, line: head.line, column: head.column };
    return this.finishValueStatement(call);
  }

  readFunctionName(missingMessage) {
    const first = this.peek();
    const firstOk = first.kind === 'ident' ||
      (first.kind === 'keyword' && this.peek(1).kind === 'punct' && this.peek(1).text === '·');
    if (!firstOk) syntaxError(first.line, first.column, missingMessage);
    let name = this.next().text;
    while (this.checkPunct('·')) {
      const dot = this.next();
      const after = this.peek();
      const afterIsLast = !(this.peek(1).kind === 'punct' && this.peek(1).text === '·');
      const afterOk = after.kind === 'ident' || (after.kind === 'keyword' && !afterIsLast);
      if (!afterOk) syntaxError(dot.line, dot.column, '“·”之后应写名称。');
      name += `·${this.next().text}`;
    }
    return name;
  }

  parseZeroArgCall(name, posToken) {
    const ref = this.resolveFunction(name, posToken.line, posToken.column);
    this.checkArgs(name, ref, 0, posToken.line, posToken.column);
    return { kind: 'Call', name, ref, args: [], line: posToken.line, column: posToken.column };
  }

  parseSeekCall() {
    const head = this.next();
    const oldStop = this.stopSuffix;
    this.stopSuffix = true;
    const args = [];
    try {
      for (;;) {
        args.push(this.parseExpr());
        const nextTok = this.peek(1);
        if ((this.checkKey('的') || this.checkKey('和') || this.checkPunct('、')) &&
          nextTok.kind === 'ident' && this.isKnownFunction(nextTok.text)) {
          break;
        }
        if (this.checkKey('和') || this.checkPunct('、')) {
          this.next();
          continue;
        }
        break;
      }
    } finally {
      this.stopSuffix = oldStop;
    }
    if (this.checkKey('的') || this.checkKey('和') || this.checkPunct('、')) this.next();
    const pos = this.peek();
    if (pos.kind !== 'ident') {
      syntaxError(head.line, head.column, '“求”之后应写受事和谓语函数名，例如“求五的平方”；零参数函数直接写函数名。');
    }
    const name = this.readFunctionName('“求”之后应为函数名。');
    const ref = this.resolveFunction(name, pos.line, pos.column);
    this.checkArgs(name, ref, args.length, pos.line, pos.column);
    return { kind: 'Call', name, ref, args, line: head.line, column: head.column };
  }

  parseToolCall() {
    const head = this.next();
    const intro = head.text;
    if (this.checkKey('求')) {
      const w = this.peek();
      syntaxError(w.line, w.column, `“${intro}”字句应先写受事，再写谓语函数名。`);
    }
    const args = [this.parseExpr()];
    while (this.checkPunct('、') || this.checkKey('和')) {
      this.next();
      args.push(this.parseExpr());
    }
    if (this.checkPunct('，')) this.next();
    if (this.checkKey('求')) this.next();
    const pos = this.peek();
    const name = this.readFunctionName(`“${intro}”字句应在受事之后写谓语函数名。`);
    const ref = this.resolveFunction(name, pos.line, pos.column);
    const expected = ref.kind === 'user' ? ref.sig.argc
      : (ref.kind === 'stdlib' ? STDLIB_ARITY[ref.name] : -1);
    while (expected > args.length) {
      if (this.checkPunct('、')) this.next();
      else if (this.checkPunct('，')) {
        const w = this.peek();
        syntaxError(w.line, w.column, '补充实参应以“、”分隔。');
      }
      args.push(this.parseExpr());
    }
    this.checkArgs(name, ref, args.length, pos.line, pos.column);
    return { kind: 'Call', name, ref, args, line: head.line, column: head.column };
  }

  // ---- 表达式 ----

  parseExpr() {
    return this.parseOr();
  }

  parseExpectedExpr(type) {
    const old = this.expectedType;
    this.expectedType = type;
    try {
      return this.parseExpr();
    } finally {
      this.expectedType = old;
    }
  }

  parseOr() {
    if (this.checkKey('不但')) this.next();
    if (this.checkKey('要么')) {
      const head = this.next();
      const left = this.parseAnd();
      this.expectKey('要么', '“要么”应与后一个“要么”配对，例如“要么甲要么乙”。');
      const right = this.parseAnd();
      return { kind: 'Binary', op: '异或', left, right, line: head.line, column: head.column };
    }
    let left = this.parseAnd();
    while (this.checkKey('或')) {
      const op = this.next();
      const right = this.parseAnd();
      left = { kind: 'Binary', op: '或', left, right, line: op.line, column: op.column };
    }
    return left;
  }

  parseAnd() {
    let left = this.parseBelongs();
    while (this.checkKey('且') || this.peek().text === '并且' || this.peek().text === '而且') {
      const op = this.next();
      const right = this.parseBelongs();
      left = { kind: 'Binary', op: '且', left, right, line: op.line, column: op.column };
    }
    return left;
  }

  parseBelongs() {
    const left = this.parseIs();
    if (!this.checkKey('属于')) return left;
    const op = this.next();
    if (this.isStmtEnd(this.peek()) || this.checkPunct('，') || this.checkPunct('；') ||
      this.checkPunct('：') || this.checkPunct('）')) {
      syntaxError(op.line, op.column, '“属于”之后应写出至少一个候选值。');
    }
    let result = {
      kind: 'Binary', op: '等于', left, right: this.parseCompare(), line: op.line, column: op.column,
    };
    while (this.checkPunct('、') || this.checkKey('和')) {
      this.next();
      const eq = {
        kind: 'Binary', op: '等于', left, right: this.parseCompare(), line: op.line, column: op.column,
      };
      result = { kind: 'Binary', op: '或', left: result, right: eq, line: op.line, column: op.column };
    }
    return result;
  }

  probeTypeKey() {
    const first = this.peek();
    if (first.kind !== 'ident') return null;
    let n = 1;
    while (this.peek(n).kind === 'punct' && this.peek(n).text === '·' &&
      (this.peek(n + 1).kind === 'ident' || this.peek(n + 1).kind === 'keyword')) n += 2;
    let name = first.text;
    for (let i = 1; i < n; i += 2) name += `·${this.peek(i + 1).text}`;
    return this.resolveTypeKey(name);
  }

  skipTypeName() {
    for (;;) {
      this.next();
      if (!(this.checkPunct('·') && (this.peek(1).kind === 'ident' || this.peek(1).kind === 'keyword'))) break;
      this.next();
    }
  }

  parseIs() {
    let left = this.parseCompare();
    while (this.checkKey('是') || this.checkKey('不是')) {
      const op = this.next();
      const typeKey = this.probeTypeKey();
      if (typeKey) {
        this.skipTypeName();
        left = {
          kind: 'TypeTest', expr: left, typeName: typeKey, negated: op.key === '不是',
          line: op.line, column: op.column,
        };
        continue;
      }
      const right = this.parseCompare();
      left = {
        kind: 'Binary', op: op.key === '是' ? '等于' : '不等于', left, right, line: op.line, column: op.column,
      };
    }
    return left;
  }

  parseCompare() {
    let left = this.parseBitOr();
    for (;;) {
      if (this.peek().kind === 'keyword' && COMPARE_KEYS.has(this.peek().key)) {
        const op = this.next();
        const right = this.parseBitOr();
        left = { kind: 'Binary', op: op.key, left, right, line: op.line, column: op.column };
        continue;
      }
      if (this.checkKey('比')) {
        const op = this.next();
        const right = this.parseBitOr();
        const tail = this.peek();
        if (tail.kind === 'ident' && (tail.text === '大' || tail.text === '小')) {
          this.next();
          left = {
            kind: 'Binary', op: tail.text === '大' ? '大于' : '小于', left, right,
            line: op.line, column: op.column,
          };
          continue;
        }
        syntaxError(tail.line, tail.column, '“比”字句应以“大”或“小”收尾。');
      }
      if (this.checkKey('不') && this.peek(1).kind === 'keyword' && this.peek(1).key === '比') {
        const op = this.next();
        this.next();
        const right = this.parseBitOr();
        const tail = this.peek();
        if (tail.kind === 'ident' && (tail.text === '大' || tail.text === '小')) {
          this.next();
          const inner = {
            kind: 'Binary', op: tail.text === '大' ? '大于' : '小于', left, right,
            line: op.line, column: op.column,
          };
          left = { kind: 'Unary', op: '非', operand: inner, line: op.line, column: op.column };
          continue;
        }
        syntaxError(tail.line, tail.column, '“不比”句应以“大”或“小”收尾。');
      }
      break;
    }
    return left;
  }

  parseBitOr() {
    let left = this.parseBitXor();
    while (this.checkKey('按位或')) {
      const op = this.next();
      const right = this.parseBitXor();
      left = { kind: 'Binary', op: '按位或', left, right, line: op.line, column: op.column };
    }
    return left;
  }

  parseBitXor() {
    let left = this.parseBitAnd();
    while (this.checkKey('按位异或')) {
      const op = this.next();
      const right = this.parseBitAnd();
      left = { kind: 'Binary', op: '按位异或', left, right, line: op.line, column: op.column };
    }
    return left;
  }

  parseBitAnd() {
    let left = this.parseShift();
    while (this.checkKey('按位与')) {
      const op = this.next();
      const right = this.parseShift();
      left = { kind: 'Binary', op: '按位与', left, right, line: op.line, column: op.column };
    }
    return left;
  }

  parseShift() {
    let left = this.parseAdd();
    while (this.checkKey('左移') || this.checkKey('右移')) {
      const op = this.next();
      const right = this.parseAdd();
      left = { kind: 'Binary', op: op.key, left, right, line: op.line, column: op.column };
    }
    return left;
  }

  parseAdd() {
    let left = this.parseMul();
    while (this.checkKey('加') || this.checkKey('减')) {
      const op = this.next();
      const right = this.parseMul();
      left = { kind: 'Binary', op: op.key, left, right, line: op.line, column: op.column };
    }
    return left;
  }

  parseMul() {
    let left = this.parsePower();
    while (this.checkKey('乘') || this.checkKey('除以') || this.checkKey('除') || this.checkKey('余')) {
      const op = this.next();
      const right = this.parsePower();
      left = { kind: 'Binary', op: op.key, left, right, line: op.line, column: op.column };
    }
    while (this.checkKey('的') && this.peek(1).kind === 'keyword' && this.peek(1).key === '余数') {
      const de = this.peek();
      if (!(left.kind === 'Binary' && (left.op === '除以' || left.op === '除'))) {
        syntaxError(de.line, de.column, '“的余数”之前应写除法，例如“甲除以乙的余数”。');
      }
      this.next();
      const op = this.next();
      left = { kind: 'Binary', op: '余', left: left.left, right: left.right, line: op.line, column: op.column };
    }
    return left;
  }

  parsePower() {
    let left = this.parseUnary();
    while (this.checkKey('幂')) {
      const op = this.next();
      const right = this.parseUnary();
      left = { kind: 'Binary', op: '幂', left, right, line: op.line, column: op.column };
    }
    return left;
  }

  parseUnary() {
    if (this.checkKey('负')) {
      const op = this.next();
      const operand = this.parseUnary();
      return { kind: 'Unary', op: '负', operand, line: op.line, column: op.column };
    }
    return this.parseSuffix();
  }

  probeExponent() {
    let depth = 0;
    for (let i = 1; i < 64; i++) {
      const w = this.peek(i);
      if (w.kind === 'eof') return false;
      if (w.kind === 'punct') {
        if (w.text === '（' || w.text === '［') {
          depth++;
        } else if (w.text === '）' || w.text === '］') {
          if (depth === 0) return false;
          depth--;
        } else if (depth === 0 && ['。', '；', '？', '！', '，', '、'].includes(w.text)) {
          return false;
        }
      }
      if (depth === 0 && w.kind === 'keyword' && w.key === '次方') return true;
    }
    return false;
  }

  parseExponent() {
    const old = this.stopSuffix;
    this.stopSuffix = true;
    try {
      if (this.checkKey('负')) {
        const op = this.next();
        return { kind: 'Unary', op: '负', operand: this.parseExponent(), line: op.line, column: op.column };
      }
      return this.parsePrimary();
    } finally {
      this.stopSuffix = old;
    }
  }

  isRecordField(main, name) {
    if (main.kind !== 'Var' || !main.symbol || !main.symbol.type) return false;
    if (this.isKnownFunction(name)) return false;
    const rec = this.records.get(main.symbol.type);
    return !!rec && rec.fields.some((f) => f.name === name);
  }

  parseSuffix() {
    let main = this.parsePrimary();
    while (!this.stopSuffix) {
      if (this.checkKey('的') && this.peek(1).kind === 'keyword' && this.peek(1).key === '余数') break;
      if (this.checkKey('的') && this.probeExponent()) {
        this.next();
        const exp = this.parseExponent();
        const tok = this.peek();
        this.expectKey('次方', '幂句应写“的……次方”。');
        main = { kind: 'Binary', op: '幂', left: main, right: exp, line: tok.line, column: tok.column };
        continue;
      }
      if (this.checkKey('的') && this.peek(1).kind === 'keyword' && this.peek(1).key === '相反数') {
        this.next();
        const op = this.next();
        main = { kind: 'Unary', op: '负', operand: main, line: op.line, column: op.column };
        continue;
      }
      if (this.checkKey('取反')) {
        const op = this.next();
        main = { kind: 'Unary', op: '取反', operand: main, line: op.line, column: op.column };
        continue;
      }
      if (this.checkKey('不成立')) {
        const op = this.next();
        main = { kind: 'Unary', op: '非', operand: main, line: op.line, column: op.column };
        continue;
      }
      if (this.checkKey('的') && this.peek(1).kind === 'keyword' && this.peek(1).key === '字段') {
        this.next();
        this.next();
        const fld = this.peek();
        if (fld.kind !== 'string') syntaxError(fld.line, fld.column, '“字段”之后应写字段名的字符串。');
        this.next();
        main = {
          kind: 'Call', name: '取字段',
          args: [main, { kind: 'String', value: fld.value, line: fld.line, column: fld.column }],
          line: fld.line, column: fld.column,
        };
        continue;
      }
      if (!this.checkKey('的')) break;
      this.next();
      const pos = this.peek();
      if (pos.kind === 'string') {
        this.next();
        main = {
          kind: 'Call', name: '取映射',
          args: [main, { kind: 'String', value: pos.value, line: pos.line, column: pos.column }],
          line: pos.line, column: pos.column,
        };
        continue;
      }
      const name = this.readFunctionName('“的”之后应为函数名。');
      if (this.isRecordField(main, name)) {
        main = {
          kind: 'Call', name: '取字段',
          args: [main, { kind: 'String', value: name, line: pos.line, column: pos.column }],
          line: pos.line, column: pos.column,
        };
        continue;
      }
      const ref = this.resolveFunction(name, pos.line, pos.column);
      this.checkArgs(name, ref, 1, pos.line, pos.column);
      main = { kind: 'Call', name, ref, args: [main], line: pos.line, column: pos.column };
    }
    return main;
  }

  probeTypeHead() {
    if (this.forbidTypeHead) return null;
    const first = this.peek();
    if (first.kind !== 'ident') return null;
    let n = 1;
    while (this.peek(n).kind === 'punct' && this.peek(n).text === '·' &&
      (this.peek(n + 1).kind === 'ident' || this.peek(n + 1).kind === 'keyword')) n += 2;
    if (!(this.peek(n).kind === 'punct' && this.peek(n).text === '：')) return null;
    let name = first.text;
    for (let i = 1; i < n; i += 2) name += `·${this.peek(i + 1).text}`;
    return this.resolveTypeKey(name);
  }

  tryKnownTypeLiteral(type) {
    if (this.enums.has(type)) {
      const w = this.peek();
      const en = this.enums.get(type);
      if (w.kind !== 'ident' || !en.cases.includes(w.text)) return null;
      const n = {
        kind: 'EnumLiteral', typeName: type, namedType: true, caseName: null,
        line: w.line, column: w.column,
      };
      return this.readEnumCase(n);
    }
    if (this.records.has(type)) {
      const w = this.peek();
      if (!(w.kind === 'ident' && this.peek(1).kind === 'keyword' && this.peek(1).key === '为')) return null;
      const n = {
        kind: 'RecordLiteral', typeName: type, namedType: true, fields: [],
        line: w.line, column: w.column,
      };
      return this.readRecordFields(n);
    }
    if (this.maps.has(type)) {
      if (!this.checkPunct('［')) return null;
      const w = this.peek();
      const n = {
        kind: 'MapLiteral', typeName: type, namedType: true, entries: [],
        line: w.line, column: w.column,
      };
      return this.readMapEntries(n);
    }
    return null;
  }

  parseTypeHeadedLiteral(key) {
    const head = this.peek();
    this.readFunctionName('类型字面量应写类型名。');
    this.expectPunct('：', '类型名之后应写冒号。');
    if (this.records.has(key)) {
      const n = {
        kind: 'RecordLiteral', typeName: key, namedType: true, fields: [],
        line: head.line, column: head.column,
      };
      return this.readRecordFields(n);
    }
    if (this.maps.has(key)) {
      const n = {
        kind: 'MapLiteral', typeName: key, namedType: true, entries: [],
        line: head.line, column: head.column,
      };
      return this.readMapEntries(n);
    }
    const n = {
      kind: 'EnumLiteral', typeName: key, namedType: true, caseName: null,
      line: head.line, column: head.column,
    };
    return this.readEnumCase(n);
  }

  parsePrimary() {
    const expected = this.expectedType;
    this.expectedType = null;
    if (expected) {
      const lit = this.tryKnownTypeLiteral(expected);
      if (lit) return lit;
    }
    const w = this.peek();
    if (w.kind === 'number') {
      this.next();
      return { kind: 'Number', value: w.value, isInt: w.isInt, text: w.text, line: w.line, column: w.column };
    }
    if (w.kind === 'string') {
      this.next();
      return { kind: 'String', value: w.value, line: w.line, column: w.column };
    }
    if (w.kind === 'keyword') {
      switch (w.key) {
        case '真':
          this.next();
          return { kind: 'Bool', value: true, line: w.line, column: w.column };
        case '假':
          this.next();
          return { kind: 'Bool', value: false, line: w.line, column: w.column };
        case '空':
          this.next();
          return { kind: 'Null', line: w.line, column: w.column };
        case '表':
          return this.parseTableLiteral();
        case '记录':
          return this.parseRecordLiteral();
        case '映射':
          return this.parseMapLiteral();
        case '枚举':
          return this.parseEnumLiteral();
        case '以':
          return this.parseToolCall();
        case '求':
          return this.parseSeekCall();
        default:
          syntaxError(w.line, w.column, `表达式不能以“${w.text}”开头。`);
      }
    }
    if (w.kind === 'ident') {
      const typeKey = this.probeTypeHead();
      if (typeKey) return this.parseTypeHeadedLiteral(typeKey);
      if (this.peek(1).kind === 'punct' && this.peek(1).text === '·') {
        const name = this.readFunctionName('这里应写函数名。');
        return this.parseZeroArgCall(name, w);
      }
      this.next();
      const sym = this.lookup(w.text);
      if (sym) return { kind: 'Var', name: w.text, symbol: sym, line: w.line, column: w.column };
      if (this.isKnownFunction(w.text)) return this.parseZeroArgCall(w.text, w);
      const canonical = Object.prototype.hasOwnProperty.call(STANDARD_ALIASES, w.text) ? STANDARD_ALIASES[w.text] : w.text;
      if (Object.prototype.hasOwnProperty.call(BUILTIN_CONSTANTS, canonical)) {
        return { kind: 'Const', name: canonical, line: w.line, column: w.column };
      }
      nameError(w.line, w.column, `未定义的名称“${w.text}”。`);
      return null;
    }
    syntaxError(w.line, w.column, '这里应为一个表达式。');
    return null;
  }

  parseTableLiteral() {
    const head = this.next();
    this.expectPunct('：', '“表”之后应写冒号。');
    const n = { kind: 'TableLiteral', elements: [], line: head.line, column: head.column };
    const w = this.peek();
    if ((w.kind === 'punct' && ['。', '；', '，', '？', '！'].includes(w.text)) ||
      (w.kind === 'keyword' && (w.key === '求' || w.key === '的')) || w.kind === 'eof') return n;
    n.elements.push(this.parseExpr());
    while (this.checkPunct('、')) {
      this.next();
      n.elements.push(this.parseExpr());
    }
    if (this.checkPunct('，') && !this.isStmtSepComma()) {
      const p = this.peek();
      syntaxError(p.line, p.column, '表元素之间应以“、”分隔。');
    }
    return n;
  }

  parseRecordLiteral() {
    const head = this.next();
    this.expectPunct('：', '“记录”之后应写冒号。');
    const n = {
      kind: 'RecordLiteral', typeName: null, namedType: false, fields: [],
      line: head.line, column: head.column,
    };
    return this.readRecordFields(n);
  }

  readRecordFields(n) {
    const grouped = this.checkPunct('［');
    if (grouped) this.next();
    if (grouped && this.checkPunct('］')) {
      this.next();
      return n;
    }
    if (!grouped) {
      const w = this.peek();
      if ((w.kind === 'punct' && ['。', '；', '，', '？', '！'].includes(w.text)) ||
        (w.kind === 'keyword' && (w.key === '求' || w.key === '的')) || w.kind === 'eof') return n;
    }
    let pendingField = false;
    for (;;) {
      if (grouped && this.checkPunct('］')) {
        if (pendingField) {
          const w = this.peek();
          syntaxError(w.line, w.column, '记录字面量缺少字段名。');
        }
        this.next();
        break;
      }
      const fieldTok = this.peek();
      const field = this.lexer.readName(['为']);
      if (field.length === 0) syntaxError(fieldTok.line, fieldTok.column, '记录字面量缺少字段名。');
      if (this.checkKey('为')) {
        this.next();
      } else {
        const w = this.peek();
        syntaxError(w.line, w.column, '记录字段名之后应写“为”。');
      }
      n.fields.push({ name: field, value: this.parseExpr() });
      pendingField = false;
      if (grouped && this.checkPunct('］')) {
        this.next();
        break;
      }
      if (this.checkPunct('、')) {
        this.next();
        pendingField = true;
        continue;
      }
      if (this.checkPunct('，')) {
        const w = this.peek();
        syntaxError(w.line, w.column, grouped
          ? '记录字段之间应以“、”分隔。'
          : '记录字段之间应以“、”分隔；记录字面量之后还要写同组语句时，请用［……］包住字段表。');
      }
      if (grouped) {
        const w = this.peek();
        syntaxError(w.line, w.column, '记录字面量应以右括号“］”结束。');
      }
      break;
    }
    return n;
  }

  parseMapLiteral() {
    const head = this.next();
    this.expectPunct('：', '“映射”之后应写冒号。');
    const n = {
      kind: 'MapLiteral', typeName: null, namedType: false, entries: [],
      line: head.line, column: head.column,
    };
    return this.readMapEntries(n);
  }

  readMapEntries(n) {
    if (!this.checkPunct('［')) {
      const w = this.peek();
      syntaxError(w.line, w.column, '映射字面量应以左括号“［”开始。');
    }
    this.next();
    if (this.checkPunct('］')) {
      this.next();
      return n;
    }
    let pendingKey = false;
    for (;;) {
      if (this.checkPunct('］')) {
        if (pendingKey) {
          const w = this.peek();
          syntaxError(w.line, w.column, '映射字面量缺少键。');
        }
        this.next();
        break;
      }
      const key = this.parseExpr();
      if (this.checkKey('为')) {
        this.next();
      } else {
        const w = this.peek();
        syntaxError(w.line, w.column, '映射键之后应写“为”。');
      }
      const value = this.parseExpr();
      n.entries.push({ key, value });
      pendingKey = false;
      if (this.checkPunct('］')) {
        this.next();
        break;
      }
      if (this.checkPunct('、')) {
        this.next();
        pendingKey = true;
        continue;
      }
      if (this.checkPunct('，')) {
        const w = this.peek();
        syntaxError(w.line, w.column, '映射键值对之间应以“、”分隔。');
      }
      const w = this.peek();
      syntaxError(w.line, w.column, '映射字面量应以右括号“］”结束。');
    }
    return n;
  }

  parseEnumLiteral() {
    const head = this.next();
    this.expectPunct('：', '“枚举”之后应写冒号。');
    const n = {
      kind: 'EnumLiteral', typeName: null, namedType: false, caseName: null,
      line: head.line, column: head.column,
    };
    return this.readEnumCase(n);
  }

  readEnumCase(n) {
    const c = this.peek();
    if (c.kind !== 'ident') syntaxError(c.line, c.column, '枚举字面量缺少案例名。');
    this.next();
    n.caseName = c.text;
    if (this.checkPunct('、') && this.peek(1).kind === 'ident') {
      const w = this.peek();
      syntaxError(w.line, w.column, '实验场暂不支持带载荷的枚举。', 'Y4001');
    }
    if (this.checkPunct('，') && this.peek(1).kind === 'ident' && this.checkKey('为', 2)) {
      const w = this.peek();
      syntaxError(w.line, w.column, '实验场暂不支持带载荷的枚举。', 'Y4001');
    }
    return n;
  }
}
