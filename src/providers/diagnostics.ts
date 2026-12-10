/**
 * 语法 / 语义诊断。
 */

import * as vscode from 'vscode';
import { getIndex } from '../parser/cache';
import { lint } from '../semantics/lint';
import { checkMemberAccess } from '../semantics/typeCheck';
import { WsvSymbol } from '../semantics/index';

function severityOf(s: string): vscode.DiagnosticSeverity {
  switch (s) {
    case 'error':
      return vscode.DiagnosticSeverity.Error;
    case 'warning':
      return vscode.DiagnosticSeverity.Warning;
    default:
      return vscode.DiagnosticSeverity.Information;
  }
}

/** 同一作用域内的重名成员检查 */
function duplicateDiagnostics(symbol: WsvSymbol, out: vscode.Diagnostic[]): void {
  const groups = new Map<string, WsvSymbol[]>();
  for (const child of symbol.children) {
    if (child.kind === 'method') {
      continue; // 允许方法重载
    }
    const list = groups.get(child.name) ?? [];
    list.push(child);
    groups.set(child.name, list);
  }
  for (const [name, list] of groups) {
    if (list.length < 2) {
      continue;
    }
    for (const dup of list.slice(1)) {
      out.push(
        new vscode.Diagnostic(
          new vscode.Range(
            dup.nameRange.start.line,
            dup.nameRange.start.character,
            dup.nameRange.end.line,
            dup.nameRange.end.character,
          ),
          `同一作用域内存在重复的${name === dup.name ? `成员 "${dup.name}"` : '成员'}`,
          vscode.DiagnosticSeverity.Warning,
        ),
      );
    }
  }
  for (const child of symbol.children) {
    duplicateDiagnostics(child, out);
  }
}

export function computeDiagnostics(document: vscode.TextDocument): vscode.Diagnostic[] {
  const index = getIndex(document.uri.toString(), document.getText());
  const out: vscode.Diagnostic[] = [];

  for (const diag of index.program.diagnostics) {
    const d = new vscode.Diagnostic(
      new vscode.Range(
        diag.range.start.line,
        diag.range.start.character,
        diag.range.end.line,
        diag.range.end.character,
      ),
      diag.message,
      severityOf(diag.severity),
    );
    if (diag.code) {
      d.code = diag.code;
    }
    d.source = '火山 WSV';
    out.push(d);
  }

  if (!index.program.header) {
    const d = new vscode.Diagnostic(
      new vscode.Range(0, 0, 0, 0),
      '缺少文档头 "<火山程序 类型 = \\"通常\\" 版本 = 1 />"',
      vscode.DiagnosticSeverity.Warning,
    );
    d.code = 'missing-header';
    d.source = '火山 WSV';
    out.push(d);
  }

  duplicateDiagnostics(index.fileSymbol, out);

  for (const diag of lint(index.program)) {
    const d = new vscode.Diagnostic(
      new vscode.Range(
        diag.range.start.line,
        diag.range.start.character,
        diag.range.end.line,
        diag.range.end.character,
      ),
      diag.message,
      severityOf(diag.severity),
    );
    if (diag.code) {
      d.code = diag.code;
    }
    d.source = '火山 WSV';
    out.push(d);
  }

  for (const diag of checkMemberAccess(index)) {
    const d = new vscode.Diagnostic(
      new vscode.Range(
        diag.range.start.line,
        diag.range.start.character,
        diag.range.end.line,
        diag.range.end.character,
      ),
      diag.message,
      severityOf(diag.severity),
    );
    if (diag.code) {
      d.code = diag.code;
    }
    d.source = '火山 WSV';
    out.push(d);
  }

  return out;
}
