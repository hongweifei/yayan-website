// 诊断错误类型与构造辅助。编译期代码以 Y 开头，运行期代码以 R 开头。

export class YayanError extends Error {
  constructor(code, message, line = 1, column = 1) {
    super(message);
    this.name = 'YayanError';
    this.code = code;
    this.line = line;
    this.column = column;
  }
}

export function lexError(line, column, message) {
  throw new YayanError('Y1001', message, line, column);
}

export function syntaxError(line, column, message, code = 'Y2001') {
  throw new YayanError(code, message, line, column);
}

export function typeError(line, column, message) {
  throw new YayanError('Y3001', message, line, column);
}

export function nameError(line, column, message) {
  throw new YayanError('Y3002', message, line, column);
}

export function runtimeError(code, line, column, message) {
  throw new YayanError(code, message, line, column);
}
