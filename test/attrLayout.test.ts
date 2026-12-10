import { describe, expect, it } from 'vitest';
import { buildIndex } from '../src/semantics/index';
import { WsvItem } from '../src/parser/ast';
import { collapseAttrTable, expandAttrTable } from '../src/semantics/attrLayout';

const SRC = [
  '<火山程序 类型 = "通常" 版本 = 1 />',
  '',
  '类 配置',
  '{',
  '    变量 标签_按钮 <类型 = 标签 折叠2 隐藏值属性 = "0" 标题 = "×">',
  '}',
  '',
].join('\n');

function firstVarItem(index: ReturnType<typeof buildIndex>): WsvItem {
  const cls = index.fileSymbol.children.find((c) => c.kind === 'class')!;
  return cls.children.find((c) => c.kind === 'var')!.item!;
}

describe('属性表排版', () => {
  it('拆成一行一个属性', () => {
    const index = buildIndex(SRC);
    const expanded = expandAttrTable(SRC, firstVarItem(index))!;
    expect(expanded.text).toBe(
      '<类型 = 标签\n        折叠2\n        隐藏值属性 = "0"\n        标题 = "×">',
    );
    expect(expanded.range.start.line).toBe(4);
  });

  it('合并回一行', () => {
    const index = buildIndex(SRC);
    const expanded = expandAttrTable(SRC, firstVarItem(index))!;
    const lines = SRC.split('\n');
    const start = expanded.range.start.line;
    const merged = [
      ...lines.slice(0, start),
      lines[start].slice(0, expanded.range.start.character) + expanded.text,
      ...lines.slice(expanded.range.end.line + 1),
    ].join('\n');
    const collapsed = collapseAttrTable(merged, firstVarItem(buildIndex(merged)))!;
    expect(collapsed.text).toBe('<类型 = 标签 折叠2 隐藏值属性 = "0" 标题 = "×">');
  });
});
