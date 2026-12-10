/**
 * 大纲视图（DocumentSymbolProvider）。
 */

import * as vscode from 'vscode';
import { getIndex } from '../parser/cache';
import { WsvSymbol } from '../semantics/index';

export function toRange(r: {
  start: { line: number; character: number };
  end: { line: number; character: number };
}): vscode.Range {
  return new vscode.Range(r.start.line, r.start.character, r.end.line, r.end.character);
}

export function symbolKind(kind: WsvSymbol['kind']): vscode.SymbolKind {
  switch (kind) {
    case 'package':
      return vscode.SymbolKind.Module;
    case 'class':
      return vscode.SymbolKind.Class;
    case 'method':
      return vscode.SymbolKind.Method;
    case 'param':
      return vscode.SymbolKind.Variable;
    case 'const':
      return vscode.SymbolKind.Constant;
    case 'var':
      return vscode.SymbolKind.Variable;
    default:
      return vscode.SymbolKind.Object;
  }
}

export function toDocumentSymbol(symbol: WsvSymbol): vscode.DocumentSymbol {
  const detail = symbol.detail ?? (symbol.kind === 'method' ? '方法' : undefined);
  const result = new vscode.DocumentSymbol(
    symbol.name,
    detail ?? '',
    symbolKind(symbol.kind),
    toRange(symbol.range),
    toRange(symbol.nameRange),
  );
  result.children = symbol.children.map(toDocumentSymbol);
  return result;
}

export class WsvDocumentSymbolProvider implements vscode.DocumentSymbolProvider {
  provideDocumentSymbols(document: vscode.TextDocument): vscode.DocumentSymbol[] {
    const index = getIndex(document.uri.toString(), document.getText());
    return index.fileSymbol.children.map(toDocumentSymbol);
  }
}
