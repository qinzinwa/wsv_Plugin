import { describe, expect, it } from 'vitest';
import { buildIndex } from '../src/semantics/index';
import { computeIndents, indentForLine } from '../src/semantics/indent';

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
  '        主窗口对象.创建主窗口 ()',
  '        如果 (真)',
  '        {',
  '            返回 (1)',
  '        }',
  '    }',
  '}',
  '',
].join('\n');

describe('缩进计算', () => {
  it('按代码块层级给出行缩进', () => {
    const index = buildIndex(SRC);
    const indents = computeIndents(SRC, index);
    expect(indents.get(5)).toBe(0); // {
    expect(indents.get(6)).toBe(4); // 变量
    expect(indents.get(9)).toBe(4); // 方法体的 {
    expect(indents.get(10)).toBe(8); // 注释
    expect(indents.get(12)).toBe(8); // 如果
    expect(indents.get(13)).toBe(8); // {
    expect(indents.get(14)).toBe(12); // 返回
    expect(indents.get(15)).toBe(8); // }
    expect(indents.get(16)).toBe(4); // }
    expect(indents.get(17)).toBe(0); // }
  });

  it('忽略源文件里已有的脏缩进', () => {
    const dirty = SRC.split('\n')
      .map((l, i) => (i === 10 || i === 14 ? '      ' + l.trim() : l))
      .join('\n');
    const indents = computeIndents(dirty, buildIndex(dirty));
    expect(indents.get(10)).toBe(8);
    expect(indents.get(14)).toBe(12);
  });

  it('新行缩进按结构给出', () => {
    const index = buildIndex(SRC);
    expect(indentForLine(SRC, index, 12)).toBe(8);
  });
});
