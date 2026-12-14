/**
 * 紧凑显示：成员定义行上的属性表默认收起，光标停到那一行时再展开。
 *
 * 收起后类型信息由内联提示补上，属性表本身在编辑那一行时随时能展开。
 */

import { WsvIndex, WsvSymbol } from './index';
import { WsvItem } from '../parser/ast';

export interface CompactRange {
  start: { line: number; character: number };
  end: { line: number; character: number };
}

/**
 * 算出当前应该收起的属性表范围。
 *
 * @param activeLine 光标所在行；该行上的属性表保持展开
 */
export function hiddenAttributeRanges(index: WsvIndex, activeLine: number): CompactRange[] {
  const out: CompactRange[] = [];

  const visit = (items: WsvItem[]): void => {
    for (const item of items) {
      const attrs = item.attrs?.range;
      // 跨行属性表靠折叠箭头收起；这里只处理单行的，
      // 否则隐藏后那几行会变成空行
      if (
        attrs &&
        attrs.start.line === attrs.end.line &&
        (activeLine < attrs.start.line || activeLine > attrs.end.line)
      ) {
        out.push({
          start: { line: attrs.start.line, character: attrs.start.character },
          end: { line: attrs.end.line, character: attrs.end.character },
        });
      }
      visit(item.params);
      visit(item.children);
    }
  };

  if (index.program.package) {
    visit([index.program.package]);
  }
  visit(index.program.items);
  return out;
}

/**
 * 属性表已经展开时（光标在成员所在行），这个成员的内联提示就该让位。
 *
 * 属性表里已经写着「类型 = X」，再显示一遍灰色的类型提示就是重复。
 */
export function hintHiddenByAttribute(symbol: WsvSymbol, activeLine: number): boolean {
  const attrs = symbol.item?.attrs?.range;
  if (!attrs) {
    return false;
  }
  return activeLine >= attrs.start.line && activeLine <= attrs.end.line;
}

export interface CompactSummary {
  /** 属性表当前是否收起 */
  collapsed: boolean;
  /** 注释；属性表收起时靠它补上说明 */
  comment?: string;
}

/** 某个成员在当前光标位置下的收起状态 */
export function compactSummary(symbol: WsvSymbol, activeLine: number): CompactSummary {
  const attrs = symbol.item?.attrs?.range;
  const collapsed = !!attrs && (activeLine < attrs.start.line || activeLine > attrs.end.line);
  return { collapsed, comment: symbol.comment };
}
