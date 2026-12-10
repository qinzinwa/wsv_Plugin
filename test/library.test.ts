import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildIndex } from '../src/semantics/index';
import { extractLibrarySymbols } from '../src/semantics/librarySymbols';

function corpus(name: string): string {
  return readFileSync(new URL(`./corpus/${name}`, import.meta.url), 'utf8');
}

describe('火山系统类库索引', () => {
  it('从源程序中提取类与成员符号', () => {
    const index = buildIndex(corpus('window.wsv'));
    const symbols = extractLibrarySymbols(index);

    const cls = symbols.find((s) => s.kind === 'class');
    expect(cls?.name).toBe('主窗口类');
    expect(cls?.baseClass).toBe('窗口');
    expect(cls?.comment).toContain('程序主窗口');

    const method = symbols.find((s) => s.name === '按钮_被单击');
    expect(method?.kind).toBe('method');
    expect(method?.className).toBe('主窗口类');
    expect(method?.detail).toBe('整数');
    expect(method?.comment).toContain('右上角两个按钮共用');

    const varSymbol = symbols.find((s) => s.name === '按钮_最小化');
    expect(varSymbol?.kind).toBe('var');
    expect(varSymbol?.detail).toBe('按钮');
  });

  it('不把参数当作类库成员', () => {
    const index = buildIndex(corpus('window.wsv'));
    const symbols = extractLibrarySymbols(index);
    expect(symbols.some((s) => s.name === '来源对象')).toBe(false);
  });
});
