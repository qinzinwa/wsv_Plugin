/**
 * 文档格式化：按代码块层级规范化缩进（4 空格），跨行属性表的续行
 * 对齐到 "<" 之后 —— 与火山 IDE 的排版一致。
 */

import * as vscode from 'vscode';
import { getIndex } from '../parser/cache';
import { computeIndents } from '../semantics/indent';

export class WsvFormattingProvider implements vscode.DocumentFormattingEditProvider {
  provideDocumentFormattingEdits(document: vscode.TextDocument): vscode.TextEdit[] {
    if (!vscode.workspace.getConfiguration('wsv').get<boolean>('format.enable', true)) {
      return [];
    }
    const text = document.getText();
    const index = getIndex(document.uri.toString(), text);
    // 存在语法错误时不进行格式化，避免破坏代码
    if (index.program.diagnostics.some((d) => d.severity === 'error')) {
      return [];
    }

    const indents = computeIndents(text, index);
    const lines = text.split(/\r?\n/);
    const out: string[] = [];

    lines.forEach((raw, lineNo) => {
      const trimmed = raw.trim();
      if (!trimmed) {
        out.push('');
        return;
      }
      out.push(' '.repeat(indents.get(lineNo) ?? 0) + trimmed);
    });

    const eol = text.includes('\r\n') ? '\r\n' : '\n';
    const formatted = out.join(eol);
    if (formatted === text) {
      return [];
    }
    const whole = new vscode.Range(document.positionAt(0), document.positionAt(text.length));
    return [vscode.TextEdit.replace(whole, formatted)];
  }
}