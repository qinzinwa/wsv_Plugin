/**
 * 紧凑显示的编辑器实现。
 *
 * 编辑器没有「折叠行内一段文字」的能力，只能把属性表文字设为透明；
 * 光标进入那一行时取消透明，属性表就回来了，文件内容始终没被改过。
 */

import * as vscode from 'vscode';
import { getIndex } from '../parser/cache';
import { hiddenAttributeRanges } from '../semantics/compactAttributes';

const HIDDEN = vscode.window.createTextEditorDecorationType({
  opacity: '0',
  rangeBehavior: vscode.DecorationRangeBehavior.ClosedClosed,
});

export class WsvCompactAttributes {
  private readonly disposables: vscode.Disposable[] = [];
  private lastTrigger = 0;

  constructor() {
    this.disposables.push(
      vscode.window.onDidChangeTextEditorSelection((e) => this.apply(e.textEditor)),
      vscode.window.onDidChangeActiveTextEditor((e) => {
        if (e) {
          this.apply(e);
        }
      }),
    );
  }

  dispose(): void {
    for (const item of this.disposables) {
      item.dispose();
    }
  }

  /** 文档内容变化后重算 */
  refresh(document: vscode.TextDocument): void {
    for (const editor of vscode.window.visibleTextEditors) {
      if (editor.document.uri.toString() === document.uri.toString()) {
        this.apply(editor);
      }
    }
  }

  /** 所有打开的编辑器重算 */
  refreshAll(): void {
    for (const editor of vscode.window.visibleTextEditors) {
      this.apply(editor);
    }
  }

  private apply(editor: vscode.TextEditor): void {
    const enabled =
      editor.document.languageId === 'wsv' &&
      vscode.workspace.getConfiguration('wsv').get<boolean>('compactAttributes.enable', true);
    if (!enabled) {
      editor.setDecorations(HIDDEN, []);
      return;
    }
    const index = getIndex(editor.document.uri.toString(), editor.document.getText());
    const line = editor.selection.active.line;
    const ranges = hiddenAttributeRanges(index, line).map(
      (r) => new vscode.Range(r.start.line, r.start.character, r.end.line, r.end.character),
    );
    editor.setDecorations(HIDDEN, ranges);
    this.triggerHints();
  }

  /** 内联提示里带着注释，注释跟光标走，得手动让它重算一次 */
  private triggerHints(): void {
    const now = Date.now();
    if (now - this.lastTrigger < 400) {
      return;
    }
    this.lastTrigger = now;
    void vscode.commands.executeCommand('editor.action.inlayHints.trigger').then(undefined, () => undefined);
  }
}
