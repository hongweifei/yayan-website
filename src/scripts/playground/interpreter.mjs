// 雅言实验场解释器入口。
// 导出 runYayan(source, options)：
//   成功返回 { ok: true, output: string[], steps: number }
//   失败返回 { ok: false, output: string[], error: { code, message, line, column } }
// options: { maxSteps = 200000, maxOutputLines = 1000 }

import { parseProgram } from './parser.mjs';
import { checkProgram } from './checker.mjs';
import { Runtime } from './runtime.mjs';
import { YayanError } from './diagnostics.mjs';

const CHINESE_NAMES = new Set(['中文', '汉语', 'chinese', 'zh']);
const OTHER_LANGUAGES = new Set([
  '英文', '英语', 'english', 'en', '日文', '日语', 'japanese', 'ja',
]);

function preprocess(source) {
  let text = String(source ?? '');
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  let nl = 0;
  while (nl < text.length && text[nl] !== '\n' && text[nl] !== '\r') nl++;
  const firstLine = text.slice(0, nl);
  let decl = null;
  for (const prefix of ['#语言', '#language']) {
    if (firstLine.startsWith(prefix)) {
      decl = firstLine.slice(prefix.length).trim();
      break;
    }
  }
  if (decl === null) return text;
  if (decl.length === 0) throw new YayanError('Y4001', '语言指令之后应写语言名称。', 1, 1);
  if (CHINESE_NAMES.has(decl)) return ' '.repeat(firstLine.length) + text.slice(nl);
  if (OTHER_LANGUAGES.has(decl)) {
    throw new YayanError('Y4001', `实验场暂不支持“#语言 ${decl}”的源码，目前只支持中文。`, 1, 1);
  }
  throw new YayanError('Y4001', `未知的源码语言“${decl}”。可用语言：中文、英文、日文。`, 1, 1);
}

export function runYayan(source, options = {}) {
  const maxSteps = Number.isFinite(options.maxSteps) && options.maxSteps > 0 ? Math.floor(options.maxSteps) : 200000;
  const maxOutputLines = Number.isFinite(options.maxOutputLines) && options.maxOutputLines >= 0
    ? Math.floor(options.maxOutputLines) : 1000;
  let runtime = null;
  try {
    const text = preprocess(source);
    const program = parseProgram(text);
    checkProgram(program);
    runtime = new Runtime({ maxSteps, maxOutputLines });
    const steps = runtime.run(program);
    return { ok: true, output: runtime.output, steps };
  } catch (err) {
    const output = runtime ? runtime.output : [];
    if (err instanceof YayanError) {
      return {
        ok: false,
        output,
        error: { code: err.code, message: err.message, line: err.line, column: err.column },
      };
    }
    return {
      ok: false,
      output,
      error: {
        code: 'R0001',
        message: `内部错误：${err && err.message ? err.message : String(err)}`,
        line: 1,
        column: 1,
      },
    };
  }
}

export default { runYayan };
