/**
 * 按 Enter 自动缩进：用户敲回车后立刻把新行缩进到结构上正确的位置。
 *
 * VS Code 自带的 indentationRules 只能靠正则猜火山的结构，
 * 这里直接用解析结果算：代码块层级 + 属性表续行对齐。
 */

import * as vscode from 'vscode';
import { getIndex } from '../parser/cache';
import { indentForLine } from '../semantics/indent';

export class WsvOnTypeFormattingProvider implements vscode.OnTypeFormattingEditProvider {
  provideOnTypeFormattingEdits(
    document: vscode.TextDocument,
    position: vscode.Position,
    ch: string,
    options: vscode.FormattingOptions,
  ): vscode.TextEdit[] {
    if (ch !== '\n') {
      return [];
    }
    if (!vscode.workspace.getConfiguration('wsv').get<boolean>('autoIndent.enable', true)) {
      return [];
    }

    const lineNo = position.line;
    const text = document.getText();
    const index = getIndex(document.uri.toString(), text);
    const want = indentForLine(text, index, lineNo);

    const line = document.lineAt(lineNo);
    const current = line.text.match(/^\s*/)?.[0].length ?? 0;
    if (current === want) {
      return [];
    }
    // 只替换新行开头的空白，不动已输入的内容
    const range = new vscode.Range(lineNo, 0, lineNo, current);
    return [vscode.TextEdit.replace(range, ' '.repeat(want))];
  }
}