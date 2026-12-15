import { describe, expect, it } from 'vitest';
import { buildIndex } from '../src/semantics/index';

const CRLF = [
  '<火山程序 类型 = "通常" 版本 = 1 />',
  '',
  '类 A',
  '{',
  '    方法 B',
  '    {',
  '        标记值 = 1',
  '        返回 (标记值)',
  '    }',
  '}',
  '',
].join('\r\n');

describe('标识符偏移量', () => {
  it('CRLF 文件里的偏移量与真实位置一致', () => {
    const index = buildIndex(CRLF);
    for (const name of ['标记值', '返回', 'B', 'A']) {
      const occ = index.occurrences.find((o) => o.name === name);
      expect(occ?.start).toBe(CRLF.indexOf(name));
      expect(occ?.end).toBe(CRLF.indexOf(name) + name.length);
    }
  });

  it('靠后的行也不偏移', () => {
    const many = Array.from({ length: 40 }, (_, i) => '    变量 变量' + i + ' <类型 = 整数>').join('\r\n');
    const text = CRLF.replace('        标记值 = 1', many);
    const index = buildIndex(text);
    const occ = index.occurrences.find((o) => o.name === '变量39');
    expect(occ?.start).toBe(text.indexOf('变量39'));
  });
});
