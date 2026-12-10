/**
 * 签名帮助：调用方法时提示参数列表。
 */

import * as vscode from 'vscode';
import { getIndex } from '../parser/cache';
import { attrValue } from '../semantics/index';

export class WsvSignatureHelpProvider implements vscode.SignatureHelpProvider {
  provideSignatureHelp(
    document: vscode.TextDocument,
    position: vscode.Position,
  ): vscode.SignatureHelp | undefined {
    const text = document.getText();
    const index = getIndex(document.uri.toString(), text);

    const line = document.lineAt(position.line).text;
    const before = line.slice(0, position.character);
    const call = /([A-Za-z_一-龥][\w一-龥]*)\s*\(([^()]*)$/.exec(before);
    if (!call) {
      return undefined;
    }
    const name = call[1];

    const params = findParams(index, name);
    if (!params.length) {
      return undefined;
    }

    const label = params
      .map((p) => `${p.name} : ${p.type || '未指定类型'}`)
      .join(', ');
    const info = new vscode.SignatureInformation(`${name}(${label})`, '方法参数');
    info.parameters = params.map((p) => ({
      label: `${p.name} : ${p.type || '未指定类型'}`,
      documentation: p.comment || undefined,
    }));

    const help = new vscode.SignatureHelp();
    help.signatures = [info];
    help.activeSignature = 0;
    const active = params.findIndex((p) => before.lastIndexOf(p.name) >= 0);
    help.activeParameter = active >= 0 ? active : 0;
    return help;
  }
}

interface ParamInfo {
  name: string;
  type: string;
  comment: string;
}

/** 从文件内符号与类型索引里找同名方法的参数 */
function findParams(index: ReturnType<typeof getIndex>, name: string): ParamInfo[] {
  const collect = (syms: import('../semantics/index').WsvSymbol[]): ParamInfo[] => {
    for (const sym of syms) {
      if (sym.kind === 'method' && sym.name === name) {
        const params = (sym.item?.params ?? []).map((p) => ({
          name: p.name ?? '',
          type: attrValue(p, '类型') ?? attrValue(p, 'type') ?? '',
          comment: attrValue(p, '注释') ?? '',
        }));
        if (params.length) {
          return params;
        }
      }
      const hit = collect(sym.children);
      if (hit.length) {
        return hit;
      }
    }
    return [];
  };

  const local = collect(index.allSymbols);
  if (local.length) {
    return local;
  }

  return [];
}