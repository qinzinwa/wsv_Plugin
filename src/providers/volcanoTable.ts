/**
 * 火山 IDE「类表」视图。
 *
 * 按官方结构渲染：包表 / 类表 / 成员变量表 / 常量表 / 方法表 / 参数表，
 * 方法体语句单独成树；每组表格左侧一列是火山类表行号。
 */

import * as vscode from 'vscode';
import { getIndex } from '../parser/cache';
import { buildVolTable } from '../semantics/volcanoGroups';
import { buildVolcanoTableHtml } from '../semantics/volcanoHtml';

export class WsvVolcanoTable {
  static show(document: vscode.TextDocument): void {
    const index = getIndex(document.uri.toString(), document.getText());
    const table = buildVolTable(index);
    const file = document.uri.fsPath.split(/[\\/]/).pop() ?? '';

    const panel = vscode.window.createWebviewPanel(
      'wsv.volcanoTable',
      `火山类表: ${file}`,
      vscode.ViewColumn.Active,
      { enableScripts: true, retainContextWhenHidden: true },
    );

    panel.webview.html = buildVolcanoTableHtml(table.blocks, file, table.flat.length);

    panel.webview.onDidReceiveMessage((msg: { type?: string; line?: number }) => {
      if (msg?.type === 'reveal' && typeof msg.line === 'number') {
        const pos = new vscode.Position(msg.line, 0);
        const editor = vscode.window.activeTextEditor;
        if (editor && editor.document.uri.toString() === document.uri.toString()) {
          editor.selection = new vscode.Selection(pos, pos);
          editor.revealRange(new vscode.Range(pos, pos), vscode.TextEditorRevealType.InCenter);
        }
      }
    });
  }
}