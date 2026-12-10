import { describe, expect, it } from 'vitest';
import { buildIndex } from '../src/semantics/index';
import { parseWsv } from '../src/parser/parser';
import { checkMemberAccess } from '../src/semantics/typeCheck';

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
  '        // 这里是语句注释',
  '        主窗口对象.创建主窗口 ()',
  '        返回 (1)',
  '    }',
  '}',
  '',
  '类 主窗口类 <基础类 = 窗口>',
  '{',
  '    方法 刷新 <公开 类型 = 整数>',
  '    {',
  '        返回 (0)',
  '    }',
  '}',
  '',
].join('\n');

describe('// 注释', () => {
  it('解析为注释项而非语句', () => {
    const program = parseWsv(SRC);
    const method = program.items.find((i) => i.kind === 'class')?.children.find((i) => i.kind === 'method');
    const kinds = method?.children.map((c) => c.kind);
    expect(kinds).toEqual(['comment', 'statement', 'statement']);
  });

  it('注释内容不进入标识符出现位置', () => {
    const index = buildIndex(SRC);
    const names = index.occurrences.map((o) => o.name);
    expect(names).not.toContain('这里');
  });

  it('成员名以 // 引导时整体视为注释', () => {
    const program = parseWsv([
      '<火山程序 类型 = "通常" 版本 = 1 />',
      '类 测试类',
      '{',
      '    方法 //已废弃 <类型 = 整数>',
      '    {',
      '        返回 (0)',
      '    }',
      '}',
    ].join('\n'));
    const cls = program.items.find((i) => i.kind === 'class');
    expect(cls?.children[0].kind).toBe('comment');
  });
});

describe('成员访问类型检查', () => {
  it('基础类未索引时不误报（系统类成员）', () => {
    const index = buildIndex(SRC);
    const diags = checkMemberAccess(index);
    expect(diags.map((d) => d.message)).not.toContain(
      '类型「主窗口类」中未找到成员「创建主窗口」',
    );
  });
});
