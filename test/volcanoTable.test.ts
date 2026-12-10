import { describe, expect, it } from 'vitest';
import { buildIndex } from '../src/semantics/index';
import { buildVolTable } from '../src/semantics/volcanoGroups';

const SRC = [
  '<火山程序 类型 = "通常" 版本 = 1 />',
  '',
  '类 启动类 <公开 基础类 = 窗口程序类>',
  '{',
  '    方法 启动方法 <公开 类型 = 整数>',
  '    {',
  '        变量 路径 <类型 = 文本型>',
  '        // 说明',
  '        路径 = 取配置路径 ()',
  '        如果 (路径 != "")',
  '        {',
  '            置空白配置 ()',
  '        }',
  '    }',
  '}',
  '',
].join('\n');

describe('火山类表方法体', () => {
  it('语句按代码块层级缩进，注释单独标记', () => {
    const table = buildVolTable(buildIndex(SRC));
    const stmts = table.blocks.find((b) => b.kind === 'stmts')!;
    const texts = stmts.rows.map((r) => r.cells[0].text);
    const depthOf = (text: string): number | undefined =>
      stmts.rows.find((r) => r.cells[0].text === text)?.indent;

    expect(texts).toEqual(['说明', '路径 = 取配置路径 ()', '如果 (路径 != "")', '置空白配置 ()']);
    expect(depthOf('说明')).toBe(0);
    expect(depthOf('如果 (路径 != "")')).toBe(0);
    expect(depthOf('置空白配置 ()')).toBe(1);
    expect(stmts.rows.find((r) => r.cells[0].text === '说明')?.isComment).toBe(true);
  });

  it('方法体内的局部变量单列一表', () => {
    const table = buildVolTable(buildIndex(SRC));
    const locals = table.blocks.find((b) => b.kind === 'locals');
    expect(locals?.columns).toEqual([
      '局部变量名',
      '类型',
      '静态',
      '参考',
      '初始值',
      '属性名',
      '属性值',
      '备注',
    ]);
    expect(locals?.rows[0].cells[0].text).toBe('路径');
    expect(locals?.rows[0].cells[1].text).toBe('文本型');
  });
});
