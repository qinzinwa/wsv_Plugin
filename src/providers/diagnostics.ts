/**
 * 语法 / 语义诊断。
 */

import * as vscode from 'vscode';
import { getIndex } from '../parser/cache';
import { lint } from '../semantics/lint';
import { checkMemberAccess } from '../semantics/typeCheck';
import { checkCallArity, checkDuplicateMembers } from '../semantics/checks';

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

export function computeDiagnostics(document: vscode.TextDocument): vscode.Diagnostic[] {
  const index = getIndex(document.uri.toString(), document.getText());
  const out: vscode.Diagnostic[] = [];
  const ignored = new Set(
    vscode.workspace.getConfiguration('wsv').get<string[]>('diagnostics.ignore', []),
  );
  const skip = (code?: string): boolean => !!code && ignored.has(code);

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

  for (const diag of checkDuplicateMembers(index)) {
    if (skip(diag.code)) {
      continue;
    }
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
    d.code = diag.code;
    d.source = '火山 WSV';
    out.push(d);
  }

  for (const diag of checkCallArity(index)) {
    if (skip(diag.code)) {
      continue;
    }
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
    d.code = diag.code;
    d.source = '火山 WSV';
    out.push(d);
  }

  for (const diag of lint(index.program)) {
    if (skip(diag.code)) {
      continue;
    }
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
    if (skip(diag.code)) {
      continue;
    }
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
