import { describe, expect, it } from 'vitest';
import { buildIndex } from '../src/semantics/index';
import { buildLineMapping, buildVolcanoRows } from '../src/semantics/volcanoRows';

const SRC = [
  '<火山程序 类型 = "通常" 版本 = 1 />',
  '',
  '包 测试包',
  '',
  '类 启动类 <公开 基础类 = 窗口程序类>',
  '{',
  '    变量 主窗口对象 <类型 = 主窗口类>',
  '',
  '    方法 启动方法 <公开 类型 = 整数>',
  '    参数 起始值 <类型 = 整数>',
  '    {',
  '        // 注释行',
  '        主窗口对象.创建主窗口 ()',
  '        返回 (1)',
  '    }',
  '}',
  '',
].join('\n');

describe('火山表格行号', () => {
  it('包、类、成员、方法、参数、语句各占一行', () => {
    const rows = buildVolcanoRows(buildIndex(SRC));
    expect(rows.map((r) => r.kind)).toEqual([
      'package',
      'class',
      'var',
      'method',
      'param',
      'comment',
      'statement',
      'statement',
    ]);
    expect(rows.map((r) => r.no)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('与源码行号可双向换算', () => {
    const mapping = buildLineMapping(buildIndex(SRC));
    // 火山第 6 行是注释行，对应源码第 12 行
    expect(mapping.volcanoToSource.get(6)).toBe(12);
    expect(mapping.sourceToVolcano.get(12)).toBe(6);
    // 火山第 1 行是包，对应源码第 3 行
    expect(mapping.volcanoToSource.get(1)).toBe(3);
  });

  it('源码行号不存在于表格时返回 undefined', () => {
    const mapping = buildLineMapping(buildIndex(SRC));
    expect(mapping.sourceToVolcano.get(2)).toBeUndefined();
  });
});
