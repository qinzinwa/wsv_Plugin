/**
 * 语句级解析：把一条 WSV 语句拆解为结构化信息。
 *
 * 支持识别：
 *   - 嵌入行            `@ @<对象>.成员`
 *   - 调用              `输出流1.写对象 (参数)`
 *   - 赋值              `位置 = 最小化`
 *   - 返回              `返回 (0)`
 *   - 条件 / 循环       `如果 (a == b)` / `否则 (...)` / `循环 (...)`
 *   - 成员访问          `来源对象.标记`
 *
 * 本模块为纯函数，便于单测。
 */

export type StatementKind =
  | 'embed'
  | 'call'
  | 'assign'
  | 'return'
  | 'condition'
  | 'loop'
  | 'block'
  | 'other';

export interface ParsedStatement {
  kind: StatementKind;
  /** 原始文本 */
  raw: string;
  /** 0 基行号 */
  line: number;
  /** 调用/赋值/成员访问的接收者 */
  receiver?: string;
  /** 被访问的成员名 */
  member?: string;
  /** 实参列表 */
  args?: string[];
  /** 运算符（= / == / != 等） */
  operator?: string;
  /** 赋值左值 */
  left?: string;
  /** 赋值右值 */
  right?: string;
  /** 条件表达式（条件 / 循环） */
  condition?: string;
}

const KEYWORDS_CONDITION = ['如果', '否则如果', '否则'];
const KEYWORDS_LOOP = ['循环', '重复循环'];

/** 去掉行尾注释（// 之后的内容），但不影响字符串内部 */
export function stripLineComment(text: string): string {
  let quote = '';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote) {
      if (c === '\\') {
        i++;
        continue;
      }
      if (c === quote) {
        quote = '';
      }
      continue;
    }
    if (c === '"' || c === "'") {
      quote = c;
      continue;
    }
    if (c === '/' && text[i + 1] === '/') {
      return text.slice(0, i).trimEnd();
    }
  }
  return text;
}

/** 提取最外层括号内的内容 */
export function extractParens(text: string): { inner: string; start: number; end: number } | undefined {
  const open = text.indexOf('(');
  if (open < 0) {
    return undefined;
  }
  let depth = 0;
  let quote = '';
  for (let i = open; i < text.length; i++) {
    const c = text[i];
    if (quote) {
      if (c === '\\') {
        i++;
        continue;
      }
      if (c === quote) {
        quote = '';
      }
      continue;
    }
    if (c === '"' || c === "'") {
      quote = c;
      continue;
    }
    if (c === '(') {
      depth++;
    } else if (c === ')') {
      depth--;
      if (depth === 0) {
        return { inner: text.slice(open + 1, i), start: open, end: i };
      }
    }
  }
  return undefined;
}

/** 按顶层逗号切分参数 */
export function splitArgs(text: string): string[] {
  const args: string[] = [];
  let depth = 0;
  let quote = '';
  let current = '';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote) {
      current += c;
      if (c === '\\' && i + 1 < text.length) {
        current += text[++i];
        continue;
      }
      if (c === quote) {
        quote = '';
      }
      continue;
    }
    if (c === '"' || c === "'") {
      quote = c;
      current += c;
      continue;
    }
    if (c === '(' || c === '[') {
      depth++;
      current += c;
      continue;
    }
    if (c === ')' || c === ']') {
      depth--;
      current += c;
      continue;
    }
    if (c === ',' && depth === 0) {
      args.push(current.trim());
      current = '';
      continue;
    }
    current += c;
  }
  if (current.trim()) {
    args.push(current.trim());
  }
  return args;
}

/** 找到最外层的运算符位置（忽略括号与字符串） */
function findTopLevelOperator(text: string, operators: string[]): { op: string; index: number } | undefined {
  let depth = 0;
  let quote = '';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote) {
      if (c === '\\') {
        i++;
        continue;
      }
      if (c === quote) {
        quote = '';
      }
      continue;
    }
    if (c === '"' || c === "'") {
      quote = c;
      continue;
    }
    if (c === '(' || c === '[') {
      depth++;
      continue;
    }
    if (c === ')' || c === ']') {
      depth--;
      continue;
    }
    if (depth !== 0) {
      continue;
    }
    for (const op of operators) {
      if (text.startsWith(op, i)) {
        return { op, index: i };
      }
    }
  }
  return undefined;
}

const IDENT = /^[A-Za-z_一-龥][\w一-龥]*(?:\.[A-Za-z_一-龥][\w一-龥]*)*$/;

export function parseStatement(content: string, line = 0): ParsedStatement {
  const raw = content.trim();
  const text = stripLineComment(raw).trim();
  const result: ParsedStatement = { kind: 'other', raw, line };

  if (!text) {
    return result;
  }

  // 嵌入行：尝试解析嵌入的 C++ 表达式（如 “(BOOL)@<对象>.close ()”）
  if (text.startsWith('@')) {
    result.kind = 'embed';
    result.raw = raw;
    const expr = text.replace(/^@/, '').trim().replace(/^\([A-Za-z_一-龥]+\)\s*/, '');
    const call = /([@<>\w一-龥.]+)\s*\((.*)\)\s*;?$/.exec(expr);
    if (call) {
      const callee = call[1];
      result.args = splitArgs(call[2]);
      const dot = callee.lastIndexOf('.');
      const rawReceiver = dot > 0 ? callee.slice(0, dot) : '';
      const member = dot > 0 ? callee.slice(dot + 1) : callee;
      result.member = member.replace(/[<>\s]/g, '');
      result.receiver = rawReceiver.replace(/^@/, '').replace(/[<>]/g, '') || undefined;
    }
    return result;
  }

  // 块（单独的花括号）
  if (text === '{' || text === '}') {
    result.kind = 'block';
    return result;
  }

  // 条件
  for (const kw of KEYWORDS_CONDITION) {
    if (text.startsWith(kw)) {
      result.kind = 'condition';
      const parens = extractParens(text);
      result.condition = parens?.inner.trim();
      return result;
    }
  }

  // 循环
  for (const kw of KEYWORDS_LOOP) {
    if (text.startsWith(kw)) {
      result.kind = 'loop';
      const parens = extractParens(text);
      result.condition = parens?.inner.trim();
      return result;
    }
  }

  // 返回
  if (text === '返回' || text.startsWith('返回')) {
    result.kind = 'return';
    const parens = extractParens(text);
    result.right = parens ? parens.inner.trim() : text.replace(/^返回\s*/, '').trim() || undefined;
    return result;
  }

  // 赋值 / 比较
  const assign = findTopLevelOperator(text, ['==', '!=', '>=', '<=', '=']);
  if (assign) {
    result.operator = assign.op;
    result.left = text.slice(0, assign.index).trim();
    result.right = text.slice(assign.index + assign.op.length).trim();
    result.kind = assign.op === '=' ? 'assign' : 'other';
    const target = result.left;
    const dot = target.lastIndexOf('.');
    if (dot > 0) {
      result.receiver = target.slice(0, dot).trim();
      result.member = target.slice(dot + 1).trim();
    }
    return result;
  }

  // 调用
  const parens = extractParens(text);
  if (parens && parens.start === text.lastIndexOf('(')) {
    const callee = text.slice(0, parens.start).trim();
    result.kind = 'call';
    result.args = splitArgs(parens.inner);
    const dot = callee.lastIndexOf('.');
    if (dot > 0) {
      result.receiver = callee.slice(0, dot).trim();
      result.member = callee.slice(dot + 1).trim();
    } else {
      result.member = callee;
    }
    return result;
  }

  // 裸成员访问
  if (IDENT.test(text) && text.includes('.')) {
    const dot = text.lastIndexOf('.');
    result.kind = 'other';
    result.receiver = text.slice(0, dot).trim();
    result.member = text.slice(dot + 1).trim();
    return result;
  }

  return result;
}

/** 从语句列表（AST 节点）构造解析结果 */
export function parseStatements(
  items: { kind: string; content?: string; range: { start: { line: number } } }[],
): ParsedStatement[] {
  const out: ParsedStatement[] = [];
  for (const item of items) {
    if (item.kind === 'statement' && item.content) {
      out.push(parseStatement(item.content, item.range.start.line));
    }
  }
  return out;
}
