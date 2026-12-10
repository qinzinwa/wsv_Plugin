/**
 * 运算符的数学写法。
 *
 * 火山源码里写的是 == != <> <= >=，编辑器里按数学符号显示：
 * 相等、不等、小于等于、大于等于。
 * 只影响显示，文件内容一个字都不改。
 */

export interface MathOperatorEdit {
  /** 要隐藏的原文区间（相对语句内容） */
  hide: { start: number; end: number };
  /** 注入的数学符号；为空表示只隐藏，不需要注入 */
  inject?: string;
}

const OPERATORS: { text: string; math: string }[] = [
  { text: '==', math: '=' },
  { text: '!=', math: '≠' },
  { text: '<>', math: '≠' },
  { text: '<=', math: '≤' },
  { text: '>=', math: '≥' },
];

/** 跳过字符串字面量 */
function skipString(text: string, start: number): number {
  const quote = text[start];
  let i = start + 1;
  while (i < text.length) {
    if (text[i] === '\\') {
      i += 2;
      continue;
    }
    if (text[i] === quote) {
      return i + 1;
    }
    i++;
  }
  return text.length;
}

/** 找出语句里的运算符，给出隐藏区间与要注入的数学符号 */
export function findMathOperators(content: string): MathOperatorEdit[] {
  const out: MathOperatorEdit[] = [];
  let i = 0;
  while (i < content.length) {
    const c = content[i];
    if (c === '"' || c === "'") {
      i = skipString(content, i);
      continue;
    }
    const op = OPERATORS.find((o) => content.startsWith(o.text, i));
    if (op) {
      if (op.text === '==') {
        // 相等号只多一个 =，藏掉后一个就是数学写法，不用注入
        out.push({ hide: { start: i + 1, end: i + 2 } });
      } else {
        out.push({ hide: { start: i, end: i + op.text.length }, inject: op.math });
      }
      i += op.text.length;
      continue;
    }
    i++;
  }
  return out;
}
