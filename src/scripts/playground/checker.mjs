// 雅言渐进类型检查器。
// 规则对齐编译器 源/核心/前端/类型/检查器：字面量按目标类型绑定、整数族与数值族区分、
// 表元素类型推断、记录与枚举字面量检查、函数返回类型按定义顺序推断。

import { STDLIB_ARITY } from './lexer.mjs';
import { YayanError, typeError } from './diagnostics.mjs';
import { isBuiltinTypeName } from './parser.mjs';

const INT_FAMILY = new Set(['整数', '长整数', '地址', '字节', '任意']);
const NUMERIC_VALUE = new Set(['数值', '整数', '长整数', '字节', '任意']);
const COMPARABLE = new Set(['数值', '整数', '长整数', '地址', '字节', '文本', '任意']);
const INT_TYPES = new Set(['整数', '长整数', '地址', '字节']);
const MAP_KEY_TYPES = new Set(['数值', '整数', '长整数', '地址', '字节', '文本', '任意']);

const INT_OPS = new Set(['加', '加入', '追加', '减', '乘', '除以', '除', '余', '按位与', '按位或', '按位异或', '左移', '右移']);
const BIT_OPS = new Set(['按位与', '按位或', '按位异或', '左移', '右移']);
const NUMERIC_VALUE_OPS = new Set(['加', '加入', '追加', '减', '乘', '除以', '除', '余', '幂']);

// 标准库函数签名：参数类型与返回类型。
const STDLIB_SIGNATURES = {
  平方: { params: ['数值'], ret: '数值' },
  立方: { params: ['数值'], ret: '数值' },
  阶乘: { params: ['数值'], ret: '数值' },
  最大公约数: { params: ['数值', '数值'], ret: '数值' },
  最小公倍数: { params: ['数值', '数值'], ret: '数值' },
  是偶数: { params: ['数值'], ret: '真伪' },
  是素数: { params: ['数值'], ret: '真伪' },
  斐波那契: { params: ['数值'], ret: '数值' },
  重复文本: { params: ['文本', '数值'], ret: '文本' },
  补齐: { params: ['文本', '数值'], ret: '文本' },
  左补齐: { params: ['文本', '数值'], ret: '文本' },
  连接文本: { params: ['表', '文本'], ret: '文本' },
  求和: { params: ['表'], ret: '数值' },
  求最大值: { params: ['表'], ret: '任意' },
  求最小值: { params: ['表'], ret: '任意' },
  求平均值: { params: ['表'], ret: '数值' },
  包含: { params: ['表', '任意'], ret: '真伪' },
  反转: { params: ['表'], ret: '表' },
};

const UNSUPPORTED_BUILTINS = new Set([
  '输入', '读内存字节', '写内存字节', '读内存半字', '写内存半字', '读内存双字', '写内存双字',
  '读内存长字', '写内存长字', '读端口字节', '写端口字节', '读端口双字', '写端口双字',
  '内存屏障', '文本地址', '读内存数值', '写内存数值',
]);

export function isTableType(t) {
  return t === '表' || (t.length > 3 && t.startsWith('表<') && t.endsWith('>'));
}

export function tableElem(t) {
  if (!isTableType(t) || t === '表') return '';
  return t.slice(2, -1);
}

export function isRecordSignature(t) {
  return t.startsWith('记录{') && t.endsWith('}');
}

export function parseRecordSignature(t) {
  const inner = t.slice(3, -1);
  if (inner.length === 0) return [];
  return inner.split(',').map((item) => {
    const idx = item.indexOf(':');
    if (idx < 0) return { name: item, type: '任意' };
    return { name: item.slice(0, idx), type: item.slice(idx + 1) };
  });
}

export function isMapSignature(t) {
  return t.length > 5 && t.startsWith('映射{') && t.endsWith('}');
}

export function parseMapSignature(t) {
  const inner = t.slice(3, -1);
  const idx = inner.indexOf(':');
  if (idx < 0) return null;
  const key = inner.slice(0, idx);
  const value = inner.slice(idx + 1);
  return key && value ? [key, value] : null;
}

export function checkProgram(program) {
  new Checker(program).check();
}

class Checker {
  constructor(program) {
    this.program = program;
    this.records = program.records;
    this.enums = program.enums;
    this.maps = program.maps;
    this.currentReturnTypes = [];
  }

  check() {
    for (const fn of this.program.functions) {
      const sig = this.program.functionMap.get(fn.name);
      sig.params = fn.params;
      sig.returnType = '任意';
      for (const p of fn.params) {
        if (p.type && !this.knownType(p.type)) {
          typeError(fn.line, fn.column, `函数“${fn.name}”的参数“${p.name}”使用了未知类型“${p.type}”。`);
        }
      }
    }
    for (const item of this.program.typeOrder) {
      if (item.kind === 'record') this.checkRecordDefinition(this.records.get(item.name));
      else if (item.kind === 'map') this.checkMapDefinition(this.maps.get(item.name));
      else if (item.kind === 'enum') this.checkEnumDefinition(this.enums.get(item.name));
    }
    for (const fn of this.program.functions) this.checkFunction(fn);
    for (const stmt of this.program.body) {
      if (stmt.kind === 'Decl') this.checkStatement(stmt);
    }
    for (const stmt of this.program.body) {
      if (['FunctionDef', 'Decl', 'Comment'].includes(stmt.kind)) continue;
      this.checkStatement(stmt);
    }
  }

  // ---- 类型规则 ----

  knownType(t) {
    if (!t) return false;
    if (isTableType(t)) {
      if (t === '表') return true;
      const elem = tableElem(t);
      return elem.length > 0 && this.knownType(elem);
    }
    if (isMapSignature(t)) {
      const parts = parseMapSignature(t);
      return !!parts && this.knownType(parts[0]) && this.knownType(parts[1]);
    }
    if (isRecordSignature(t)) return parseRecordSignature(t).every((f) => this.knownType(f.type));
    return isBuiltinTypeName(t) || this.records.has(t) || this.enums.has(t) || this.maps.has(t);
  }

  assignable(target, source) {
    if (target === source) return true;
    if (target === '任意' || source === '任意') return true;
    if (target === '数值') return ['数值', '整数', '字节', '长整数'].includes(source);
    if (target === '整数') return source === '整数' || source === '字节';
    if (target === '长整数') return ['长整数', '整数', '字节'].includes(source);
    if (target === '地址') return source === '地址';
    if (target === '表') return isTableType(source);
    if (isTableType(target)) {
      if (!isTableType(source)) return false;
      const te = tableElem(target);
      const se = tableElem(source);
      if (!te || !se) return true;
      return this.assignable(te, se);
    }
    if (target === '记录' && (this.records.has(source) || isRecordSignature(source))) return true;
    if (this.records.has(target) && isRecordSignature(source)) {
      const def = this.records.get(target);
      const sf = parseRecordSignature(source);
      if (sf.length !== def.fields.length) return false;
      return def.fields.every((f, i) => sf[i].name === f.name && this.assignable(f.type, sf[i].type));
    }
    if (isRecordSignature(target) && isRecordSignature(source)) {
      const tf = parseRecordSignature(target);
      const sf = parseRecordSignature(source);
      if (tf.length !== sf.length) return false;
      return tf.every((f, i) => f.name === sf[i].name && this.assignable(f.type, sf[i].type));
    }
    if (target === '映射' && (this.maps.has(source) || isMapSignature(source))) return true;
    if (target === '枚举' && this.enums.has(source)) return true;
    if (this.maps.has(target) && isMapSignature(source)) {
      const def = this.maps.get(target);
      const parts = parseMapSignature(source);
      if (!parts) return false;
      return this.assignable(def.keyType, parts[0]) && this.assignable(def.valueType, parts[1]);
    }
    if (isMapSignature(target) && isMapSignature(source)) {
      const tp = parseMapSignature(target);
      const sp = parseMapSignature(source);
      if (!tp || !sp) return false;
      return this.assignable(tp[0], sp[0]) && this.assignable(tp[1], sp[1]);
    }
    return false;
  }

  isIntFamily(t) {
    return INT_FAMILY.has(t);
  }

  isNumericValueType(t) {
    return NUMERIC_VALUE.has(t);
  }

  intTarget(l, r, fallback = '') {
    if (l === '地址' || r === '地址') return '地址';
    if (l === '长整数' || r === '长整数') return '长整数';
    if (['整数', '字节', '任意'].includes(l) || ['整数', '字节', '任意'].includes(r)) return '整数';
    return fallback;
  }

  canBeInteger(node) {
    if (node.kind !== 'Number' || node.boundType) return false;
    return node.isInt && node.value >= -2147483648 && node.value <= 2147483647;
  }

  relaxTable(sym) {
    if (sym && sym.inferred && isTableType(sym.type)) {
      sym.type = '表';
      return true;
    }
    return false;
  }

  // ---- 字面量绑定 ----

  numberDiagText(v) {
    if (Number.isFinite(v) && Number.isInteger(v) && Math.abs(v) < 1e18) return String(v);
    return String(v);
  }

  bindNumberLiteral(node, target, allowMin = false) {
    if (node.boundType) return;
    const v = node.value;
    const text = this.numberDiagText(v);
    if (!Number.isFinite(v) || !Number.isInteger(v)) {
      typeError(node.line, node.column, `“${target}”需要整数值，却得到“${text}”。`);
    }
    if (target === '字节') {
      if (v < 0 || v > 255) typeError(node.line, node.column, `字节必须在 0 到 255 之间，却得到“${text}”。`);
    } else if (target === '整数') {
      const upper = allowMin ? 2147483648 : 2147483647;
      if (v < -2147483648 || v > upper) {
        typeError(node.line, node.column, `整数必须在 -2147483648 到 2147483647 之间，却得到“${text}”。`);
      }
    } else if (target === '长整数') {
      const upper = allowMin ? 9223372036854775808 : 9223372036854775807;
      if (v < -9223372036854775808 || v > upper) {
        typeError(node.line, node.column, `长整数必须在 -9223372036854775808 到 9223372036854775807 之间，却得到“${text}”。`);
      }
    } else if (target === '地址') {
      if (v < 0 || v > 18446744073709551616) {
        typeError(node.line, node.column, `地址必须在 0 到 18446744073709551615 之间，却得到“${text}”。`);
      }
    }
    node.boundType = target;
  }

  propagateNumericContext(node) {
    if (node.kind === 'Binary' && NUMERIC_VALUE_OPS.has(node.op)) {
      node.numTarget = '数值';
      this.propagateNumericContext(node.left);
      this.propagateNumericContext(node.right);
    } else if (node.kind === 'Unary' && node.op === '负') {
      this.propagateNumericContext(node.operand);
    }
  }

  prepareOffsetLiteral(node) {
    if (node.kind !== 'Number' || node.boundType) return;
    if (node.isInt && node.value > 2147483647) this.bindNumberLiteral(node, '长整数');
    else this.bindNumberLiteral(node, '整数');
  }

  prepareValue(node, target) {
    if (!target || target === '任意') return;
    if (INT_TYPES.has(target)) {
      if (node.kind === 'Number') {
        this.bindNumberLiteral(node, target);
        return;
      }
      if ((target === '整数' || target === '长整数' || target === '地址') &&
        node.kind === 'Binary' && INT_OPS.has(node.op)) {
        node.intTarget = target;
        return;
      }
      if ((target === '整数' || target === '长整数') && node.kind === 'Unary' && node.op === '负' &&
        node.operand.kind === 'Number') {
        this.bindNumberLiteral(node.operand, target, true);
        return;
      }
      return;
    }
    if (target === '数值') {
      if (node.kind === 'Binary' && NUMERIC_VALUE_OPS.has(node.op)) {
        node.numTarget = '数值';
        return;
      }
      if (node.kind === 'Unary' && node.op === '负') {
        this.propagateNumericContext(node.operand);
        return;
      }
      return;
    }
    if (this.records.has(target) && node.kind === 'RecordLiteral' &&
      (node.typeName === null || node.typeName === '记录')) {
      this.checkRecordLiteral(node, target);
      return;
    }
    if (this.maps.has(target) && node.kind === 'MapLiteral' && !node.namedType) {
      this.checkMapLiteral(node, target);
      return;
    }
    if (this.enums.has(target) && node.kind === 'EnumLiteral' && !node.namedType) {
      this.checkEnumLiteral(node, target);
    }
  }

  // ---- 记录、映射、枚举 ----

  checkRecordDefinition(def) {
    for (const field of def.fields) {
      if (!this.knownType(field.type)) {
        typeError(def.line, def.column, `记录“${def.name}”的字段“${field.name}”使用了未知类型“${field.type}”。`);
      }
    }
  }

  checkMapDefinition(def) {
    if (!this.knownType(def.keyType)) {
      typeError(def.line, def.column, `映射“${def.name}”的键类型使用了未知类型“${def.keyType}”。`);
    } else if (!MAP_KEY_TYPES.has(def.keyType)) {
      typeError(def.line, def.column, `映射“${def.name}”的键类型应为数值、整数、字节、文本或任意。`);
    }
    if (!this.knownType(def.valueType)) {
      typeError(def.line, def.column, `映射“${def.name}”的值类型使用了未知类型“${def.valueType}”。`);
    }
  }

  checkEnumDefinition(def) {
    if (def.cases.length === 0) typeError(def.line, def.column, `枚举“${def.name}”应至少有一个案例。`);
  }

  checkRecordLiteral(node, recName) {
    const def = this.records.get(recName);
    if (!def) {
      typeError(node.line, node.column, `未知记录类型“${recName}”。`);
      return;
    }
    if (node.fields.length !== def.fields.length) {
      typeError(node.line, node.column, `记录“${recName}”需要 ${def.fields.length} 个字段，却得到 ${node.fields.length} 个。`);
    }
    const seen = new Set();
    for (const f of node.fields) {
      if (seen.has(f.name)) typeError(node.line, node.column, `记录“${recName}”的字段“${f.name}”重复定义。`);
      seen.add(f.name);
      if (!def.fields.some((d) => d.name === f.name)) {
        typeError(node.line, node.column, `记录“${recName}”没有字段“${f.name}”。`);
      }
    }
    const ordered = [];
    for (const d of def.fields) {
      const f = node.fields.find((x) => x.name === d.name);
      if (!f) {
        typeError(node.line, node.column, `记录“${recName}”缺少字段“${d.name}”。`);
        continue;
      }
      this.prepareValue(f.value, d.type);
      const actual = this.infer(f.value);
      if (!this.assignable(d.type, actual)) {
        typeError(f.value.line, f.value.column, `类型不匹配：记录“${recName}”的字段“${d.name}”应为“${d.type}”，却得到“${actual}”。`);
      }
      ordered.push({ name: d.name, value: f.value });
    }
    node.fields = ordered;
    node.recordName = recName;
  }

  checkEnumLiteral(node, enumName) {
    const def = this.enums.get(enumName);
    if (!def) {
      typeError(node.line, node.column, `未知枚举类型“${enumName}”。`);
      return;
    }
    if (!def.cases.includes(node.caseName)) {
      typeError(node.line, node.column, `枚举“${enumName}”没有案例“${node.caseName}”。`);
    }
    node.resolvedType = enumName;
  }

  checkMapLiteral(node, mapName) {
    const def = this.maps.get(mapName);
    if (!def) {
      typeError(node.line, node.column, `未知映射类型“${mapName}”。`);
      return;
    }
    for (const entry of node.entries) {
      this.prepareValue(entry.key, def.keyType);
      const kt = this.infer(entry.key);
      if (!this.assignable(def.keyType, kt)) {
        typeError(entry.key.line, entry.key.column, `类型不匹配：映射“${mapName}”的键应为“${def.keyType}”，却得到“${kt}”。`);
      }
      this.prepareValue(entry.value, def.valueType);
      const vt = this.infer(entry.value);
      if (!this.assignable(def.valueType, vt)) {
        typeError(entry.value.line, entry.value.column, `类型不匹配：映射“${mapName}”的值应为“${def.valueType}”，却得到“${vt}”。`);
      }
    }
    node.mapName = mapName;
  }

  // ---- 函数与语句 ----

  checkFunction(fn) {
    const old = this.currentReturnTypes;
    this.currentReturnTypes = [];
    this.checkBlock(fn.body);
    const types = this.currentReturnTypes;
    let ret = '空';
    if (types.length > 0) {
      ret = types[0];
      for (const t of types) {
        if (t !== ret) {
          ret = '任意';
          break;
        }
      }
    }
    const sig = this.program.functionMap.get(fn.name);
    sig.returnType = ret;
    this.currentReturnTypes = old;
  }

  checkBlock(block) {
    for (const stmt of block.body) this.checkStatement(stmt);
  }

  checkStatement(stmt) {
    switch (stmt.kind) {
      case 'Decl': {
        const type = stmt.type;
        if (type && !this.knownType(type)) typeError(stmt.line, stmt.column, `未知类型“${type}”。`);
        if (stmt.init && type) {
          if (isTableType(type) && tableElem(type) && stmt.init.kind === 'TableLiteral') {
            stmt.init.elemTarget = tableElem(type);
          }
          this.prepareValue(stmt.init, type);
        }
        let source;
        if (stmt.init) source = this.infer(stmt.init);
        else if (type && isTableType(type)) source = type;
        else source = '空';
        const target = type || '任意';
        if (type && !this.assignable(target, source)) {
          typeError(stmt.line, stmt.column, `类型不匹配：变量“${stmt.name}”声明为“${target}”，却得到“${source}”。`);
        }
        const sym = stmt.symbol;
        if (sym) {
          if (type) sym.type = type;
          else if (stmt.init) {
            const init = stmt.init;
            if (init.kind === 'RecordLiteral' && init.namedType) sym.type = source;
            else if (isTableType(source) && tableElem(source)) {
              sym.type = source;
              sym.inferred = true;
            } else if (isRecordSignature(source)) {
              sym.type = source;
              sym.inferred = true;
            } else if (isMapSignature(source)) {
              sym.type = source;
              sym.inferred = true;
            } else if (this.enums.has(source)) {
              sym.type = source;
            } else if (init.kind === 'MapLiteral' && init.namedType) {
              sym.type = source;
            }
          }
        }
        return;
      }
      case 'Assign': {
        const sym = stmt.symbol;
        const target = sym && sym.type ? sym.type : '任意';
        this.prepareValue(stmt.value, target);
        const source = this.infer(stmt.value);
        if (!this.assignable(target, source)) {
          if (isTableType(target) && isTableType(source) && this.relaxTable(sym)) return;
          typeError(stmt.line, stmt.column, `类型不匹配：变量“${stmt.name}”声明为“${target}”，却得到“${source}”。`);
        }
        return;
      }
      case 'AddAssign': {
        const sym = stmt.symbol;
        const target = sym && sym.type ? sym.type : '任意';
        const bin = stmt.value;
        if (isTableType(target)) {
          const elem = tableElem(target);
          const valueType = this.infer(bin.right);
          if (elem && !this.assignable(elem, valueType)) {
            if (!this.relaxTable(sym)) {
              typeError(bin.right.line, bin.right.column, `类型不匹配：“${bin.op}”的值应为“${elem}”，却得到“${valueType}”。`);
            }
          }
          return;
        }
        this.prepareValue(bin, target);
        const source = this.infer(bin);
        if (!this.assignable(target, source)) {
          typeError(stmt.line, stmt.column, `类型不匹配：变量“${stmt.name}”声明为“${target}”，却得到“${source}”。`);
        }
        return;
      }
      case 'Output':
        for (const arg of stmt.args) this.infer(arg);
        return;
      case 'ExprStmt':
        this.infer(stmt.expr);
        return;
      case 'If':
        this.infer(stmt.cond);
        this.checkBlock(stmt.then);
        if (stmt.else) this.checkBlock(stmt.else);
        return;
      case 'While':
        this.infer(stmt.cond);
        this.checkBlock(stmt.body);
        return;
      case 'ForRange': {
        const startType = this.infer(stmt.start);
        const endType = this.infer(stmt.end);
        this.requireNumeric(stmt.start, startType, '计数循环的起点');
        this.requireNumeric(stmt.end, endType, '计数循环的终点');
        this.checkBlock(stmt.body);
        return;
      }
      case 'ForEach': {
        const t = this.infer(stmt.iterable);
        this.requireTable(stmt.iterable, t, '遍历循环');
        const elem = tableElem(t);
        if (elem && stmt.symbol) stmt.symbol.type = elem;
        this.checkBlock(stmt.body);
        return;
      }
      case 'Return': {
        const t = this.infer(stmt.value);
        this.currentReturnTypes.push(t);
        return;
      }
      case 'Break':
      case 'Continue':
      case 'Comment':
        return;
      default:
        return;
    }
  }

  requireNumeric(node, type, desc) {
    if (!this.isNumericValueType(type)) {
      typeError(node.line, node.column, `类型不匹配：${desc}需要数值、整数、长整数或字节，却得到“${type}”。`);
    }
  }

  requireTable(node, type, desc) {
    if (!(isTableType(type) || type === '任意')) {
      typeError(node.line, node.column, `类型不匹配：${desc}需要表，却得到“${type}”。`);
    }
  }

  // ---- 表达式推断 ----

  infer(node) {
    const t = this.inferNode(node);
    node.inferType = t;
    return t;
  }

  inferNode(node) {
    switch (node.kind) {
      case 'Number':
        return node.boundType || '数值';
      case 'String':
        return '文本';
      case 'Bool':
        return '真伪';
      case 'Null':
        return '空';
      case 'Const':
        return '数值';
      case 'Var': {
        const sym = node.symbol;
        return sym && sym.type ? sym.type : '任意';
      }
      case 'TableLiteral': {
        if (node.elemTarget) {
          for (const el of node.elements) {
            this.prepareValue(el, node.elemTarget);
            const t = this.infer(el);
            if (!this.assignable(node.elemTarget, t)) {
              typeError(el.line, el.column, `类型不匹配：表元素应为“${node.elemTarget}”，却得到“${t}”。`);
            }
          }
          return `表<${node.elemTarget}>`;
        }
        if (node.elements.length === 0) return '表';
        let elemType = null;
        let same = true;
        for (let i = 0; i < node.elements.length; i++) {
          const t = this.infer(node.elements[i]);
          if (i === 0) elemType = t;
          else if (t !== elemType) same = false;
        }
        if (!same || elemType === '任意') return '表';
        return `表<${elemType}>`;
      }
      case 'RecordLiteral': {
        if (node.recordName) return node.recordName;
        if (node.typeName && this.records.has(node.typeName)) {
          this.checkRecordLiteral(node, node.typeName);
          return node.typeName;
        }
        if (node.typeName && node.typeName !== '记录') {
          typeError(node.line, node.column, `未知记录类型“${node.typeName}”。`);
        }
        const fields = [];
        for (const f of node.fields) {
          if (fields.some((x) => x.name === f.name)) {
            typeError(node.line, node.column, `记录字面量的字段“${f.name}”重复定义。`);
          }
          fields.push({ name: f.name, type: this.infer(f.value) });
        }
        return `记录{${fields.map((f) => `${f.name}:${f.type}`).join(',')}}`;
      }
      case 'EnumLiteral': {
        if (node.resolvedType) return node.resolvedType;
        if (node.typeName) {
          this.checkEnumLiteral(node, node.typeName);
          return node.typeName;
        }
        const candidates = [];
        for (const [name, def] of this.enums) {
          if (def.cases.includes(node.caseName)) candidates.push(name);
        }
        if (candidates.length === 0) {
          typeError(node.line, node.column, `没有名为“${node.caseName}”的枚举案例。`);
        }
        if (candidates.length > 1) {
          typeError(node.line, node.column, `枚举案例“${node.caseName}”属于多个枚举类型，需要目标枚举类型。`);
        }
        node.resolvedType = candidates[0];
        return candidates[0];
      }
      case 'MapLiteral': {
        if (node.mapName) return node.mapName;
        if (node.typeName && this.maps.has(node.typeName)) {
          this.checkMapLiteral(node, node.typeName);
          return node.typeName;
        }
        if (node.entries.length === 0) {
          if (node.typeName) typeError(node.line, node.column, `未知映射类型“${node.typeName}”。`);
          return '映射';
        }
        const firstKey = this.infer(node.entries[0].key);
        const firstValue = this.infer(node.entries[0].value);
        let same = true;
        for (let i = 1; i < node.entries.length; i++) {
          if (this.infer(node.entries[i].key) !== firstKey) same = false;
          if (this.infer(node.entries[i].value) !== firstValue) same = false;
        }
        if (!same) return '映射';
        return `映射{${firstKey}:${firstValue}}`;
      }
      case 'Unary': {
        if (node.op === '负') {
          const t = this.infer(node.operand);
          if (!this.isNumericValueType(t)) {
            typeError(node.line, node.column, `类型不匹配：“负”需要数值、整数、长整数或字节，却得到“${t}”。`);
          }
          if (t === '长整数') return '长整数';
          if (t === '整数' || t === '字节') return '整数';
          return '数值';
        }
        if (node.op === '取反') {
          if (node.operand.kind === 'Number') this.prepareValue(node.operand, '整数');
          const t = this.infer(node.operand);
          if (!this.isIntFamily(t)) {
            typeError(node.line, node.column, `类型不匹配：“取反”需要整数、长整数、地址或字节，却得到“${t}”。`);
          }
          if (t === '长整数') return '长整数';
          if (t === '地址') return '地址';
          return '整数';
        }
        this.infer(node.operand);
        return '真伪';
      }
      case 'Binary':
        return this.inferBinary(node);
      case 'TypeTest': {
        const leftType = this.infer(node.expr);
        if (leftType === '任意' || leftType === '记录' || leftType === '映射' || leftType === '枚举') {
          node.folded = null;
        } else {
          node.folded = leftType === node.typeName;
        }
        return '真伪';
      }
      case 'Call':
        return this.inferCall(node);
      default:
        return '任意';
    }
  }

  inferBinary(node) {
    const op = node.op;
    const intCtx = node.intTarget === '整数' || node.intTarget === '长整数' || node.intTarget === '地址';
    if (intCtx && BIT_OPS.has(op)) {
      this.prepareValue(node.left, node.intTarget);
      this.prepareValue(node.right, node.intTarget);
    } else if (intCtx && INT_OPS.has(op)) {
      if (node.intTarget === '地址') {
        if (node.left.kind === 'Number') this.prepareOffsetLiteral(node.left);
        if (node.right.kind === 'Number') this.prepareOffsetLiteral(node.right);
      } else {
        this.prepareValue(node.left, node.intTarget);
        this.prepareValue(node.right, node.intTarget);
      }
    }
    let L = this.infer(node.left);
    let R = this.infer(node.right);

    if (BIT_OPS.has(op)) {
      let target = this.intTarget(L, R);
      if (!target) target = this.bitLiteralTarget(node);
      if (!target) target = '整数';
      this.prepareValue(node.left, target);
      this.prepareValue(node.right, target);
      L = this.infer(node.left);
      R = this.infer(node.right);
      if (!this.isIntFamily(L) || !this.isIntFamily(R)) {
        typeError(node.line, node.column, `类型不匹配：“${op}”需要整数、长整数、地址或字节，却得到“${L}”和“${R}”。`);
      }
      return this.intTarget(L, R, '整数');
    }

    switch (op) {
      case '加入':
      case '追加':
      case '加':
        if (isTableType(L) || isTableType(R) || L === '文本' || R === '文本') return '文本';
        return this.inferNumericOp(node, L, R, true);
      case '减':
      case '乘':
      case '除以':
      case '除':
      case '余':
        return this.inferNumericOp(node, L, R, false);
      case '幂':
        this.requireNumeric(node.left, L, '“幂”');
        this.requireNumeric(node.right, R, '“幂”');
        return '数值';
      case '大于':
      case '小于':
      case '大于等于':
      case '小于等于':
        if (!COMPARABLE.has(L) || !COMPARABLE.has(R)) {
          typeError(node.line, node.column, `类型不匹配：比较大小需要数值、整数、长整数、地址、字节或文本，却得到“${L}”和“${R}”。`);
        }
        return '真伪';
      case '等于':
      case '不等于':
      case '且':
      case '或':
      case '异或':
        return '真伪';
      default:
        return '任意';
    }
  }

  bitLiteralTarget(node) {
    let hasValue = false;
    let over32 = false;
    let over63 = false;
    for (const child of [node.left, node.right]) {
      if (child.kind !== 'Number' || !child.isInt) continue;
      hasValue = true;
      if (child.value > 2147483647) over32 = true;
      if (child.value > 9223372036854775807) over63 = true;
    }
    if (!hasValue) return '';
    if (over63) return '地址';
    if (over32) return '长整数';
    return '整数';
  }

  inferNumericOp(node, L, R, keepAny) {
    const op = node.op;
    if (node.numTarget === '数值') {
      this.propagateNumericContext(node.left);
      this.propagateNumericContext(node.right);
      const l = this.infer(node.left);
      const r = this.infer(node.right);
      if (this.isNumericValueType(l) && this.isNumericValueType(r)) return '数值';
      typeError(node.line, node.column, `类型不匹配：“${op}”需要数值、整数、长整数或字节，却得到“${l}”和“${r}”。`);
    }
    const leftAddr = L === '地址';
    const rightAddr = R === '地址';
    if (leftAddr || rightAddr) {
      if (op === '加' || op === '减') {
        if (!leftAddr && node.left.kind === 'Number') this.prepareOffsetLiteral(node.left);
        if (!rightAddr && node.right.kind === 'Number') this.prepareOffsetLiteral(node.right);
        L = this.infer(node.left);
        R = this.infer(node.right);
      }
      if (op === '加' && (this.isIntFamily(L)) && (this.isIntFamily(R))) return '地址';
      if (op === '减' && leftAddr && rightAddr) return '长整数';
      if (op === '减' && leftAddr && this.isIntFamily(R)) return '地址';
      typeError(node.line, node.column, `类型不匹配：地址只支持加法与减法，却得到“${L}”和“${R}”。`);
    }
    if (node.intTarget === '长整数') {
      this.prepareValue(node.left, '长整数');
      this.prepareValue(node.right, '长整数');
      L = this.infer(node.left);
      R = this.infer(node.right);
    }
    if (!this.isIntFamily(L) && this.isIntFamily(R) && this.canBeInteger(node.left)) {
      const target = this.intTarget(R, R, '整数');
      this.prepareValue(node.left, target);
      L = this.infer(node.left);
    }
    if (!this.isIntFamily(R) && this.isIntFamily(L) && this.canBeInteger(node.right)) {
      const target = this.intTarget(L, L, '整数');
      this.prepareValue(node.right, target);
      R = this.infer(node.right);
    }
    if (this.isIntFamily(L) && this.isIntFamily(R)) return this.intTarget(L, R, '整数');
    if (keepAny && (L === '任意' || R === '任意')) return '任意';
    if (this.isNumericValueType(L) && this.isNumericValueType(R)) return '数值';
    typeError(node.line, node.column, `类型不匹配：“${op}”需要数值、整数、长整数或字节，却得到“${L}”和“${R}”。`);
    return '数值';
  }

  inferCall(node) {
    const ref = node.ref;
    if (ref && ref.kind === 'user') {
      const sig = ref.sig;
      const params = sig.params || [];
      for (let i = 0; i < node.args.length; i++) {
        if (i < params.length) {
          const pType = params[i].type || '任意';
          this.prepareValue(node.args[i], pType);
          const actual = this.infer(node.args[i]);
          if (!this.assignable(pType, actual)) {
            typeError(node.args[i].line, node.args[i].column, `类型不匹配：函数“${node.name}”的第 ${i + 1} 个参数应为“${pType}”，却得到“${actual}”。`);
          }
        } else {
          this.infer(node.args[i]);
        }
      }
      return sig.returnType || '任意';
    }
    if (ref && ref.kind === 'stdlib') {
      const sig = STDLIB_SIGNATURES[ref.name];
      if (sig) {
        for (let i = 0; i < node.args.length && i < sig.params.length; i++) {
          const pType = sig.params[i];
          this.prepareValue(node.args[i], pType);
          const actual = this.infer(node.args[i]);
          if (!this.assignable(pType, actual)) {
            typeError(node.args[i].line, node.args[i].column, `类型不匹配：函数“${node.name}”的第 ${i + 1} 个参数应为“${pType}”，却得到“${actual}”。`);
          }
        }
        for (let i = sig.params.length; i < node.args.length; i++) this.infer(node.args[i]);
        return sig.ret;
      }
    }
    return this.inferBuiltinCall(node);
  }

  checkParam(node, idx, expected) {
    if (idx >= node.args.length) return;
    const actual = this.infer(node.args[idx]);
    if (!this.assignable(expected, actual)) {
      typeError(node.args[idx].line, node.args[idx].column, `类型不匹配：“${node.name}”的第 ${idx + 1} 个参数应为“${expected}”，却得到“${actual}”。`);
    }
  }

  checkParamOneOf(node, idx, expectedList) {
    if (idx >= node.args.length) return;
    const actual = this.infer(node.args[idx]);
    if (actual === '任意' || expectedList.some((t) => this.assignable(t, actual))) return;
    const names = expectedList.map((t) => `“${t}”`).join('或');
    typeError(node.args[idx].line, node.args[idx].column, `类型不匹配：“${node.name}”的第 ${idx + 1} 个参数应为${names}，却得到“${actual}”。`);
  }

  fieldNameLiteral(node, callName) {
    if (node.kind !== 'String') {
      typeError(node.line, node.column, `“${callName}”的字段名应为字符串字面量。`);
      return '';
    }
    if (node.value.length === 0) {
      typeError(node.line, node.column, `“${callName}”的字段名不能是空字符串。`);
      return '';
    }
    return node.value;
  }

  lookupRecordField(recType, field, srcNode) {
    if (this.enums.has(recType)) {
      typeError(srcNode.line, srcNode.column, `枚举“${recType}”没有载荷字段“${field}”。`);
      return null;
    }
    if (this.records.has(recType)) {
      const def = this.records.get(recType);
      const f = def.fields.find((x) => x.name === field);
      if (!f) {
        typeError(srcNode.line, srcNode.column, `记录“${recType}”没有字段“${field}”。`);
        return null;
      }
      return { type: f.type };
    }
    if (isRecordSignature(recType)) {
      const fields = parseRecordSignature(recType);
      const f = fields.find((x) => x.name === field);
      if (!f) {
        typeError(srcNode.line, srcNode.column, `记录“${recType}”没有字段“${field}”。`);
        return null;
      }
      return { type: f.type };
    }
    if (recType === '记录') {
      typeError(srcNode.line, srcNode.column, '“记录”没有字段布局；字段访问需要具名记录或结构记录。');
      return null;
    }
    typeError(srcNode.line, srcNode.column, `类型不匹配：字段访问需要记录，却得到“${recType}”。`);
    return null;
  }

  mapKeyValueTypes(mapType, srcNode, callName) {
    if (mapType === '任意') return ['任意', '任意'];
    if (isMapSignature(mapType)) {
      const parts = parseMapSignature(mapType);
      if (parts) return parts;
    }
    if (this.maps.has(mapType)) {
      const def = this.maps.get(mapType);
      return [def.keyType, def.valueType];
    }
    typeError(srcNode.line, srcNode.column, `类型不匹配：“${callName}”需要映射，却得到“${mapType}”。`);
    return ['任意', '任意'];
  }

  inferBuiltinCall(node) {
    const name = node.name;
    const args = node.args;
    if (UNSUPPORTED_BUILTINS.has(name)) {
      throw new YayanError('Y4001', `实验场暂不支持“${name}”函数。`, node.line, node.column);
    }
    switch (name) {
      case '长度':
        this.checkParamOneOf(node, 0, ['文本', '表']);
        return '数值';
      case '文本':
        if (args.length > 0) this.infer(args[0]);
        return '文本';
      case '数值':
        if (args.length > 0) this.infer(args[0]);
        return '数值';
      case '整数':
        this.checkParam(node, 0, '数值');
        return '整数';
      case '长整数':
        this.checkParamOneOf(node, 0, ['数值', '整数', '长整数', '字节', '地址']);
        return '长整数';
      case '地址':
        this.checkParamOneOf(node, 0, ['整数', '长整数', '地址', '字节']);
        return '地址';
      case '字节':
        this.checkParam(node, 0, '数值');
        return '字节';
      case '类型':
        if (args.length > 0) this.infer(args[0]);
        return '文本';
      case '项': {
        if (args.length === 0) return '任意';
        const table = this.infer(args[0]);
        this.requireTable(args[0], table, '“项”');
        this.checkParam(node, 1, '数值');
        const elem = tableElem(table);
        return elem || '任意';
      }
      case '置项': {
        if (args.length === 0) return '空';
        const table = this.infer(args[0]);
        this.requireTable(args[0], table, '“置项”');
        this.checkParam(node, 1, '数值');
        if (args.length > 2) {
          const elem = tableElem(table);
          if (elem) {
            this.prepareValue(args[2], elem);
            const actual = this.infer(args[2]);
            if (!this.assignable(elem, actual)) {
              if (!this.relaxTable(args[0].symbol)) {
                typeError(args[2].line, args[2].column, `类型不匹配：“置项”的第 3 个参数应为“${elem}”，却得到“${actual}”。`);
              }
            }
          } else {
            this.infer(args[2]);
          }
        }
        return '空';
      }
      case '取字段': {
        if (args.length !== 2) {
          typeError(node.line, node.column, '“取字段”需要记录与字段名两个参数。');
          return '任意';
        }
        const recType = this.infer(args[0]);
        const field = this.fieldNameLiteral(args[1], '取字段');
        if (!field) return '任意';
        const info = this.lookupRecordField(recType, field, args[1]);
        return info ? info.type : '任意';
      }
      case '置字段': {
        if (args.length !== 3) {
          typeError(node.line, node.column, '“置字段”需要记录、字段名与值三个参数。');
          return '空';
        }
        const recType = this.infer(args[0]);
        const field = this.fieldNameLiteral(args[1], '置字段');
        if (!field) return '空';
        const info = this.lookupRecordField(recType, field, args[1]);
        if (!info) return '空';
        this.prepareValue(args[2], info.type);
        const actual = this.infer(args[2]);
        if (!this.assignable(info.type, actual)) {
          typeError(args[2].line, args[2].column, `类型不匹配：记录“${recType}”的字段“${field}”应为“${info.type}”，却得到“${actual}”。`);
        }
        return '空';
      }
      case '取映射': {
        if (args.length !== 2) {
          typeError(node.line, node.column, '“取映射”需要映射与键两个参数。');
          return '任意';
        }
        const mapType = this.infer(args[0]);
        const [kt, vt] = this.mapKeyValueTypes(mapType, args[0], '取映射');
        this.prepareValue(args[1], kt);
        const actual = this.infer(args[1]);
        if (!this.assignable(kt, actual)) {
          typeError(args[1].line, args[1].column, `类型不匹配：映射“${mapType}”的键应为“${kt}”，却得到“${actual}”。`);
        }
        return vt;
      }
      case '置映射': {
        if (args.length !== 3) {
          typeError(node.line, node.column, '“置映射”需要映射、键与值三个参数。');
          return '空';
        }
        const mapType = this.infer(args[0]);
        const [kt, vt] = this.mapKeyValueTypes(mapType, args[0], '置映射');
        this.prepareValue(args[1], kt);
        const actualKey = this.infer(args[1]);
        if (!this.assignable(kt, actualKey)) {
          typeError(args[1].line, args[1].column, `类型不匹配：映射“${mapType}”的键应为“${kt}”，却得到“${actualKey}”。`);
        }
        this.prepareValue(args[2], vt);
        const actualValue = this.infer(args[2]);
        if (!this.assignable(vt, actualValue)) {
          typeError(args[2].line, args[2].column, `类型不匹配：映射“${mapType}”的值应为“${vt}”，却得到“${actualValue}”。`);
        }
        return '空';
      }
      case '映射含键': {
        if (args.length !== 2) {
          typeError(node.line, node.column, '“映射含键”需要映射与键两个参数。');
          return '真伪';
        }
        const mapType = this.infer(args[0]);
        const [kt] = this.mapKeyValueTypes(mapType, args[0], '映射含键');
        this.prepareValue(args[1], kt);
        const actual = this.infer(args[1]);
        if (!this.assignable(kt, actual)) {
          typeError(args[1].line, args[1].column, `类型不匹配：映射“${mapType}”的键应为“${kt}”，却得到“${actual}”。`);
        }
        return '真伪';
      }
      case '映射长度': {
        if (args.length !== 1) {
          typeError(node.line, node.column, '“映射长度”需要一个映射参数。');
          return '数值';
        }
        const mapType = this.infer(args[0]);
        this.mapKeyValueTypes(mapType, args[0], '映射长度');
        return '数值';
      }
      case '映射键':
      case '映射值': {
        if (args.length !== 1) {
          typeError(node.line, node.column, `“${name}”需要一个映射参数。`);
          return '表';
        }
        const mapType = this.infer(args[0]);
        const [kt, vt] = this.mapKeyValueTypes(mapType, args[0], name);
        const elem = name === '映射键' ? kt : vt;
        return elem === '任意' ? '表' : `表<${elem}>`;
      }
      case '枚举名':
      case '枚举序': {
        if (args.length !== 1) {
          typeError(node.line, node.column, `“${name}”需要一个枚举参数。`);
          return name === '枚举名' ? '文本' : '数值';
        }
        const t = this.infer(args[0]);
        if (t !== '任意' && !this.enums.has(t)) {
          typeError(args[0].line, args[0].column, `类型不匹配：“${name}”需要枚举，却得到“${t}”。`);
        }
        return name === '枚举名' ? '文本' : '数值';
      }
      case '开方':
      case '绝对值':
      case '向下取整':
      case '向上取整':
      case '四舍五入':
      case '正弦':
      case '余弦':
      case '正切':
        this.checkParam(node, 0, '数值');
        return '数值';
      case '最大值':
      case '最小值':
        this.checkParam(node, 0, '数值');
        this.checkParam(node, 1, '数值');
        return '数值';
      case '随机数':
      case '命令行参数个数':
        return '数值';
      case '命令行参数':
        return '表';
      case '断言':
        if (args.length > 0) this.infer(args[0]);
        return '空';
      default:
        for (const arg of args) this.infer(arg);
        return '任意';
    }
  }
}
