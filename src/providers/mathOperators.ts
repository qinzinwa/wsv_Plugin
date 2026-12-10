/**
 * 运算符的数学写法（编辑器实现）。
 *
 * 编辑器不能改字面量，只能把原文藏起来再注入数学符号：
 * 原文设为透明，符号用 before 插在原位置。
 */

import * as vscode from 'vscode';
import { getIndex } from '../parser/cache';
import { WsvItem } from '../parser/ast';
import { stripLineComment } from '../semantics/statements';
import { findMathOperators } from '../semantics/mathOperators';

const HIDDEN = vscode.window.createTextEditorDecorationType({
  opacity: '0',
  rangeBehavior: vscode.DecorationRangeBehavior.ClosedClosed,
});

const SYMBOL = vscode.window.createTextEditorDecorationType({
  rangeBehavior: vscode.DecorationRangeBehavior.ClosedClosed,
  before: {
    color: new vscode.ThemeColor('editorCursor.foreground'),
    fontStyle: 'bold',
  },
});

function statementsOf(items: WsvItem[], out: WsvItem[]): WsvItem[] {
  for (const item of items) {
    if (item.kind === 'statement' && item.content) {
      out.push(item);
    }
    statementsOf(item.children, out);
  }
  return out;
}

export class WsvMathOperators {
  private readonly disposables: vscode.Disposable[] = [];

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

  refresh(document: vscode.TextDocument): void {
    for (const editor of vscode.window.visibleTextEditors) {
      if (editor.document.uri.toString() === document.uri.toString()) {
        this.apply(editor);
      }
    }
  }

  refreshAll(): void {
    for (const editor of vscode.window.visibleTextEditors) {
      this.apply(editor);
    }
  }

  private apply(editor: vscode.TextEditor): void {
    const enabled =
      editor.document.languageId === 'wsv' &&
      vscode.workspace.getConfiguration('wsv').get<boolean>('mathOperators.enable', true);
    if (!enabled) {
      editor.setDecorations(HIDDEN, []);
      editor.setDecorations(SYMBOL, []);
      return;
    }
    const index = getIndex(editor.document.uri.toString(), editor.document.getText());
    const hides: vscode.Range[] = [];
    const symbols: vscode.Range[] = [];
    for (const item of statementsOf(index.program.items, [])) {
      const base = item.contentRange?.start;
      if (!base) {
        continue;
      }
      const content = stripLineComment(item.content ?? '');
      for (const edit of findMathOperators(content)) {
        const start = base.character + edit.hide.start;
        const end = base.character + edit.hide.end;
        hides.push(new vscode.Range(base.line, start, base.line, end));
        if (edit.inject) {
          symbols.push(new vscode.Range(base.line, start, base.line, start));
        }
      }
    }
    editor.setDecorations(HIDDEN, hides);
    editor.setDecorations(SYMBOL, symbols);
  }
}
