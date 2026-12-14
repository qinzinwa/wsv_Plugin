import { describe, expect, it } from 'vitest';
import { buildIndex } from '../src/semantics/index';
import { extractTypeInfo, TypeIndex } from '../src/semantics/types';
import { checkCallArity, checkDuplicateMembers } from '../src/semantics/checks';

const SRC = [
  '<火山程序 类型 = "通常" 版本 = 1 />',
  '',
  '类 演示 <公开 基础类 = 对象>',
  '{',
  '    方法 做事 <公开 类型 = 整数>',
  '    参数 一 <类型 = 整数>',
  '    {',
  '        返回 (0)',
  '    }',
  '}',
  '',
  '类 用法',
  '{',
  '    变量 其它 <类型 = 演示>',
  '    变量 重名 <类型 = 整数>',
  '    变量 重名 <类型 = 整数>',
  '',
  '    方法 跑 <公开 类型 = 整数>',
  '    {',
  '        其它.做事 (1, 2)',
  '        返回 (0)',
  '    }',
  '}',
  '',
].join('\n');

describe('语义检查', () => {
  it('同一作用域重名成员', () => {
    const diags = checkDuplicateMembers(buildIndex(SRC));
    expect(diags.map((d) => d.message)).toContain('同一作用域内存在重复的成员 "重名"');
  });

  it('调用实参个数与声明不符', () => {
    const index = buildIndex(SRC);
    const types = new TypeIndex();
    for (const c of extractTypeInfo(index, 'a.wsv').classes) {
      types.addClass(c);
    }
    const diags = checkCallArity(index, types);
    expect(diags.map((d) => d.message)).toContain('方法「演示.做事」需要 1 个参数，收到 2 个');
  });
});
