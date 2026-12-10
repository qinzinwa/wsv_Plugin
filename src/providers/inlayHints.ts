/**
 * 内联提示（Inlay Hints）：在成员名后显示类型 / 返回类型 / 公开等关键属性，
 * 相当于把火山 IDE 的类型信息直接摊在代码上，不用逐个悬停。
 */

import * as vscode from 'vscode';
import { getIndex } from '../parser/cache';
import { attrValue } from '../semantics/index';

export class WsvInlayHintProvider implements vscode.InlayHintsProvider {
  provideInlayHints(
    document: vscode.TextDocument,
    range: vscode.Range,
  ): vscode.InlayHint[] {
    if (!vscode.workspace.getConfiguration('wsv').get<boolean>('inlayHints.enable', true)) {
      return [];
    }
    const index = getIndex(document.uri.toString(), document.getText());
    const hints: vscode.InlayHint[] = [];

    const push = (kind: vscode.InlayHintKind, label: string, line: number, character: number): void => {
      if (line < range.start.line || line > range.end.line) {
        return;
      }
      const pos = new vscode.Position(line, character);
      const hint = new vscode.InlayHint(pos, label, kind);
      hint.paddingLeft = true;
      hints.push(hint);
    };

    for (const sym of index.allSymbols) {
      if (!sym.nameRange) {
        continue;
      }
      const line = sym.nameRange.start.line;
      const end = sym.nameRange.end;
      switch (sym.kind) {
        case 'var':
        case 'const': {
          const type = sym.detail;
          if (type) {
            push(vscode.InlayHintKind.Type, `: ${type}`, line, end.character);
          }
          const value = sym.item ? attrValue(sym.item, '值') ?? attrValue(sym.item, 'value') : undefined;
          if (value) {
            push(vscode.InlayHintKind.Parameter, `= ${value}`, line, end.character);
          }
          break;
        }
        case 'param': {
          const type = sym.detail;
          if (type) {
            push(vscode.InlayHintKind.Type, `: ${type}`, line, end.character);
          }
          break;
        }
        case 'method': {
          const ret = sym.detail;
          if (ret) {
            push(vscode.InlayHintKind.Type, ` → ${ret}`, line, end.character);
          }
          break;
        }
        case 'class': {
          const base = sym.detail;
          if (base) {
            push(vscode.InlayHintKind.Type, ` : ${base}`, line, end.character);
          }
          break;
        }
        default:
          break;
      }
    }

    return hints;
  }
}
