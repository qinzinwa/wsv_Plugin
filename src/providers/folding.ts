/**
 * 语义折叠。
 *
 * 策略：
 *  - 成员（类 / 方法 / 语句块）可从成员定义行整体折叠到代码块结束，
 *    折叠后仍能看到成员名，符合 IDE 习惯；
 *  - 不再自动折叠跨行属性表 —— 火山 IDE 的属性表是成员定义的一部分，
 *    自动折起来会把成员类型和备注一起藏掉，反而看不清。
 */

import * as vscode from 'vscode';
import { getIndex } from '../parser/cache';
import { WsvItem } from '../parser/ast';

export class WsvFoldingRangeProvider implements vscode.FoldingRangeProvider {
  provideFoldingRanges(document: vscode.TextDocument): vscode.FoldingRange[] {
    const index = getIndex(document.uri.toString(), document.getText());
    const ranges: vscode.FoldingRange[] = [];

    const visit = (items: WsvItem[]): void => {
      for (const item of items) {
        if (item.blockRange && item.blockRange.start.line !== item.blockRange.end.line) {
          // 从成员定义行折叠到代码块结束
          ranges.push(
            new vscode.FoldingRange(item.range.start.line, item.blockRange.end.line, vscode.FoldingRangeKind.Region),
          );
        }
        visit(item.params);
        visit(item.children);
      }
    };

    if (index.program.package) {
      visit([index.program.package]);
    }
    visit(index.program.items);
    return ranges;
  }
}