import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildIndex } from '../src/semantics/index';
import { buildStructure, methodCategory } from '../src/semantics/structure';
import { parseStatement } from '../src/semantics/statements';

function corpus(name: string): string {
  return readFileSync(new URL(`./corpus/${name}`, import.meta.url), 'utf8');
}

describe('系统类库语料（流操作）', () => {
  it('解析常量表与初始值', () => {
    const index = buildIndex(corpus('stream.wsv'));
    const classes = buildStructure(index);
    const codes = classes.find((c) => c.name === '流错误码');
    expect(codes).toBeDefined();
    expect(codes!.variables.length).toBe(0);
    expect(codes!.constants.length).toBe(8);
    expect(codes!.constants[0].name).toBe('无错误');
    expect(codes!.constants[0].type).toBe('整数');
    expect(codes!.constants[0].initialValue).toBe('@VESC_NONE');
    expect(codes!.constants[1].comment).toBe('流对象为空');
  });

  it('区分方法的类别', () => {
    const index = buildIndex(corpus('stream.wsv'));
    const classes = buildStructure(index);
    const stream = classes.find((c) => c.name === '基本流类');
    const names = stream!.methods.map((m) => `${m.name}/${m.category}`);
    expect(names).toContain('关闭/普通');
    expect(names).toContain('错误码/属性读');
    expect(names).toContain('错误码/属性写');
    expect(names).toContain('清除错误/普通');
  });

  it('方法参数与返回值信息', () => {
    const index = buildIndex(corpus('stream.wsv'));
    const classes = buildStructure(index);
    const stream = classes.find((c) => c.name === '基本流类');
    const setter = stream!.methods.find((m) => m.category === '属性写')!;
    expect(setter.params.map((p) => p.name)).toEqual(['所操作对象', '所欲设置的错误码']);
    expect(setter.params[1].type).toBe('整数');
    const reader = stream!.methods.find((m) => m.category === '属性读')!;
    expect(reader.returnType).toBe('整数');
    expect(reader.returnComment).toContain('流错误码');
  });

  it('解析嵌入的 C++ 调用', () => {
    const s = parseStatement('@ (BOOL)@<所操作对象>.close ()');
    expect(s.kind).toBe('embed');
    expect(s.member).toBe('close');
    expect(s.receiver).toBe('所操作对象');
  });

  it('多段注释合并为一段说明', () => {
    const index = buildIndex(corpus('stream.wsv'));
    const classes = buildStructure(index);
    const stream = classes.find((c) => c.name === '基本流类')!;
    const close = stream.methods.find((m) => m.name === '关闭')!;
    expect(close.comment).toContain('关闭流');
    expect(close.comment).toContain('本方法会自动清除流中的现有出错状态');
  });

  it('方法类别函数对普通方法返回“普通”', () => {
    const index = buildIndex(corpus('stream.wsv'));
    const cls = index.fileSymbol.children.find((c) => c.name === '基本流类')!;
    const method = cls.children.find((c) => c.name === '清除错误')!;
    expect(methodCategory(method)).toBe('普通');
  });
});
