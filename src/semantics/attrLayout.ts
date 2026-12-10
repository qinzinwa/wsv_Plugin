/**
 * 属性表排版：把挤在一行的属性表拆成一行一个属性，改回来再合并。
 *
 * 火山允许属性表跨行书写，编辑器里逐条看、逐条改比挤在一行强。
 */

import { Rng, WsvItem } from '../parser/ast';

function lineOf(source: string, line: number): string {
  return source.split(/\r?\n/)[line] ?? '';
}

/** 成员所在行的缩进 */
function indentOf(source: string, line: number): string {
  const text = lineOf(source, line);
  const match = /^[ \t]*/.exec(text);
  return match ? match[0] : '';
}

/** 每个属性的原文（按源码切出来，避免重新拼值丢掉转义） */
function attrTexts(source: string, item: WsvItem): string[] {
  const attrs = item.attrs?.attributes ?? [];
  return attrs.map((attr) => {
    const start = attr.nameRange.start;
    const end = attr.valueRange?.end ?? attr.nameRange.end;
    if (start.line !== end.line) {
      return '';
    }
    return lineOf(source, start.line).slice(start.character, end.character);
  });
}

export interface AttrLayout {
  /** 替换文本 */
  text: string;
  /** 替换范围（整个属性表，含尖括号） */
  range: Rng;
}

/** 拆成一行一个属性 */
export function expandAttrTable(source: string, item: WsvItem): AttrLayout | undefined {
  const attrs = item.attrs;
  if (!attrs || attrs.attributes.length < 2) {
    return undefined;
  }
  const parts = attrTexts(source, item);
  if (parts.some((p) => !p)) {
    return undefined;
  }
  const indent = indentOf(source, item.range.start.line);
  return {
    text: '<' + parts.join('\n' + indent + '    ') + '>',
    range: attrs.range,
  };
}

/** 合并成一行 */
export function collapseAttrTable(source: string, item: WsvItem): AttrLayout | undefined {
  const attrs = item.attrs;
  if (!attrs || attrs.attributes.length < 2) {
    return undefined;
  }
  if (attrs.range.start.line === attrs.range.end.line) {
    return undefined;
  }
  const parts = attrTexts(source, item);
  if (parts.some((p) => !p)) {
    return undefined;
  }
  return {
    text: '<' + parts.join(' ') + '>',
    range: attrs.range,
  };
}
