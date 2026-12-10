import { describe, expect, it } from 'vitest';
import { buildIndex } from '../src/semantics/index';
import { buildVolTable } from '../src/semantics/volcanoGroups';

const SRC = [
  '<火山程序 类型 = "通常" 版本 = 1 />',
  '',
  '包 测试包 <@视窗.附加编译参数 = "cpp: /source-charset:gbk">',
  '',
  '类 启动类 <公开 基础类 = 窗口程序类>',
  '{',
  '    变量 主窗口对象 <类型 = 主窗口类>',
  '',
  '    方法 启动方法 <公开 类型 = 整数>',
  '    参数 起始值 <类型 = 整数>',
  '    {',
  '        // 注释',
  '        返回 (1)',
  '    }',
  '}',
  '',
].join('\n');

describe('火山类表分组', () => {
  it('按官方结构分组：包表 / 类表 / 成员变量表 / 方法表 / 参数表 / 语句', () => {
    const table = buildVolTable(buildIndex(SRC));
    expect(table.blocks.map((b) => b.kind)).toEqual([
      'package',
      'class',
      'vars',
      'methods',
      'params',
      'stmts',
    ]);
  });

  it('表头与官方一致', () => {
    const table = buildVolTable(buildIndex(SRC));
    const byKind = new Map(table.blocks.map((b) => [b.kind, b]));
    expect(byKind.get('package')!.columns).toEqual(['包名', '属性名', '属性值', '备注']);
    expect(byKind.get('class')!.columns).toEqual(['类名', '基础类', '公开', '属性名', '属性值', '备注']);
    expect(byKind.get('vars')!.columns).toEqual([
      '成员变量名',
      '类型',
      '公开',
      '静态',
      '参考',
      '初始值',
      '属性名',
      '属性值',
      '备注',
    ]);
    expect(byKind.get('methods')!.columns).toEqual([
      '方法名',
      '公开',
      '类别',
      '静态',
      '属性名',
      '属性值',
      '备注',
    ]);
    expect(byKind.get('params')!.columns).toEqual(['参数名', '类型', '属性名', '属性值', '备注']);
  });

  it('行号连续，属性子行不占号', () => {
    const table = buildVolTable(buildIndex(SRC));
    expect(table.flat.map((r) => r.no)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('类属性以子行列出', () => {
    const table = buildVolTable(buildIndex(SRC));
    const pkg = table.blocks.find((b) => b.kind === 'package')!;
    expect(pkg.rows[0].cells[1].text).toBe('@视窗.附加编译参数');
    expect(pkg.rows[0].cells[2].text).toBe('cpp: /source-charset:gbk');
  });
});
