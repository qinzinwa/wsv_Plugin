/**
 * 缩进计算：按代码块层级与属性表续行，算出每行应有的缩进。
 *
 * 供格式化器与「按 Enter 自动缩进」共用，保证两者结果一致。
 */

import { WsvItem } from '../parser/ast';
import { WsvIndex } from './index';

export const INDENT = '    ';

/** 去掉字符串字面量，避免其中的花括号影响层级 */
export function stripStrings(line: string): string {
  let out = '';
  let quote = '';
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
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
    out += c;
  }
  return out;
}

/** 扫描文本得到每行所处的块层级（行首 } 归上一级） */
function scanDepths(lines: string[]): Map<number, number> {
  const depthOf = new Map<number, number>();
  let depth = 0;
  lines.forEach((raw, lineNo) => {
    const trimmed = raw.trim();
    depthOf.set(lineNo, depth);
    if (!trimmed) {
      return;
    }
    const code = stripStrings(trimmed);
    if (code.startsWith('}')) {
      depth = Math.max(0, depth - 1);
    } else if (code.endsWith('{')) {
      depth++;
    }
  });
  return depthOf;
}

function attrAlignColumns(
  lines: string[],
  index: WsvIndex,
  depthOf: Map<number, number>,
): Map<number, number> {
  const align = new Map<number, number>();
  const visit = (items: WsvItem[]): void => {
    for (const item of items) {
      const attrs = item.attrs;
      if (attrs && attrs.range.start.line !== attrs.range.end.line) {
        const memberLine = item.range.start.line;
        const memberText = (lines[memberLine] ?? '').trim();
        const lt = memberText.indexOf('<');
        const base = (depthOf.get(memberLine) ?? 0) * INDENT.length;
        const column = base + (lt >= 0 ? lt + 1 : 0);
        for (let line = attrs.range.start.line + 1; line <= attrs.range.end.line; line++) {
          align.set(line, column);
        }
      }
      visit(item.params);
      visit(item.children);
    }
  };
  if (index.program.package) {
    visit([index.program.package]);
  }
  visit(index.program.items);
  return align;
}

/**
 * 计算每行的目标缩进（空格数）。
 *
 * 规则：
 *  - 代码块层级每层 4 空格；
 *  - 属性表续行对齐到所属成员定义行中 "<" 之后（相对该行自身的缩进计算，
 *    不受源文件里已有的脏缩进影响）；
 *  - 以 "}" 开头的行回退一级。
 */
export function computeIndents(text: string, index: WsvIndex): Map<number, number> {
  const lines = text.split(/\r?\n/);
  const depthOf = scanDepths(lines);
  const align = attrAlignColumns(lines, index, depthOf);

  const result = new Map<number, number>();
  lines.forEach((raw, lineNo) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      result.set(lineNo, 0);
      return;
    }
    const code = stripStrings(trimmed);
    const a = align.get(lineNo);
    let indent = a !== undefined ? a : (depthOf.get(lineNo) ?? 0) * INDENT.length;
    if (code.startsWith('}')) {
      indent = Math.max(0, indent - INDENT.length);
    }
    result.set(lineNo, indent);
  });
  return result;
}

/**
 * 计算某一行应有的缩进（用于按 Enter 自动缩进）。
 *
 * 该行可能还没写内容（刚敲完回车），此时只按上文结构判断。
 */
export function indentForLine(text: string, index: WsvIndex, lineNo: number): number {
  const lines = text.split(/\r?\n/);
  const depthOf = scanDepths(lines);
  const align = attrAlignColumns(lines, index, depthOf);
  const a = align.get(lineNo);
  if (a !== undefined) {
    return a;
  }
  return (depthOf.get(lineNo) ?? 0) * INDENT.length;
}