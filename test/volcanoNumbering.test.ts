import { describe, expect, it } from 'vitest';
import { buildIndex } from '../src/semantics/index';
import { buildVolTable } from '../src/semantics/volcanoGroups';

const SRC = [
  '<火山程序 类型 = "通常" 版本 = 1 />',
  '',
  '类 A',
  '{',
  '    方法 M',
  '    {',
  '        变量 甲 <类型 = 整数>',
  '',
  '        甲 = 1',
  '        返回 (甲)',
  '    }',
  '}',
  '',
].join('\n');

describe('火山类表行号', () => {
  it('局部变量与空行都占号，大括号不占', () => {
    const table = buildVolTable(buildIndex(SRC), SRC);
    expect(table.flat.map((r) => r.kind + ' ' + r.name)).toEqual([
      'class A',
      'method M',
      'var 甲',
      'statement ',
      'statement 甲 = 1',
      'statement 返回 (甲)',
    ]);
    expect(table.flat.map((r) => r.no)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('类表里的局部变量行也有行号', () => {
    const table = buildVolTable(buildIndex(SRC), SRC);
    const locals = table.blocks.find((b) => b.kind === 'locals');
    expect(locals?.rows[0].no).toBe(3);
  });
});
