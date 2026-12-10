/**
 * 语句着色：把一条语句拆成关键字 / 字符串 / 数字 / 注释等片段。
 *
 * 官方类表里语句是带颜色的，这里给出同样的观感。
 */

export type StmtTokenKind =
  | 'keyword'
  | 'string'
  | 'number'
  | 'bool'
  | 'comment'
  | 'type'
  | 'call'
  | 'operator'
  | 'plain';

export interface StmtToken {
  kind: StmtTokenKind;
  text: string;
}

const KEYWORDS = new Set([
  '如果',
  '否则如果',
  '否则',
  '循环',
  '重复循环',
  '跳出循环',
  '继续循环',
  '返回',
  '保留',
  '互换',
  '终止',
  '空',
  'if',
  'else',
  'loop',
  'return',
]);

const BOOLEANS = new Set(['真', '假', 'true', 'false']);

const WORD_CHAR = /[\p{L}\p{N}_]/u;

/** 运算符的数学写法，与编辑器里的显示一致 */
const OPERATOR_MATH: Record<string, string> = {
  '==': '=',
  '!=': '≠',
  '<>': '≠',
  '<=': '≤',
  '>=': '≥',
};

function isWordChar(c: string): boolean {
  return c !== '' && WORD_CHAR.test(c);
}

export function tokenizeStatement(text: string): StmtToken[] {
  const tokens: StmtToken[] = [];
  let plain = '';

  const flush = (): void => {
    if (plain) {
      tokens.push({ kind: 'plain', text: plain });
      plain = '';
    }
  };

  let i = 0;
  while (i < text.length) {
    const c = text[i];

    if (c === '/' && text[i + 1] === '/') {
      flush();
      tokens.push({ kind: 'comment', text: text.slice(i) });
      break;
    }

    if (c === '"' || c === "'") {
      flush();
      let j = i + 1;
      while (j < text.length && text[j] !== c) {
        j += text[j] === '\\' ? 2 : 1;
      }
      j = Math.min(j + 1, text.length);
      tokens.push({ kind: 'string', text: text.slice(i, j) });
      i = j;
      continue;
    }

    const op = OPERATOR_MATH[text.slice(i, i + 2)];
    if (op) {
      flush();
      tokens.push({ kind: 'operator', text: op });
      i += 2;
      continue;
    }

    if (/[0-9]/.test(c)) {
      flush();
      let j = i;
      while (j < text.length && /[0-9a-fA-FxX.]/.test(text[j])) {
        j++;
      }
      tokens.push({ kind: 'number', text: text.slice(i, j) });
      i = j;
      continue;
    }

    if (isWordChar(c)) {
      let j = i;
      while (j < text.length && isWordChar(text[j])) {
        j++;
      }
      const word = text.slice(i, j);
      let k = j;
      while (k < text.length && (text[k] === ' ' || text[k] === '\t')) {
        k++;
      }
      const next = text[k];
      let kind: StmtTokenKind = 'plain';
      if (KEYWORDS.has(word)) {
        kind = 'keyword';
      } else if (BOOLEANS.has(word)) {
        kind = 'bool';
      } else if (next === '(') {
        kind = 'call';
      } else if (next === '.') {
        kind = 'type';
      }
      flush();
      tokens.push({ kind, text: word });
      i = j;
      continue;
    }

    plain += c;
    i++;
  }

  flush();
  return tokens;
}
