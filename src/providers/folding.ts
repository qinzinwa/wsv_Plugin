/**
 * 语义折叠。
 *
 * 策略：
 *  - 成员（类 / 方法 / 语句块）可从成员定义行整体折叠到代码块结束，
 *    折叠后仍能看到成员名，符合 IDE 习惯；
 *  - 参数列表单独成段折叠，方法头下面一长串参数可以收起来；
 *  - 跨行属性表折到属性表起始行，长属性不再占满整屏。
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
        // 参数列表：连续几行参数收成一个折叠块
        if (item.params.length) {
          const first = item.params[0];
          const last = item.params[item.params.length - 1];
          if (last.range.end.line > first.range.start.line) {
            ranges.push(
              new vscode.FoldingRange(first.range.start.line, last.range.end.line, vscode.FoldingRangeKind.Region),
            );
          }
        }
        // 跨行属性表：折到属性表起始行
        const attrs = item.attrs?.range;
        if (attrs && attrs.start.line !== attrs.end.line) {
          ranges.push(new vscode.FoldingRange(attrs.start.line, attrs.end.line, vscode.FoldingRangeKind.Region));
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