import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { buildIndex } from '../src/semantics/index';

const CRLF = [
  '<火山程序 类型 = "通常" 版本 = 1 />',
  '',
  '类 A',
  '{',
  '    方法 B',
  '    {',
  '        标记值 = 1',
  '    }',
  '}',
  '',
].join('\r\n');

describe('标识符偏移量', () => {
  it('CRLF 文件里的偏移量与真实位置一致', () => {
    const index = buildIndex(CRLF);
    const occ = index.occurrences.find((o) => o.name === '标记值');
    expect(occ?.start).toBe(CRLF.indexOf('标记值'));
    expect(occ?.end).toBe(CRLF.indexOf('标记值') + '标记值'.length);
  });

  it('真实工程（CRLF）里靠后的标识符也不会偏移', () => {
    const path = 'D:/Projects/noonzhe_Copytips/noonzhe_Copytips/main.wsv';
    const text = readFileSync(path, 'utf8');
    const index = buildIndex(text);
    const lines = text.split('\r\n');
    const lineNo = 1727; // 1 基
    const name = '标记值';
    const column = lines[lineNo - 1].indexOf(name);
    const expected = text.indexOf(name, lines.slice(0, lineNo - 1).join('\r\n').length);
    const occ = index.occurrences.find(
      (o) => o.name === name && o.range.start.line === lineNo - 1,
    );
    expect(column).toBeGreaterThan(-1);
    expect(occ?.start).toBe(expected);
  });
});
