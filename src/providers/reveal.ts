/**
 * 从 webview 面板跳回源码行。
 *
 * 面板获得焦点后 vscode.window.activeTextEditor 会变成 undefined，
 * 只能自己找已打开的编辑器并把它重新显示出来，否则点击没有任何反应。
 */

import * as vscode from 'vscode';

export async function revealSourceLine(document: vscode.TextDocument, line: number): Promise<void> {
  const pos = new vscode.Position(line, 0);
  const range = new vscode.Range(pos, pos);
  const editor = vscode.window.visibleTextEditors.find(
    (e) => e.document.uri.toString() === document.uri.toString(),
  );
  if (!editor) {
    await vscode.window.showTextDocument(document, { selection: range, preserveFocus: false });
    return;
  }
  editor.selection = new vscode.Selection(pos, pos);
  editor.revealRange(range, vscode.TextEditorRevealType.InCenter);
  await vscode.window.showTextDocument(editor.document, {
    selection: range,
    preserveFocus: false,
    viewColumn: editor.viewColumn,
  });
}
