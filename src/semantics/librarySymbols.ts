/**
 * 火山系统类库符号提取（纯函数，不依赖 vscode，便于单测）。
 */

import { WsvIndex } from './index';

export interface LibrarySymbol {
  name: string;
  kind: string;
  detail?: string;
  comment?: string;
  baseClass?: string;
  className?: string;
  nameRange: { start: { line: number; character: number }; end: { line: number; character: number } };
}

export function extractLibrarySymbols(index: WsvIndex): LibrarySymbol[] {
  const out: LibrarySymbol[] = [];
  for (const sym of index.fileSymbol.children) {
    if (sym.kind !== 'class') {
      continue;
    }
    const base = sym.item?.attrs?.attributes.find((a) => a.name === '基础类' || a.name === 'base_class')?.value?.text;
    out.push({
      name: sym.name,
      kind: 'class',
      baseClass: base,
      comment: sym.comment,
      nameRange: sym.nameRange,
    });
    for (const member of sym.children) {
      if (member.kind === 'param' || member.kind === 'package') {
        continue;
      }
      out.push({
        name: member.name,
        kind: member.kind,
        detail: member.detail,
        comment: member.comment,
        className: sym.name,
        nameRange: member.nameRange,
      });
    }
  }
  return out;
}
