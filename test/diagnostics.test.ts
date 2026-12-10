import { describe, expect, it } from 'vitest';
import { buildIndex } from '../src/semantics/index';
import { extractTypeInfo, TypeIndex } from '../src/semantics/types';
import { checkMemberAccess } from '../src/semantics/typeCheck';
import { lint } from '../src/semantics/lint';

const CONFIG = [
  '<火山程序 类型 = "通常" 版本 = 1 />',
  '',
  '类 配置 <公开 注释 = "读写配置">',
  '{',
  '    方法 载入 <公开 类型 = 整数>',
  '    {',
  '        返回 (1)',
  '    }',
  '}',
  '',
].join('\n');

const MAIN = [
  '<火山程序 类型 = "通常" 版本 = 1 />',
  '',
  '类 启动类 <公开 基础类 = 窗口程序类>',
  '{',
  '    变量 配置对象 <类型 = 配置>',
  '',
  '    方法 启动方法 <公开 类型 = 整数>',
  '    {',
  '        配置对象.载入 ()',
  '        返回 (1)',
  '    }',
  '}',
  '',
].join('\n');

function indexOf(text: string, file: string): TypeIndex {
  const ti = new TypeIndex();
  for (const c of extractTypeInfo(buildIndex(text), file).classes) {
    ti.addClass(c);
  }
  return ti;
}

describe('成员访问诊断', () => {
  it('接收者的类定义在别的文件时不再报未找到成员', () => {
    const ti = indexOf(CONFIG, 'config.wsv');
    expect(checkMemberAccess(buildIndex(MAIN), ti)).toEqual([]);
  });

  it('定义所在文件解析不完整时不判定成员不存在', () => {
    // 文件被外部编辑器写了一半，类体没解析出来
    const broken = [
      '<火山程序 类型 = "通常" 版本 = 1 />',
      '',
      '类 配置 <公开 注释 = "读写">',
      '{',
      '    方法 载入 <公开 类型 = 整数>',
      '    {',
      '',
    ].join('\n');
    const ti = indexOf(broken, 'config.wsv');
    expect(checkMemberAccess(buildIndex(MAIN), ti)).toEqual([]);
  });

  it('同一文件重新索引后以新定义为准', () => {
    const ti = indexOf('<火山程序 类型 = "通常" 版本 = 1 />\n\n类 配置\n{\n    方法 旧方法\n    {\n    }\n}\n', 'config.wsv');
    expect(ti.classes.get('配置')?.members.has('载入')).toBe(false);
    for (const c of extractTypeInfo(buildIndex(CONFIG), 'config.wsv').classes) {
      ti.addClass(c);
    }
    expect(ti.classes.get('配置')?.members.has('载入')).toBe(true);
  });

  it('类不写基础类不再提示', () => {
    const diags = lint(buildIndex(CONFIG).program);
    expect(diags.map((d) => d.code)).not.toContain('no-base-class');
  });
});
