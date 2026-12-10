import { describe, expect, it } from 'vitest';
import { tokenizeStatement } from '../src/semantics/statementTokens';

describe('语句着色', () => {
  it('关键字、字符串、数字、注释分别归类', () => {
    const tokens = tokenizeStatement('如果 (磁盘操作类.文件是否存在 (路径) == 假)');
    expect(tokens.find((t) => t.text === '如果')?.kind).toBe('keyword');
    expect(tokens.find((t) => t.text === '磁盘操作类')?.kind).toBe('type');
    expect(tokens.find((t) => t.text === '文件是否存在')?.kind).toBe('call');
    expect(tokens.find((t) => t.text === '假')?.kind).toBe('bool');
  });

  it('字符串整体成词，注释到行尾', () => {
    const tokens = tokenizeStatement('询问重置 ("文件已损坏?", 损坏) // 提示用户');
    expect(tokens.find((t) => t.text === '"文件已损坏?"')?.kind).toBe('string');
    expect(tokens[tokens.length - 1]).toEqual({ kind: 'comment', text: '// 提示用户' });
  });

  it('数字单独成词', () => {
    const tokens = tokenizeStatement('读入尺寸 = 密文.从文件读字节集 (路径)');
    expect(tokens.some((t) => t.kind === 'number' && t.text === '16')).toBe(false);
    const num = tokenizeStatement('返回 (16)');
    expect(num.find((t) => t.text === '16')?.kind).toBe('number');
  });
});
