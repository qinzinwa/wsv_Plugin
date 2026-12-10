/**
 * 紧凑显示：成员定义行上的属性表默认收起，光标停到那一行时再展开。
 *
 * 收起后类型信息由内联提示补上，属性表本身在编辑那一行时随时能展开。
 */

import { WsvIndex } from './index';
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
      if (attrs && (activeLine < attrs.start.line || activeLine > attrs.end.line)) {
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
