import { describe, expect, it } from 'vitest';
import { findMathOperators } from '../src/semantics/mathOperators';

describe('运算符的数学写法', () => {
  it('== 只藏掉多出来的等号', () => {
    expect(findMathOperators('来源对象 == 标签')).toEqual([
      { hide: { start: 6, end: 7 } },
    ]);
  });

  it('!= <> <= >= 换成数学符号', () => {
    expect(findMathOperators('a != b')).toEqual([
      { hide: { start: 2, end: 4 }, inject: '≠' },
    ]);
    expect(findMathOperators('a <> b')).toEqual([
      { hide: { start: 2, end: 4 }, inject: '≠' },
    ]);
    expect(findMathOperators('a <= b')).toEqual([
      { hide: { start: 2, end: 4 }, inject: '≤' },
    ]);
    expect(findMathOperators('a >= b')).toEqual([
      { hide: { start: 2, end: 4 }, inject: '≥' },
    ]);
  });

  it('字符串里的运算符不动', () => {
    expect(findMathOperators('询问重置 ("a != b", 损坏)')).toEqual([]);
  });
});
