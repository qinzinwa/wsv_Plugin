/**
 * 语句着色：把一条语句拆成带 scope 的片段。
 *
 * scope 与语法文件 source.wsv 保持一致，类表视图按同一套 scope 取主题颜色，
 * 显示效果就和源码里一样。
 */

export interface StmtToken {
  /** TextMate scope */
  scope: string;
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
      tokens.push({ scope: 'source.wsv', text: plain });
      plain = '';
    }
  };

  let i = 0;
  while (i < text.length) {
    const c = text[i];

    if (c === '/' && text[i + 1] === '/') {
      flush();
      tokens.push({ scope: 'comment.line.wsv', text: text.slice(i) });
      break;
    }

    if (c === '"' || c === "'") {
      flush();
      let j = i + 1;
      while (j < text.length && text[j] !== c) {
        j += text[j] === '\\' ? 2 : 1;
      }
      j = Math.min(j + 1, text.length);
      tokens.push({
        scope: c === '"' ? 'string.quoted.double.wsv' : 'string.quoted.single.wsv',
        text: text.slice(i, j),
      });
      i = j;
      continue;
    }

    const op = OPERATOR_MATH[text.slice(i, i + 2)];
    if (op) {
      flush();
      tokens.push({ scope: 'keyword.comparison.wsv', text: op });
      i += 2;
      continue;
    }

    if (c === '=') {
      flush();
      tokens.push({ scope: 'keyword.assignment.wsv', text: c });
      i++;
      continue;
    }

    if (/[0-9]/.test(c)) {
      flush();
      let j = i;
      while (j < text.length && /[0-9a-fA-FxX.]/.test(text[j])) {
        j++;
      }
      tokens.push({ scope: 'constant.numeric.wsv', text: text.slice(i, j) });
      i = j;
      continue;
    }

    if (isWordChar(c)) {
      // 标识符链：文本类.取文本左边 —— 整条链一起判断是调用还是成员访问
      const parts: string[] = [];
      let j = i;
      while (true) {
        let end = j;
        while (end < text.length && isWordChar(text[end])) {
          end++;
        }
        parts.push(text.slice(j, end));
        j = end;
        let k = j;
        while (k < text.length && (text[k] === ' ' || text[k] === '\t')) {
          k++;
        }
        if (text[k] === '.' && isWordChar(text[k + 1] ?? '')) {
          j = k + 1;
          continue;
        }
        j = k;
        break;
      }
      const isCall = text[j] === '(';
      const first = parts[0];
      const scope = KEYWORDS.has(first)
        ? 'keyword.control.wsv'
        : BOOLEANS.has(first)
          ? 'constant.language.boolean.wsv'
          : isCall
            ? 'entity.name.function.wsv'
            : parts.length > 1
              ? 'support.type.wsv'
              : 'source.wsv';
      flush();
      parts.forEach((part, idx) => {
        if (idx === 0) {
          tokens.push({ scope, text: part });
          return;
        }
        tokens.push({
          scope: isCall ? 'entity.name.function.wsv' : 'variable.other.property.wsv',
          text: part,
        });
      });
      i = j;
      continue;
    }

    plain += c;
    i++;
  }

  flush();
  return tokens;
}
