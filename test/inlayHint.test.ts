import { describe, expect, it } from 'vitest';
import { buildIndex } from '../src/semantics/index';
import { hintHiddenByAttribute } from '../src/semantics/compactAttributes';

const SRC = [
  '<火山程序 类型 = "通常" 版本 = 1 />',
  '',
  '类 提示窗口类 <公开 基础类 = 窗口>',
  '{',
  '    变量 图片框_图标 <类型 = 图片框 隐藏值属性 = "0" @视窗.布局 = "id = 1">',
  '',
  '    方法 打开 <公开 类型 = 整数>',
  '    {',
  '        返回 (0)',
  '    }',
  '}',
  '',
].join('\n');

describe('内联提示的显隐', () => {
  it('属性表展开时（光标在该成员所在行）不再显示类型提示', () => {
    const index = buildIndex(SRC);
    const cls = index.fileSymbol.children.find((c) => c.kind === 'class')!;
    const variable = cls.children.find((c) => c.kind === 'var')!;
    // 第 5 行是变量定义行
    expect(hintHiddenByAttribute(variable, 4)).toBe(true);
    expect(hintHiddenByAttribute(variable, 0)).toBe(false);
    expect(hintHiddenByAttribute(variable, 9)).toBe(false);
  });
});
