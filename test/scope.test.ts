import { describe, expect, it } from 'vitest';
import { buildIndex, occurrenceAt, resolveOccurrence } from '../src/semantics/index';

const SRC = [
  '<火山程序 类型 = "通常" 版本 = 1 />',
  '',
  '类 窗口类 <公开 基础类 = 窗口>',
  '{',
  '    方法 按钮_被单击 <公开 类型 = 整数>',
  '    参数 来源对象 <类型 = 标签>',
  '    参数 标记值 <类型 = 整数>',
  '    {',
  '        返回 (0)',
  '    }',
  '}',
  '',
].join('\r\n');

describe('作用域', () => {
  it('参数声明行上的标识符能解析到参数本身', () => {
    const index = buildIndex(SRC);
    const lineNo = 6; // 0 基：参数 标记值 那一行
    const column = SRC.split('\r\n')[lineNo].indexOf('标记值');
    const offset = SRC.indexOf('标记值', SRC.split('\r\n').slice(0, lineNo).join('\r\n').length);
    expect(column).toBeGreaterThan(-1);
    const occ = occurrenceAt(index, offset + 1)!;
    expect(occ.name).toBe('标记值');
    const sym = resolveOccurrence(index, occ)!;
    expect(sym.kind).toBe('param');
    expect(sym.name).toBe('标记值');
  });
});
