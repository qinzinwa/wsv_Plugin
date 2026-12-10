/**
 * 快速修复（Code Action）：把诊断变成一键可改的动作。
 *
 *  - 缺少文档头 → 在文件首行插入标准文档头
 *  - 成员缺少名称 → 提示正确写法
 *  - 未闭合的代码块 → 提示检查
 */

import * as vscode from 'vscode';
import { getIndex } from '../parser/cache';

const HEADER = '<火山程序 类型 = "通常" 版本 = 1 />';

export class WsvCodeActionProvider implements vscode.CodeActionProvider {
  provideCodeActions(
    document: vscode.TextDocument,
    range: vscode.Range | vscode.Selection,
    context: vscode.CodeActionContext,
  ): vscode.CodeAction[] {
    const actions: vscode.CodeAction[] = [];
    const index = getIndex(document.uri.toString(), document.getText());

    for (const diag of context.diagnostics) {
      if (!diag.source || !diag.source.startsWith('火山')) {
        continue;
      }
      const code = typeof diag.code === 'string' ? diag.code : '';

      if (code === 'missing-header') {
        const action = new vscode.CodeAction('插入标准文档头', vscode.CodeActionKind.QuickFix);
        action.diagnostics = [diag];
        action.edit = new vscode.WorkspaceEdit();
        action.edit.insert(document.uri, new vscode.Position(0, 0), HEADER + '\n');
        action.isPreferred = true;
        actions.push(action);
        continue;
      }

      if (code === 'member-name-missing') {
        const action = new vscode.CodeAction('查看成员定义的正确写法', vscode.CodeActionKind.QuickFix);
        action.diagnostics = [diag];
        action.command = {
          command: 'wsv.showOutline',
          title: '显示结构大纲',
        };
        actions.push(action);
        continue;
      }

      if (code === 'block-unclosed' || code === 'attr-unclosed') {
        const action = new vscode.CodeAction('定位到未闭合的位置', vscode.CodeActionKind.QuickFix);
        action.diagnostics = [diag];
        action.edit = new vscode.WorkspaceEdit();
        action.edit.insert(document.uri, new vscode.Position(diag.range.start.line, 0), '// TODO: 补齐上方未闭合的块\n');
        actions.push(action);
      }
    }

    void range;
    void index;
    return actions;
  }
}