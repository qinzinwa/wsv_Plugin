import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildIndex } from '../src/semantics/index';
import { buildControls, isControlType, parseLayout } from '../src/semantics/controls';

function corpus(name: string): string {
  return readFileSync(new URL(`./corpus/${name}`, import.meta.url), 'utf8');
}

describe('控件解析', () => {
  it('识别界面控件类型', () => {
    expect(isControlType('按钮')).toBe(true);
    expect(isControlType('窗口')).toBe(true);
    expect(isControlType('编辑框')).toBe(true);
    expect(isControlType('整数')).toBe(false);
    expect(isControlType('')).toBe(false);
  });

  it('解析布局属性文本', () => {
    const layout = parseLayout('id = 101\r\npos = "868, 0, 46, 32"');
    expect(layout).toEqual([
      { key: 'id', value: '101' },
      { key: 'pos', value: '868, 0, 46, 32' },
    ]);
  });

  it('从源程序中提取控件', () => {
    const index = buildIndex(corpus('window.wsv'));
    const controls = buildControls(index);
    expect(controls.map((c) => c.name)).toEqual(['按钮_最小化', '关闭按钮']);
    const min = controls[0];
    expect(min.type).toBe('按钮');
    expect(min.className).toBe('主窗口类');
    expect(min.title).toBe('—');
    expect(min.mark).toBe('最小化');
    expect(min.layout).toEqual([
      { key: 'id', value: '101' },
      { key: 'pos', value: '868, 0, 46, 32' },
    ]);
    expect(min.line).toBeGreaterThan(0);
  });
});
