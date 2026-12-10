import { describe, expect, it } from 'vitest';
import { buildIndex } from '../src/semantics/index';
import { buildLineMapping } from '../src/semantics/volcanoRows';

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
  '    {',
  '        // 注释',
  '        返回 (1)',
  '    }',
  '}',
  '',
].join('\n');

describe('行号对照', () => {
  it('源码行与火山行可双向换算', () => {
    const mapping = buildLineMapping(buildIndex(SRC));
    // 火山行 4 是方法「启动方法」，对应源码第 9 行
    expect(mapping.volcanoToSource.get(4)).toBe(9);
    expect(mapping.sourceToVolcano.get(9)).toBe(4);
  });

  it('空行没有对应火山行', () => {
    const mapping = buildLineMapping(buildIndex(SRC));
    expect(mapping.sourceToVolcano.get(2)).toBeUndefined();
  });
});
