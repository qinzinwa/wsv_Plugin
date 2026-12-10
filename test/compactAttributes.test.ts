import { describe, expect, it } from 'vitest';
import { buildIndex } from '../src/semantics/index';
import { hiddenAttributeRanges } from '../src/semantics/compactAttributes';

const SRC = [
  '<火山程序 类型 = "通常" 版本 = 1 />',
  '',
  '类 配置 <公开 注释 = "读写">',
  '{',
  '    变量 状态 <公开 类型 = 整数>',
  '',
  '    方法 载入 <公开 类型 = 整数>',
  '    参数 键名 <类型 = 文本型>',
  '    {',
  '        返回 (状态)',
  '    }',
  '}',
  '',
].join('\n');

describe('紧凑显示', () => {
  it('属性表默认收起，光标停到那一行时展开', () => {
    const index = buildIndex(SRC);
    const hidden = hiddenAttributeRanges(index, 100);
    // 类、变量、方法、参数四行的属性表都收起
    expect(hidden.map((r) => r.start.line)).toEqual([2, 4, 6, 7]);

    const onVarLine = hiddenAttributeRanges(index, 4);
    expect(onVarLine.map((r) => r.start.line)).not.toContain(4);
    expect(onVarLine.map((r) => r.start.line)).toContain(2);
  });
});
