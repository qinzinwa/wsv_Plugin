import { describe, expect, it } from 'vitest';
import { extractParens, parseStatement, splitArgs, stripLineComment } from '../src/semantics/statements';

describe('语句解析', () => {
  it('识别调用语句', () => {
    const s = parseStatement('输出流1.写对象 (所欲操作的本对象)');
    expect(s.kind).toBe('call');
    expect(s.receiver).toBe('输出流1');
    expect(s.member).toBe('写对象');
    expect(s.args).toEqual(['所欲操作的本对象']);
  });

  it('识别带多个参数的调用', () => {
    const s = parseStatement('调用 ("文本", 1, 真)');
    expect(s.kind).toBe('call');
    expect(s.args).toEqual(['"文本"', '1', '真']);
  });

  it('识别赋值语句', () => {
    const s = parseStatement('位置 = 最小化');
    expect(s.kind).toBe('assign');
    expect(s.operator).toBe('=');
    expect(s.left).toBe('位置');
    expect(s.right).toBe('最小化');
  });

  it('识别带接收者的赋值', () => {
    const s = parseStatement('来源对象.标记 = "关闭"');
    expect(s.kind).toBe('assign');
    expect(s.receiver).toBe('来源对象');
    expect(s.member).toBe('标记');
    expect(s.right).toBe('"关闭"');
  });

  it('识别条件与比较', () => {
    const s = parseStatement('如果 (来源对象.标记 == "最小化")');
    expect(s.kind).toBe('condition');
    expect(s.condition).toBe('来源对象.标记 == "最小化"');
  });

  it('识别返回与嵌入行', () => {
    expect(parseStatement('返回 (0)').kind).toBe('return');
    expect(parseStatement('返回 (0)').right).toBe('0');
    const embed = parseStatement('@ @<所欲操作的本对象>.m_npUserValue');
    expect(embed.kind).toBe('embed');
  });

  it('忽略行尾注释但保留字符串内的内容', () => {
    expect(stripLineComment('调用 ("a // b")')).toBe('调用 ("a // b")');
    expect(stripLineComment('调用 (1) // 注释')).toBe('调用 (1)');
  });

  it('括号与参数切分', () => {
    expect(extractParens('f (a, (b, c))')?.inner).toBe('a, (b, c)');
    expect(splitArgs('a, (b, c), d')).toEqual(['a', '(b, c)', 'd']);
    expect(splitArgs('"x, y", z')).toEqual(['"x, y"', 'z']);
  });
});
