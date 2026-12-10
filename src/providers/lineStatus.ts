/**
 * 行号状态栏：光标所在行同时显示「源码行号」与「火山行号」。
 *
 * 火山 IDE 的类表行号和编辑器行号不是一回事，写代码时随手能对照才不至于乱。
 */

import * as vscode from 'vscode';
import { getIndex } from '../parser/cache';
import { buildLineMapping } from '../semantics/volcanoRows';

export class WsvLineStatus implements vscode.Disposable {
  private readonly item: vscode.StatusBarItem;
  private mapping?: ReturnType<typeof buildLineMapping>;

  constructor() {
    this.item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 99);
    this.item.tooltip = '当前行的源码行号与火山类表行号（点击打开对照表）';
    this.item.command = 'wsv.showLineMap';
  }

  update(document: vscode.TextDocument, position: vscode.Position): void {
    if (document.languageId !== 'wsv') {
      this.item.hide();
      return;
    }
    const index = getIndex(document.uri.toString(), document.getText());
    this.mapping = buildLineMapping(index);
    const sourceLine = position.line + 1;
    const volcanoLine = this.mapping.sourceToVolcano.get(sourceLine);
    if (volcanoLine === undefined) {
      this.item.text = `行 ${sourceLine}`;
      this.item.tooltip = '当前行没有对应的火山类表行（空行或属性表续行）';
    } else {
      this.item.text = `行 ${sourceLine} · 火山 ${volcanoLine}`;
      this.item.tooltip = `源码第 ${sourceLine} 行 = 火山类表第 ${volcanoLine} 行（点击打开对照表）`;
    }
    this.item.show();
  }

  dispose(): void {
    this.item.dispose();
  }
}