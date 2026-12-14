import { describe, expect, it } from 'vitest';
import { tokenizeStatement } from '../src/semantics/statementTokens';

function scopeOf(text: string, word: string): string | undefined {
  return tokenizeStatement(text).find((t) => t.text === word)?.scope;
}

describe('语句着色', () => {
  it('scope 与语法文件一致', () => {
    expect(scopeOf('如果 (磁盘操作类.文件是否存在 (路径) == 假)', '如果')).toBe('keyword.control.wsv');
    // 调用链整条都是函数名，与语法文件的 function-call 规则一致
    expect(scopeOf('如果 (磁盘操作类.文件是否存在 (路径) == 假)', '磁盘操作类')).toBe('entity.name.function.wsv');
    expect(scopeOf('如果 (磁盘操作类.文件是否存在 (路径) == 假)', '文件是否存在')).toBe('entity.name.function.wsv');
    expect(scopeOf('如果 (磁盘操作类.文件是否存在 (路径) == 假)', '假')).toBe('constant.language.boolean.wsv');
    expect(scopeOf('路径 = 取配置路径 ()', '取配置路径')).toBe('entity.name.function.wsv');
    // 不是调用的成员访问：接收者是类型，成员是属性
    expect(scopeOf('位置 = 窗口位置类型.最小化', '窗口位置类型')).toBe('support.type.wsv');
    expect(scopeOf('位置 = 窗口位置类型.最小化', '最小化')).toBe('variable.other.property.wsv');
  });

  it('字符串整体成词，注释到行尾', () => {
    const tokens = tokenizeStatement('询问重置 ("文件已损坏?", 损坏) // 提示用户');
    expect(tokens.find((t) => t.text === '"文件已损坏?"')?.scope).toBe('string.quoted.double.wsv');
    expect(tokens[tokens.length - 1]).toEqual({ scope: 'comment.line.wsv', text: '// 提示用户' });
  });

  it('运算符用数学写法', () => {
    expect(tokenizeStatement('a != b').some((t) => t.text === '≠')).toBe(true);
    expect(tokenizeStatement('a <= b').some((t) => t.text === '≤')).toBe(true);
    expect(tokenizeStatement('a >= b').some((t) => t.text === '≥')).toBe(true);
  });
});
