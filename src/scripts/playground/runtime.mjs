// 雅言解释执行器：值模型、内置函数、标准库与语句求值。
// 数值分“数值”与整数族（整数、长整数、地址、字节）两类运行时种类；
// 整数运算简化为 JS 安全整数，不做三十二位回绕。

import { BUILTIN_CONSTANTS, STDLIB_ARITY } from './lexer.mjs';
import { runtimeError, YayanError } from './diagnostics.mjs';
import { isTableType } from './checker.mjs';

const MAX_CALL_DEPTH = 500;
const MAX_TEXT_LENGTH = 1_000_000;

class ReturnSignal {
  constructor(value) {
    this.value = value;
  }
}
class BreakSignal {}
class ContinueSignal {}

// ---- 值构造与判断 ----

const V = {
  num(v) {
    return { k: '数值', v };
  },
  int(v, kind = '整数') {
    return { k: kind, v };
  },
  text(v) {
    return { k: '文本', v };
  },
  bool(v) {
    return { k: '真伪', v: !!v };
  },
  none() {
    return { k: '空', v: null };
  },
  table(items = []) {
    return { k: '表', v: items };
  },
  record(name, fields) {
    return { k: '记录', name, fields };
  },
  map(name, entries) {
    return { k: '映射', name, entries };
  },
  enum(name, caseName, order) {
    return { k: '枚举', name, caseName, order };
  },
};

function isNumericKind(k) {
  return k === '数值' || k === '整数' || k === '长整数' || k === '地址' || k === '字节';
}

function isIntKind(k) {
  return k === '整数' || k === '长整数' || k === '地址' || k === '字节';
}

function intResultKind(a, b) {
  if (a === '地址' || b === '地址') return '地址';
  if (a === '长整数' || b === '长整数') return '长整数';
  return '整数';
}

export function formatNumber(x) {
  if (Number.isNaN(x)) return 'nan';
  if (x === Infinity) return 'inf';
  if (x === -Infinity) return '-inf';
  if (Object.is(x, -0)) return '-0';
  if (Number.isInteger(x) && Math.abs(x) < 1e15) return x.toFixed(0);
  const expForm = x.toExponential(14);
  const eIdx = expForm.indexOf('e');
  const mant = expForm.slice(0, eIdx);
  const exp = parseInt(expForm.slice(eIdx + 1), 10);
  let digits = mant.replace('-', '').replace('.', '').replace(/0+$/, '');
  if (digits.length === 0) digits = '0';
  const sign = x < 0 ? '-' : '';
  if (exp < -4 || exp >= 15) {
    const head = digits[0] + (digits.length > 1 ? `.${digits.slice(1)}` : '');
    const absExp = String(Math.abs(exp)).padStart(2, '0');
    return `${sign}${head}e${exp < 0 ? '-' : '+'}${absExp}`;
  }
  if (exp >= 0) {
    if (digits.length <= exp + 1) return sign + digits.padEnd(exp + 1, '0');
    return `${sign}${digits.slice(0, exp + 1)}.${digits.slice(exp + 1)}`;
  }
  return `${sign}0.${'0'.repeat(-exp - 1)}${digits}`;
}

function truthy(val) {
  switch (val.k) {
    case '真伪':
      return val.v;
    case '空':
      return false;
    case '文本':
      return val.v.length > 0;
    case '数值':
    case '整数':
    case '长整数':
    case '地址':
    case '字节':
      return val.v !== 0;
    default:
      return true;
  }
}

function typeNameOf(val) {
  switch (val.k) {
    case '数值':
    case '整数':
    case '长整数':
    case '地址':
    case '字节':
    case '文本':
    case '真伪':
    case '空':
    case '表':
      return val.k;
    case '记录':
    case '映射':
    case '枚举':
      return val.name;
    default:
      return '任意';
  }
}

function equalsValue(a, b) {
  if (isNumericKind(a.k) && isNumericKind(b.k)) return a.v === b.v;
  if (a.k !== b.k) return false;
  switch (a.k) {
    case '文本':
      return a.v === b.v;
    case '真伪':
      return a.v === b.v;
    case '空':
      return true;
    case '枚举':
      return a.name === b.name && a.caseName === b.caseName;
    case '表':
    case '记录':
    case '映射':
      return a === b;
    default:
      return a === b;
  }
}

function compareCodePoints(a, b) {
  const ai = a[Symbol.iterator]();
  const bi = b[Symbol.iterator]();
  for (;;) {
    const x = ai.next();
    const y = bi.next();
    if (x.done && y.done) return 0;
    if (x.done) return -1;
    if (y.done) return 1;
    const cx = x.value.codePointAt(0);
    const cy = y.value.codePointAt(0);
    if (cx !== cy) return cx < cy ? -1 : 1;
  }
}

// ---- 运行时 ----

export class Runtime {
  constructor({ maxSteps = 200000, maxOutputLines = 1000 } = {}) {
    this.maxSteps = maxSteps;
    this.maxOutputLines = maxOutputLines;
    this.steps = 0;
    this.output = [];
    this.frames = [];
    this.depth = 0;
    this.curLine = 1;
    this.curCol = 1;
    this.program = null;
  }

  run(program) {
    this.program = program;
    this.frames = [new Map()];
    try {
      this.execBlock({ body: program.body });
    } catch (e) {
      if (e instanceof ReturnSignal) throw new YayanError('Y2001', '返回语句只能出现在函数体内。', this.curLine, this.curCol);
      if (e instanceof BreakSignal || e instanceof ContinueSignal) {
        throw new YayanError('Y2001', '“跳出”与“继续”只能出现在循环体内。', this.curLine, this.curCol);
      }
      throw e;
    }
    return this.steps;
  }

  fail(code, message) {
    runtimeError(code, this.curLine, this.curCol, message);
  }

  tick() {
    this.steps++;
    if (this.steps > this.maxSteps) {
      this.fail('R9001', `执行步数超过上限（${this.maxSteps}）。`);
    }
  }

  getVar(symbol) {
    const top = this.frames[this.frames.length - 1];
    if (top.has(symbol.id)) return top.get(symbol.id);
    const global = this.frames[0];
    if (global.has(symbol.id)) return global.get(symbol.id);
    this.fail('R0001', `变量“${symbol.name}”尚未赋值。`);
    return V.none();
  }

  setVar(symbol, value) {
    const top = this.frames[this.frames.length - 1];
    if (top.has(symbol.id)) {
      top.set(symbol.id, value);
      return;
    }
    const global = this.frames[0];
    if (global.has(symbol.id)) {
      global.set(symbol.id, value);
      return;
    }
    top.set(symbol.id, value);
  }

  // ---- 文本转换 ----

  toText(val, seen = new Set()) {
    switch (val.k) {
      case '数值':
      case '整数':
      case '长整数':
      case '地址':
      case '字节':
        return formatNumber(val.v);
      case '文本':
        return val.v;
      case '真伪':
        return val.v ? '真' : '假';
      case '空':
        return '空';
      case '表': {
        if (seen.has(val)) this.fail('R9001', '表含有循环引用，无法转为文本。');
        seen.add(val);
        let out;
        try {
          out = `表：${val.v.map((item) => this.toText(item, seen)).join('、')}`;
        } finally {
          seen.delete(val);
        }
        return out;
      }
      case '记录': {
        if (seen.has(val)) this.fail('R9001', '记录含有循环引用，无法转为文本。');
        seen.add(val);
        let out;
        try {
          out = `${val.name}：${[...val.fields.values()].map((item) => this.toText(item, seen)).join('、')}`;
        } finally {
          seen.delete(val);
        }
        return out;
      }
      case '映射': {
        if (seen.has(val)) this.fail('R9001', '映射含有循环引用，无法转为文本。');
        seen.add(val);
        let out;
        try {
          const body = val.entries
            .map((e) => `${this.toText(e.key, seen)}：${this.toText(e.value, seen)}`)
            .join('、');
          out = `${val.name}：{${body}}`;
        } finally {
          seen.delete(val);
        }
        return out;
      }
      case '枚举':
        return `${val.name}：${val.caseName}`;
      default:
        return '';
    }
  }

  // ---- 语句执行 ----

  execBlock(block) {
    for (const stmt of block.body) {
      if (stmt.kind === 'FunctionDef' || stmt.kind === 'Comment') continue;
      this.execStatement(stmt);
    }
  }

  execStatement(stmt) {
    this.curLine = stmt.line;
    this.curCol = stmt.column;
    this.tick();
    switch (stmt.kind) {
      case 'Decl': {
        let value;
        if (stmt.init) value = this.evalExpr(stmt.init);
        else if (stmt.type && isTableType(stmt.type)) value = V.table([]);
        else value = V.none();
        this.setVar(stmt.symbol, value);
        return;
      }
      case 'Assign': {
        const value = this.evalExpr(stmt.value);
        this.setVar(stmt.symbol, value);
        return;
      }
      case 'AddAssign': {
        const cur = this.getVar(stmt.symbol);
        const addVal = this.evalExpr(stmt.value.right);
        if (cur.k === '表') {
          cur.v.push(addVal);
          return;
        }
        if (cur.k === '文本') {
          const joined = cur.v + this.toText(addVal);
          if (joined.length > MAX_TEXT_LENGTH) this.fail('R9001', '文本过长，超出实验场资源上限。');
          this.setVar(stmt.symbol, V.text(joined));
          return;
        }
        if (isNumericKind(cur.k)) {
          if (!isNumericKind(addVal.k)) {
            this.fail('R1001', `类型不匹配：“加入”需要数值、整数、长整数或字节，却得到“${addVal.k}”。`);
          }
          this.setVar(stmt.symbol, this.numericAdd(cur, addVal));
          return;
        }
        this.fail('R1001', `类型不匹配：“加入”需要数值、整数、长整数或字节，却得到“${cur.k}”。`);
        return;
      }
      case 'Output': {
        const parts = [];
        for (const arg of stmt.args) parts.push(this.toText(this.evalExpr(arg)));
        if (this.output.length >= this.maxOutputLines) {
          this.fail('R9001', `输出行数超过上限（${this.maxOutputLines}）。`);
        }
        this.output.push(parts.join(''));
        return;
      }
      case 'ExprStmt':
        this.evalExpr(stmt.expr);
        return;
      case 'If':
        if (truthy(this.evalExpr(stmt.cond))) this.execBlock(stmt.then);
        else if (stmt.else) this.execBlock(stmt.else);
        return;
      case 'While': {
        for (;;) {
          if (!truthy(this.evalExpr(stmt.cond))) break;
          try {
            this.execBlock(stmt.body);
          } catch (e) {
            if (e instanceof BreakSignal) break;
            if (e instanceof ContinueSignal) continue;
            throw e;
          }
        }
        return;
      }
      case 'ForRange': {
        const start = this.evalExpr(stmt.start);
        const end = this.evalExpr(stmt.end);
        if (!isNumericKind(start.k) || !isNumericKind(end.k)) {
          this.fail('R1001', '计数循环的起点与终点必须是数值。');
        }
        for (let i = start.v; i <= end.v; i++) {
          this.setVar(stmt.symbol, V.num(i));
          try {
            this.execBlock(stmt.body);
          } catch (e) {
            if (e instanceof BreakSignal) break;
            if (e instanceof ContinueSignal) continue;
            throw e;
          }
        }
        return;
      }
      case 'ForEach': {
        const iterable = this.evalExpr(stmt.iterable);
        if (iterable.k !== '表') this.fail('R1001', `“遍历”需要表，却得到“${iterable.k}”。`);
        const arr = iterable.v;
        for (let i = 0; i < arr.length; i++) {
          this.setVar(stmt.symbol, arr[i]);
          try {
            this.execBlock(stmt.body);
          } catch (e) {
            if (e instanceof BreakSignal) break;
            if (e instanceof ContinueSignal) continue;
            throw e;
          }
        }
        return;
      }
      case 'Return':
        throw new ReturnSignal(this.evalExpr(stmt.value));
      case 'Break':
        throw new BreakSignal();
      case 'Continue':
        throw new ContinueSignal();
      default:
        return;
    }
  }

  // ---- 表达式求值 ----

  evalExpr(node) {
    switch (node.kind) {
      case 'Number': {
        if (node.boundType && node.boundType !== '数值') return V.int(node.value, node.boundType);
        return V.num(node.value);
      }
      case 'String':
        return V.text(node.value);
      case 'Bool':
        return V.bool(node.value);
      case 'Null':
        return V.none();
      case 'Const':
        return V.num(BUILTIN_CONSTANTS[node.name]);
      case 'Var':
        return this.getVar(node.symbol);
      case 'TableLiteral':
        return V.table(node.elements.map((e) => this.evalExpr(e)));
      case 'RecordLiteral': {
        const name = node.recordName || node.typeName || '记录';
        const fields = new Map();
        for (const f of node.fields) fields.set(f.name, this.evalExpr(f.value));
        return V.record(name, fields);
      }
      case 'MapLiteral': {
        const name = node.mapName || node.typeName ||
          (node.inferType && node.inferType.startsWith('映射{') ? node.inferType : '映射');
        const entries = [];
        for (const entry of node.entries) {
          const key = this.evalExpr(entry.key);
          const value = this.evalExpr(entry.value);
          const existing = entries.find((e) => equalsValue(e.key, key));
          if (existing) existing.value = value;
          else entries.push({ key, value });
        }
        return V.map(name, entries);
      }
      case 'EnumLiteral': {
        const typeName = node.resolvedType || node.typeName;
        const def = this.program.enums.get(typeName);
        const order = def ? def.cases.indexOf(node.caseName) + 1 : 0;
        return V.enum(typeName, node.caseName, order);
      }
      case 'Unary': {
        const val = this.evalExpr(node.operand);
        return this.applyUnary(node.op, val);
      }
      case 'Binary':
        return this.evalBinary(node);
      case 'TypeTest': {
        if (node.folded !== null && node.folded !== undefined) return V.bool(node.folded);
        const val = this.evalExpr(node.expr);
        const actual = typeNameOf(val);
        const is = actual === node.typeName;
        return V.bool(node.negated ? !is : is);
      }
      case 'Call': {
        const args = node.args.map((a) => this.evalExpr(a));
        return this.callFunction(node, args);
      }
      default:
        return V.none();
    }
  }

  numericAdd(a, b) {
    if (a.k === '数值' || b.k === '数值') return V.num(a.v + b.v);
    return V.int(a.v + b.v, intResultKind(a.k, b.k));
  }

  applyUnary(op, val) {
    if (op === '负') {
      if (!isNumericKind(val.k)) this.fail('R1001', `类型不匹配：“负”需要数值、整数、长整数或字节，却得到“${val.k}”。`);
      if (val.k === '数值') return V.num(-val.v);
      return V.int(-val.v, val.k === '长整数' ? '长整数' : (val.k === '整数' || val.k === '字节' ? '整数' : val.k));
    }
    if (op === '取反') {
      if (!isIntKind(val.k)) this.fail('R1001', `类型不匹配：“取反”需要整数、长整数、地址或字节，却得到“${val.k}”。`);
      const r = ~val.v;
      return V.int(r, val.k === '长整数' ? '长整数' : (val.k === '地址' ? '地址' : '整数'));
    }
    return V.bool(!truthy(val));
  }

  evalBinary(node) {
    const op = node.op;
    if (op === '且') {
      const left = this.evalExpr(node.left);
      if (!truthy(left)) return V.bool(false);
      return V.bool(truthy(this.evalExpr(node.right)));
    }
    if (op === '或') {
      const left = this.evalExpr(node.left);
      if (truthy(left)) return V.bool(true);
      return V.bool(truthy(this.evalExpr(node.right)));
    }
    const left = this.evalExpr(node.left);
    const right = this.evalExpr(node.right);
    if (op === '异或') return V.bool(truthy(left) !== truthy(right));
    if (op === '等于') return V.bool(equalsValue(left, right));
    if (op === '不等于') return V.bool(!equalsValue(left, right));
    if (op === '大于' || op === '小于' || op === '大于等于' || op === '小于等于') {
      return V.bool(this.applyCompare(op, left, right));
    }
    if (op === '加' || op === '加入' || op === '追加') {
      if (left.k === '文本' || right.k === '文本' || left.k === '表' || right.k === '表') {
        return V.text(this.toText(left) + this.toText(right));
      }
      if (isNumericKind(left.k) && isNumericKind(right.k)) {
        if (left.k === '数值' || right.k === '数值') return V.num(left.v + right.v);
        return V.int(left.v + right.v, intResultKind(left.k, right.k));
      }
      this.fail('R1001', `类型不匹配：“加”需要数值、整数、长整数或字节，却得到“${left.k}”和“${right.k}”。`);
    }
    if (op === '幂') {
      if (!isNumericKind(left.k) || !isNumericKind(right.k)) {
        this.fail('R1001', `类型不匹配：“幂”需要数值，却得到“${left.k}”和“${right.k}”。`);
      }
      return V.num(Math.pow(left.v, right.v));
    }
    if (op === '按位与' || op === '按位或' || op === '按位异或' || op === '左移' || op === '右移') {
      if (!isIntKind(left.k) || !isIntKind(right.k)) {
        this.fail('R1001', `类型不匹配：“${op}”需要整数、长整数、地址或字节，却得到“${left.k}”和“${right.k}”。`);
      }
      const kind = intResultKind(left.k, right.k);
      const a = left.v;
      const b = right.v;
      if (op === '左移' || op === '右移') {
        if (!Number.isInteger(b) || b < 0 || b > 63) this.fail('R2001', '移位位数必须在 0 到 63 之间。');
        return V.int(op === '左移' ? (a << b) : (a >> b), kind);
      }
      if (op === '按位与') return V.int(a & b, kind);
      if (op === '按位或') return V.int(a | b, kind);
      return V.int(a ^ b, kind);
    }
    return this.applyArithmetic(op, left, right);
  }

  applyArithmetic(op, left, right) {
    if (!isNumericKind(left.k) || !isNumericKind(right.k)) {
      this.fail('R1001', `类型不匹配：“${op}”需要数值、整数、长整数或字节，却得到“${left.k}”和“${right.k}”。`);
    }
    const a = left.v;
    const b = right.v;
    const float = left.k === '数值' || right.k === '数值';
    if (op === '除以') {
      if (b === 0) this.fail('R2001', '“除以”的除数不能为零。');
      return float ? V.num(a / b) : V.int(Math.trunc(a / b), intResultKind(left.k, right.k));
    }
    if (op === '除') {
      if (a === 0) this.fail('R2001', '“除”的除数不能为零。');
      return float ? V.num(b / a) : V.int(Math.trunc(b / a), intResultKind(left.k, right.k));
    }
    if (op === '余') {
      if (b === 0) this.fail('R2001', '取余的除数不能为零。');
      if (float) return V.num(a % b);
      return V.int(a - Math.trunc(a / b) * b, intResultKind(left.k, right.k));
    }
    if (op === '减') {
      return float ? V.num(a - b) : V.int(a - b, intResultKind(left.k, right.k));
    }
    if (op === '乘') {
      return float ? V.num(a * b) : V.int(a * b, intResultKind(left.k, right.k));
    }
    this.fail('R0001', `未知运算符“${op}”。`);
    return V.none();
  }

  applyCompare(op, left, right) {
    let cmp;
    if (isNumericKind(left.k) && isNumericKind(right.k)) {
      cmp = left.v < right.v ? -1 : (left.v > right.v ? 1 : (left.v === right.v ? 0 : NaN));
    } else if (left.k === '文本' && right.k === '文本') {
      cmp = compareCodePoints(left.v, right.v);
    } else if (left.k === '文本' && isNumericKind(right.k)) {
      cmp = compareCodePoints(left.v, formatNumber(right.v));
    } else if (isNumericKind(left.k) && right.k === '文本') {
      cmp = compareCodePoints(formatNumber(left.v), right.v);
    } else {
      this.fail('R1001', `无法比较“${left.k}”与“${right.k}”的大小。`);
    }
    if (Number.isNaN(cmp)) return false;
    switch (op) {
      case '大于': return cmp > 0;
      case '小于': return cmp < 0;
      case '大于等于': return cmp >= 0;
      case '小于等于': return cmp <= 0;
      default: return false;
    }
  }

  // ---- 调用 ----

  callFunction(node, args) {
    const ref = node.ref;
    if (ref && ref.kind === 'user') {
      const fn = ref.sig.node;
      if (!fn) this.fail('R0001', `函数“${node.name}”没有定义。`);
      return this.callUser(fn, args);
    }
    if (ref && ref.kind === 'stdlib') return this.callStdlib(ref.name, args, node);
    return this.callBuiltin(node.name, args, node);
  }

  callUser(fn, args) {
    if (this.depth >= MAX_CALL_DEPTH) this.fail('R9001', '调用栈溢出。');
    const frame = new Map();
    for (let i = 0; i < fn.params.length; i++) {
      frame.set(fn.params[i].symbol.id, i < args.length ? args[i] : V.none());
    }
    this.frames.push(frame);
    this.depth++;
    try {
      try {
        this.execBlock(fn.body);
      } catch (e) {
        if (e instanceof ReturnSignal) return e.value;
        throw e;
      }
      return V.none();
    } finally {
      this.frames.pop();
      this.depth--;
    }
  }

  requireArgs(name, args, count) {
    for (let i = args.length; i < count; i++) {
      this.fail('R5001', `内置调用“${name}”缺少第 ${i + 1} 个参数。`);
    }
  }

  numArg(name, args, idx) {
    this.requireArgs(name, args, idx + 1);
    const val = args[idx];
    if (!isNumericKind(val.k)) {
      this.fail('R1001', `类型不匹配：函数“${name}”的第 ${idx + 1} 个参数应为“数值”，却得到“${val.k}”。`);
    }
    return val.v;
  }

  textArg(name, args, idx) {
    this.requireArgs(name, args, idx + 1);
    const val = args[idx];
    if (val.k !== '文本') {
      this.fail('R1001', `类型不匹配：函数“${name}”的第 ${idx + 1} 个参数应为“文本”，却得到“${val.k}”。`);
    }
    return val.v;
  }

  tableArg(name, args, idx) {
    this.requireArgs(name, args, idx + 1);
    const val = args[idx];
    if (val.k !== '表') {
      this.fail('R1001', `类型不匹配：函数“${name}”的第 ${idx + 1} 个参数应为“表”，却得到“${val.k}”。`);
    }
    return val.v;
  }

  callStdlib(name, args, node) {
    this.tick();
    const need = STDLIB_ARITY[name] || 0;
    if (args.length < need) this.fail('R5001', `函数“${name}”需要 ${need} 个实参，却得到 ${args.length} 个。`);
    switch (name) {
      case '平方': {
        const x = this.numArg(name, args, 0);
        return V.num(x * x);
      }
      case '立方': {
        const x = this.numArg(name, args, 0);
        return V.num(x * x * x);
      }
      case '阶乘': {
        const x = this.numArg(name, args, 0);
        let r = 1;
        for (let i = x; i > 1; i -= 1) r *= i;
        return V.num(r);
      }
      case '最大公约数': {
        let a = this.numArg(name, args, 0);
        let b = this.numArg(name, args, 1);
        while (b !== 0) {
          const t = a % b;
          a = b;
          b = t;
        }
        return V.num(a);
      }
      case '最小公倍数': {
        const a = this.numArg(name, args, 0);
        const b = this.numArg(name, args, 1);
        let x = a;
        let y = b;
        while (y !== 0) {
          const t = x % y;
          x = y;
          y = t;
        }
        return V.num((a * b) / x);
      }
      case '是偶数': {
        const x = this.numArg(name, args, 0);
        return V.bool(x % 2 === 0);
      }
      case '是素数': {
        const x = this.numArg(name, args, 0);
        if (x < 2) return V.bool(false);
        for (let f = 2; f * f <= x; f++) {
          if (x % f === 0) return V.bool(false);
        }
        return V.bool(true);
      }
      case '斐波那契': {
        const n = this.numArg(name, args, 0);
        if (n <= 2) return V.num(1);
        let a = 1;
        let b = 1;
        for (let i = 3; i <= n; i++) {
          const t = a + b;
          a = b;
          b = t;
        }
        return V.num(b);
      }
      case '重复文本': {
        const s = this.textArg(name, args, 0);
        const n = this.numArg(name, args, 1);
        const count = n <= 0 ? 0 : Math.ceil(n);
        if (s.length * count > MAX_TEXT_LENGTH) this.fail('R9001', '文本过长，超出实验场资源上限。');
        return V.text(s.repeat(count));
      }
      case '补齐':
      case '左补齐': {
        let s = this.textArg(name, args, 0);
        const width = this.numArg(name, args, 1);
        let len = [...s].length;
        if (width - len > MAX_TEXT_LENGTH) this.fail('R9001', '文本过长，超出实验场资源上限。');
        const pad = ' '.repeat(Math.max(0, Math.ceil(width - len)));
        s = name === '补齐' ? s + pad : pad + s;
        return V.text(s);
      }
      case '连接文本': {
        const arr = this.tableArg(name, args, 0);
        const sep = this.textArg(name, args, 1);
        const joined = arr.map((item) => this.toText(item)).join(sep);
        if (joined.length > MAX_TEXT_LENGTH) this.fail('R9001', '文本过长，超出实验场资源上限。');
        return V.text(joined);
      }
      case '求和': {
        const arr = this.tableArg(name, args, 0);
        let total = 0;
        for (const item of arr) {
          if (!isNumericKind(item.k)) {
            this.fail('R1001', `类型不匹配：“加入”需要数值、整数、长整数或字节，却得到“${item.k}”。`);
          }
          total += item.v;
        }
        return V.num(total);
      }
      case '求最大值':
      case '求最小值': {
        const arr = this.tableArg(name, args, 0);
        if (arr.length === 0) return V.none();
        let best = arr[0];
        for (let i = 1; i < arr.length; i++) {
          const cur = arr[i];
          const op = name === '求最大值' ? '大于' : '小于';
          if (this.applyCompare(op, cur, best)) best = cur;
        }
        return best;
      }
      case '求平均值': {
        const arr = this.tableArg(name, args, 0);
        if (arr.length === 0) return V.none();
        let total = 0;
        for (const item of arr) {
          if (!isNumericKind(item.k)) {
            this.fail('R1001', `类型不匹配：“加入”需要数值、整数、长整数或字节，却得到“${item.k}”。`);
          }
          total += item.v;
        }
        return V.num(total / arr.length);
      }
      case '包含': {
        const arr = this.tableArg(name, args, 0);
        this.requireArgs(name, args, 2);
        const target = args[1];
        for (const item of arr) {
          if (equalsValue(item, target)) return V.bool(true);
        }
        return V.bool(false);
      }
      case '反转': {
        const arr = this.tableArg(name, args, 0);
        return V.table([...arr].reverse());
      }
      default:
        this.fail('R5001', `没有名为“${name}”的函数。`);
        return V.none();
    }
  }

  callBuiltin(name, args, node) {
    switch (name) {
      case '长度': {
        this.requireArgs(name, args, 1);
        const val = args[0];
        if (val.k === '文本') return V.num([...val.v].length);
        if (val.k === '表') return V.num(val.v.length);
        this.fail('R1001', `“长度”需要文本或表，却得到“${val.k}”。`);
        return V.none();
      }
      case '文本':
        this.requireArgs(name, args, 1);
        return V.text(this.toText(args[0]));
      case '数值': {
        this.requireArgs(name, args, 1);
        const val = args[0];
        if (isNumericKind(val.k)) return V.num(val.v);
        if (val.k !== '文本') this.fail('R1001', `“数值”需要文本或数值，却得到“${val.k}”。`);
        const s = val.v.trim();
        const lower = s.toLowerCase();
        if (lower === 'inf' || lower === '+inf' || lower === 'infinity' || lower === '+infinity') return V.num(Infinity);
        if (lower === '-inf' || lower === '-infinity') return V.num(-Infinity);
        if (/^[+-]?nan(\(.*\))?$/i.test(s)) return V.num(NaN);
        if (/^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/.test(s)) return V.num(Number(s));
        this.fail('R1001', `无法把“${val.v}”解释为数值。`);
        return V.none();
      }
      case '整数': {
        const x = this.numArg(name, args, 0);
        return V.int(Math.trunc(x), '整数');
      }
      case '长整数': {
        const x = this.numArg(name, args, 0);
        return V.int(Math.trunc(x), '长整数');
      }
      case '地址': {
        const x = this.numArg(name, args, 0);
        if (!Number.isInteger(x) || x < 0) this.fail('R1001', '“地址”需要非负整数。');
        return V.int(x, '地址');
      }
      case '字节': {
        const x = this.numArg(name, args, 0);
        if (!Number.isInteger(x)) this.fail('R1001', '“字节”需要整数值。');
        if (x < 0 || x > 255) this.fail('R1001', `字节必须在 0 到 255 之间，却得到 ${formatNumber(x)}。`);
        return V.int(x, '字节');
      }
      case '类型':
        this.requireArgs(name, args, 1);
        return V.text(typeNameOf(args[0]));
      case '项': {
        this.requireArgs(name, args, 2);
        const table = args[0];
        if (table.k !== '表') this.fail('R1001', `“取项”需要表，却得到“${table.k}”。`);
        const idx = args[1].v;
        if (!Number.isInteger(idx) || idx < 1 || idx > table.v.length) {
          this.fail('R3001', `第 ${formatNumber(idx)} 项超出范围。`);
        }
        return table.v[idx - 1];
      }
      case '置项': {
        this.requireArgs(name, args, 3);
        const table = args[0];
        if (table.k !== '表') this.fail('R1001', `“置项”需要表，却得到“${table.k}”。`);
        const idx = args[1].v;
        if (!Number.isInteger(idx) || idx < 1 || idx > table.v.length) {
          this.fail('R3001', `第 ${formatNumber(idx)} 项超出范围（共 ${table.v.length} 项）。`);
        }
        table.v[idx - 1] = args[2];
        return V.none();
      }
      case '取字段': {
        this.requireArgs(name, args, 2);
        const rec = args[0];
        if (rec.k !== '记录') this.fail('R1001', `“取字段”需要记录，却得到“${rec.k}”。`);
        const field = args[1].k === '文本' ? args[1].v : this.toText(args[1]);
        if (!rec.fields.has(field)) this.fail('R3001', `记录“${rec.name}”没有字段“${field}”。`);
        return rec.fields.get(field);
      }
      case '置字段': {
        this.requireArgs(name, args, 3);
        const rec = args[0];
        if (rec.k !== '记录') this.fail('R1001', `“置字段”需要记录，却得到“${rec.k}”。`);
        const field = args[1].k === '文本' ? args[1].v : this.toText(args[1]);
        if (!rec.fields.has(field)) this.fail('R3001', `记录“${rec.name}”没有字段“${field}”。`);
        rec.fields.set(field, args[2]);
        return V.none();
      }
      case '取映射': {
        this.requireArgs(name, args, 2);
        const map = args[0];
        if (map.k !== '映射') this.fail('R1001', `“取映射”需要映射，却得到“${map.k}”。`);
        const entry = map.entries.find((e) => equalsValue(e.key, args[1]));
        if (!entry) this.fail('R3001', `映射“${map.name}”中没有键“${this.toText(args[1])}”。`);
        return entry.value;
      }
      case '置映射': {
        this.requireArgs(name, args, 3);
        const map = args[0];
        if (map.k !== '映射') this.fail('R1001', `“置映射”需要映射，却得到“${map.k}”。`);
        const existing = map.entries.find((e) => equalsValue(e.key, args[1]));
        if (existing) existing.value = args[2];
        else map.entries.push({ key: args[1], value: args[2] });
        return V.none();
      }
      case '映射含键': {
        this.requireArgs(name, args, 2);
        const map = args[0];
        if (map.k !== '映射') this.fail('R1001', `“映射含键”需要映射，却得到“${map.k}”。`);
        return V.bool(map.entries.some((e) => equalsValue(e.key, args[1])));
      }
      case '映射长度': {
        this.requireArgs(name, args, 1);
        const map = args[0];
        if (map.k !== '映射') this.fail('R1001', `“映射长度”需要映射，却得到“${map.k}”。`);
        return V.num(map.entries.length);
      }
      case '映射键':
      case '映射值': {
        this.requireArgs(name, args, 1);
        const map = args[0];
        if (map.k !== '映射') this.fail('R1001', `“${name}”需要映射，却得到“${map.k}”。`);
        return V.table(map.entries.map((e) => (name === '映射键' ? e.key : e.value)));
      }
      case '枚举名': {
        this.requireArgs(name, args, 1);
        if (args[0].k !== '枚举') this.fail('R1001', `“枚举名”需要枚举，却得到“${args[0].k}”。`);
        return V.text(args[0].caseName);
      }
      case '枚举序': {
        this.requireArgs(name, args, 1);
        if (args[0].k !== '枚举') this.fail('R1001', `“枚举序”需要枚举，却得到“${args[0].k}”。`);
        return V.num(args[0].order);
      }
      case '开方': {
        const x = this.numArg(name, args, 0);
        if (x < 0) this.fail('R2001', '负数不能开平方。');
        return V.num(Math.sqrt(x));
      }
      case '绝对值':
        return V.num(Math.abs(this.numArg(name, args, 0)));
      case '向下取整':
        return V.num(Math.floor(this.numArg(name, args, 0)));
      case '向上取整':
        return V.num(Math.ceil(this.numArg(name, args, 0)));
      case '四舍五入': {
        const x = this.numArg(name, args, 0);
        return V.num(x < 0 ? -Math.round(-x) : Math.round(x));
      }
      case '正弦':
        return V.num(Math.sin(this.numArg(name, args, 0)));
      case '余弦':
        return V.num(Math.cos(this.numArg(name, args, 0)));
      case '正切':
        return V.num(Math.tan(this.numArg(name, args, 0)));
      case '最大值': {
        const a = this.numArg(name, args, 0);
        const b = this.numArg(name, args, 1);
        return V.num(Math.max(a, b));
      }
      case '最小值': {
        const a = this.numArg(name, args, 0);
        const b = this.numArg(name, args, 1);
        return V.num(Math.min(a, b));
      }
      case '断言': {
        this.requireArgs(name, args, 1);
        if (!truthy(args[0])) this.fail('R4001', '断言失败。');
        return V.none();
      }
      case '随机数':
        return V.num(Math.random());
      case '命令行参数':
        return V.table([]);
      case '命令行参数个数':
        return V.num(0);
      default:
        this.fail('R5001', `没有名为“${name}”的内置函数。`);
        return V.none();
    }
  }
}
