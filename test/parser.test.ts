import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseWsv } from '../src/parser/parser';
import { attrComment, attrValue, buildIndex, resolveOccurrence } from '../src/semantics/index';
import { buildStructure } from '../src/semantics/structure';
import { checkBalance } from '../src/semantics/lint';
import { classNameFromFile, newFileTemplate } from '../src/semantics/template';
import type { WsvItem } from '../src/parser/ast';

function corpus(name: string): string {
  return readFileSync(new URL(`./corpus/${name}`, import.meta.url), 'utf8');
}

function find(items: WsvItem[], kind: WsvItem['kind'], name: string): WsvItem | undefined {
  for (const item of items) {
    if (item.kind === kind && item.name === name) {
      return item;
    }
    const hit = find(item.children, kind, name);
    if (hit) {
      return hit;
    }
  }
  return undefined;
}

describe('WSV 解析器', () => {
  it('解析文档头', () => {
    const program = parseWsv(corpus('basic.wsv'));
    expect(program.header).toBeDefined();
    expect(program.header?.type).toBe('通常');
    expect(program.header?.version).toBe('1');
  });

  it('解析包定义', () => {
    const program = parseWsv(corpus('basic.wsv'));
    expect(program.package?.name).toBe('火山.广告拦截工具');
  });

  it('正确解析类、方法与参数', () => {
    const program = parseWsv(corpus('basic.wsv'));
    const cls = program.items.find((i) => i.kind === 'class');
    expect(cls?.name).toBe('WinAPI类');
    const methods = cls?.children.filter((c) => c.kind === 'method') ?? [];
    expect(methods.length).toBe(4);
    expect(methods[0].name).toBe('GetTopWindow');
    expect(methods[0].params.length).toBe(1);
    expect(methods[1].params.length).toBe(2);
  });

  it('解析自定义属性（@ 前缀与输出名）', () => {
    const program = parseWsv(corpus('basic.wsv'));
    const method = find(program.items, 'method', 'GetTopWindow');
    expect(attrValue(method!, '@输出名')).toBe('GetTopWindow');
    expect(attrValue(method!, '@视窗.输入')).toBe('user32.dll');
    expect(attrValue(method!, '公开')).toBe('真');
  });

  it('解析跨行属性表', () => {
    const program = parseWsv(corpus('window.wsv'));
    const cls = program.items.find((i) => i.kind === 'class');
    expect(cls?.name).toBe('主窗口类');
    expect(attrValue(cls!, '基础类')).toBe('窗口');
    expect(attrValue(cls!, '窗口边框')).toBe('无边框');
    expect(attrValue(cls!, '控制按钮')).toBe('假');
    expect(attrValue(cls!, '标题')).toBe('复制提示');
    expect(attrValue(cls!, '@视窗.布局')).toBe('client_size = "960, 540"');
  });

  it('解析转义字符与多行注释', () => {
    const program = parseWsv(corpus('window.wsv'));
    const cls = program.items.find((i) => i.kind === 'class');
    const varItem = cls?.children.find((c) => c.name === '按钮_最小化');
    expect(attrValue(varItem!, '@视窗.布局')).toBe('id = 101\r\npos = "868, 0, 46, 32"');
    expect(attrComment(varItem!)).toContain('贴在客户区右上角');
  });

  it('解析方法体中的嵌套块', () => {
    const program = parseWsv(corpus('window.wsv'));
    const method = find(program.items, 'method', '按钮_被单击');
    expect(method).toBeDefined();
    expect(method!.params.map((p) => p.name)).toEqual(['来源对象', '标记值']);
    const statements = method!.children.filter((c) => c.kind === 'statement');
    expect(statements.map((s) => s.content)).toEqual([
      '如果 (来源对象.标记 == "最小化")',
      '否则 (来源对象.标记 == "关闭")',
      '返回 (0)',
    ]);
    expect(statements[0].children.length).toBe(1);
  });

  it('解析嵌入 C++ 的注释行', () => {
    const program = parseWsv(corpus('wtl.wsv'));
    const comments = program.items.filter((i) => i.kind === 'comment');
    expect(comments.length).toBeGreaterThan(5);
    expect(comments.some((c) => c.content?.includes('AtlInitCommonControls'))).toBe(true);
  });

  it('解析带引号的方法名与空属性表语句', () => {
    const program = parseWsv(corpus('wtl.wsv'));
    const method = find(program.items, 'method', '// 新建对象');
    expect(method).toBeDefined();

    const edge = parseWsv(corpus('edge.wsv'));
    const edgeMethod = find(edge.items, 'method', '带引号的方法名');
    const statements = edgeMethod!.children.filter((c) => c.kind === 'statement');
    expect(statements.some((s) => s.content === '包 ...')).toBe(true);
    expect(statements.some((s) => s.content === '{')).toBe(true);
  });

  it('解析数组、字符与引用形式的属性值', () => {
    const program = parseWsv(corpus('edge.wsv'));
    const arr = find(program.items, 'var', '数组变量');
    const value = arr!.attrs?.attributes.find((a) => a.name === '值');
    expect(value?.value?.kind).toBe('array');
    expect(value?.value?.elements?.length).toBe(3);
    expect(value?.value?.elements?.[1].kind).toBe('array');
    const boolVar = find(program.items, 'var', '布尔变量');
    expect(boolVar!.attrs?.attributes.find((a) => a.name === '值')?.value?.decoded).toBe(true);
    const refVar = find(program.items, 'var', '引用变量');
    expect(refVar!.attrs?.attributes.find((a) => a.name === '值')?.value?.kind).toBe('reference');
  });

  it('无值属性默认为逻辑真', () => {
    const program = parseWsv(corpus('basic.wsv'));
    const method = find(program.items, 'method', 'GetTopWindow');
    const attr = method!.attrs?.attributes.find((a) => a.name === '公开');
    expect(attr).toBeDefined();
    expect(attr?.value?.kind).toBe('boolean');
    expect(attr?.value?.decoded).toBe(true);
  });

  it('检测未闭合的代码块', () => {
    const program = parseWsv('<火山程序 类型 = "通常" 版本 = 1 />\n\n类 A\n{\n    方法 B\n    {\n        返回 (1)\n');
    const errors = program.diagnostics.filter((d) => d.severity === 'error');
    expect(errors.some((e) => e.code === 'block-unclosed')).toBe(true);
  });

  it('合法语料不产生错误诊断', () => {
    for (const name of ['basic.wsv', 'window.wsv', 'wtl.wsv', 'edge.wsv']) {
      const program = parseWsv(corpus(name));
      const errors = program.diagnostics.filter((d) => d.severity === 'error');
      expect(errors.map((e) => `${name}: ${e.message}`)).toEqual([]);
    }
  });
});

describe('语义层', () => {
  it('构建符号表并解析作用域', () => {
    const index = buildIndex(corpus('window.wsv'));
    const cls = index.fileSymbol.children.find((s) => s.kind === 'class');
    expect(cls?.name).toBe('主窗口类');
    expect(cls?.children.map((c) => c.name)).toEqual([
      '按钮_最小化',
      '关闭按钮',
      '按钮_被单击',
    ]);

    const method = cls?.children.find((c) => c.name === '按钮_被单击');
    expect(method?.kind).toBe('method');
    expect(method?.children.map((c) => c.name)).toEqual(['来源对象', '标记值']);
  });

  it('局部变量作用域优先于类成员', () => {
    const index = buildIndex(corpus('wtl.wsv'));
    const output = index.occurrences.find((o) => o.name === '输出流1');
    expect(output).toBeDefined();
    const resolved = resolveOccurrence(index, output!);
    expect(resolved?.kind).toBe('var');
    expect(resolved?.name).toBe('输出流1');
  });

  it('统计标识符引用', () => {
    const index = buildIndex(corpus('window.wsv'));
    const sourceObj = index.occurrences.filter((o) => o.name === '来源对象');
    expect(sourceObj.length).toBeGreaterThanOrEqual(3);
  });

  it('还原 IDE 风格的类属性表与成员表', () => {
    const index = buildIndex(corpus('window.wsv'));
    const classes = buildStructure(index);
    expect(classes.length).toBe(1);
    const cls = classes[0];
    expect(cls.name).toBe('主窗口类');
    expect(cls.baseClass).toBe('窗口');
    expect(cls.isPublic).toBe(false);
    expect(cls.attrs.map((a) => a.name)).toEqual([
      '窗口边框',
      '控制按钮',
      '随意移动',
      '标题',
      '@视窗.布局',
    ]);
    expect(cls.comment).toContain('程序主窗口');
    expect(cls.variables.map((m) => m.name)).toEqual(['按钮_最小化', '关闭按钮']);
    expect(cls.variables[0].type).toBe('按钮');
    expect(cls.variables[0].attrs.map((a) => a.name)).toEqual(['@视窗.布局', '标题', '标记']);
    expect(cls.methods.map((m) => m.name)).toEqual(['按钮_被单击']);
    expect(cls.methods[0].returnType).toBe('整数');
    expect(cls.methods[0].params.map((p) => p.name)).toEqual(['来源对象', '标记值']);
    expect(cls.methods[0].params[0].type).toBe('按钮');
  });
});

describe('语句检查与新建文件模板', () => {
  it('检测括号与引号配对', () => {
    expect(checkBalance('输出流1.写对象 (所欲操作的本对象)')).toBeUndefined();
    expect(checkBalance('如果 (a == "文本")')).toBeUndefined();
    expect(checkBalance('如果 (a == 1')?.message).toContain('未闭合');
    expect(checkBalance('调用 (1))')?.message).toContain('多余的');
    expect(checkBalance('文本 = "未闭合')?.message).toContain('字符串');
  });

  it('生成 WSV 文件模板', () => {
    const text = newFileTemplate('主窗口类');
    expect(text.startsWith('<火山程序 类型 = "通常" 版本 = 1 />')).toBe(true);
    expect(text).toContain('包 火山.程序');
    expect(text).toContain('类 主窗口类 <公开>');
  });

  it('由文件名推导类名', () => {
    expect(classNameFromFile('主窗口.wsv')).toBe('主窗口类');
    expect(classNameFromFile('my-window.wsv')).toBe('mywindow类');
  });
});
