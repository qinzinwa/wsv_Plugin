/**
 * 轻量语义检查：语句括号/引号配对、类缺少基础类等。
 *
 * 这些不是语法错误，故以 warning / info 级别提示。
 */

import { DiagnosticSeverity, WsvDiagnostic, WsvItem, WsvProgram } from '../parser/ast';

interface BalanceResult {
  ok: boolean;
  message?: string;
  offset: number;
}

/** 检查语句内容中的括号与引号是否配对 */
export function checkBalance(content: string): BalanceResult | undefined {
  const stack: { ch: string; offset: number }[] = [];
  let quote = '';
  let quoteOffset = 0;

  for (let i = 0; i < content.length; i++) {
    const c = content[i];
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
      quoteOffset = i;
      continue;
    }
    if (c === '(' || c === '[') {
      stack.push({ ch: c, offset: i });
      continue;
    }
    if (c === ')' || c === ']') {
      const top = stack.pop();
      if (!top) {
        return { ok: false, message: `多余的 "${c}"`, offset: i };
      }
      const expected = top.ch === '(' ? ')' : ']';
      if (c !== expected) {
        return { ok: false, message: `括号不匹配：期望 "${expected}"`, offset: i };
      }
    }
  }

  if (quote) {
    return { ok: false, message: '字符串未闭合', offset: quoteOffset };
  }
  if (stack.length) {
    const top = stack[stack.length - 1];
    return { ok: false, message: `括号未闭合：缺少 "${top.ch === '(' ? ')' : ']'}"`, offset: top.offset };
  }
  return undefined;
}

function rangeOfItem(item: WsvItem, offset: number): { start: { line: number; character: number }; end: { line: number; character: number } } {
  const base = item.contentRange?.start ?? item.range.start;
  return {
    start: { line: base.line, character: base.character + offset },
    end: { line: base.line, character: base.character + offset + 1 },
  };
}

function visit(items: WsvItem[], out: WsvDiagnostic[]): void {
  for (const item of items) {
    if (item.kind === 'statement' && item.content) {
      const result = checkBalance(item.content);
      if (result && !result.ok) {
        out.push({
          message: result.message ?? '语句格式异常',
          range: rangeOfItem(item, result.offset),
          severity: 'warning',
          code: 'balance',
        });
      }
    }
    // 变量 / 常量 / 参数必须声明类型
    if (item.kind === 'var' || item.kind === 'const' || item.kind === 'param') {
      const attrs = item.attrs?.attributes ?? [];
      const hasType = attrs.some((a) => a.name === '类型' || a.name === 'type');
      if (!hasType) {
        out.push({
          message: `${kindText(item.kind)} "${item.name ?? ''}" 未指定类型`,
          range: item.nameRange ?? item.range,
          severity: 'warning',
          code: 'missing-type',
        });
      }
    }
    visit(item.children, out);
    visit(item.params, out);
  }
}

function kindText(kind: string): string {
  switch (kind) {
    case 'var':
      return '变量';
    case 'const':
      return '常量';
    case 'param':
      return '参数';
    default:
      return '成员';
  }
}

export function lint(program: WsvProgram): WsvDiagnostic[] {
  const out: WsvDiagnostic[] = [];

  const all: WsvItem[] = [];
  if (program.package) {
    all.push(program.package);
  }
  all.push(...program.items);
  visit(all, out);

  // 类未声明基础类
  for (const item of all) {
    if (item.kind !== 'class') {
      continue;
    }
    const attrs = item.attrs?.attributes ?? [];
    if (!attrs.some((a) => a.name === '基础类' || a.name === 'base_class')) {
      out.push({
        message: '该类未指定基础类',
        range: item.nameRange ?? item.range,
        severity: 'info',
        code: 'no-base-class',
      });
    }
  }

  return out;
}

export const severityOf = (s: DiagnosticSeverity): DiagnosticSeverity => s;
