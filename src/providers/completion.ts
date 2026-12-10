/**
 * 补全：关键字、基本类型、属性名、当前作用域成员、工作区类名。
 *
 * 属性名补全是上下文相关的：位于属性表内，或正在写成员定义行时，
 * 优先给出系统属性与当前工程中已用过的自定义属性。
 */

import * as vscode from 'vscode';
import { getIndex } from '../parser/cache';
import { workspaceIndex } from '../semantics/workspace';
import { volcanoLibrary } from '../semantics/library';
import { resolveReceiverTypeByName } from '../semantics/memberAccess';
import { typeIndex } from '../semantics/types';

/** 火山系统属性（中文名与英文名） */
const SYSTEM_ATTRS = [
  '类型',
  '公开',
  '静态',
  '参考',
  '定义事件',
  '接收事件',
  '属性读',
  '属性写',
  '基础类',
  '值',
  '注释',
  '返回值注释',
  '折叠',
  '折叠2',
  '编辑时信息',
  '隐藏值属性',
];

const KEYWORDS = [
  '如果',
  '否则',
  '循环',
  '跳出循环',
  '继续循环',
  '返回',
  '真',
  '假',
  '空',
  '变量',
  '常量',
  '方法',
  '类',
  '参数',
  '包',
  '保留',
  '互换',
  '终止',
];

const TYPES = [
  '整数',
  '长整数',
  '短整数',
  '字节',
  '小数',
  '双精度小数',
  '逻辑型',
  '文本型',
  '字符',
  '字节集',
  '日期时间型',
  '对象',
  '通用类',
  '变整数',
  '数值型',
];

const MEMBER_HEAD = /^\s*(包|package|类|class|方法|method|参数|param|常量|const|变量|var)\s+\S*\s*$/;

/** 判断光标前是否处于属性表内部（未闭合的 '<'） */
function insideAttrTable(linePrefix: string): boolean {
  let depth = 0;
  let quote = '';
  for (const c of linePrefix) {
    if (quote) {
      if (c === quote) {
        quote = '';
      }
      continue;
    }
    if (c === '"' || c === "'") {
      quote = c;
      continue;
    }
    if (c === '<') {
      depth++;
    } else if (c === '>') {
      depth = Math.max(0, depth - 1);
    }
  }
  return depth > 0;
}

export class WsvCompletionItemProvider implements vscode.CompletionItemProvider {
  provideCompletionItems(
    document: vscode.TextDocument,
    position: vscode.Position,
  ): vscode.CompletionItem[] {
    const items: vscode.CompletionItem[] = [];
    const seen = new Set<string>();

    const push = (
      label: string,
      kind: vscode.CompletionItemKind,
      detail: string,
      insertText?: string,
    ): void => {
      if (!label || seen.has(label)) {
        return;
      }
      seen.add(label);
      const item = new vscode.CompletionItem(label, kind);
      item.detail = detail;
      if (insertText !== undefined) {
        item.insertText = insertText;
      }
      items.push(item);
    };

    const linePrefix = document.lineAt(position).text.slice(0, position.character);
    const inAttrTable = insideAttrTable(linePrefix);
    const inMemberHead = MEMBER_HEAD.test(linePrefix);

    const index = getIndex(document.uri.toString(), document.getText());

    // 0) 「接收者.」后的成员补全（类型感知）
    const receiver = receiverBefore(linePrefix);
    if (receiver) {
      const scope = findScope(index, position);
      const type = resolveReceiverTypeByName(index, receiver, scope);
      if (type) {
        for (const member of typeIndex.membersOf(type)) {
          push(
            member.name,
            member.kind === 'method'
              ? vscode.CompletionItemKind.Method
              : vscode.CompletionItemKind.Field,
            `${type}.${member.name}${member.detail ? ` : ${member.detail}` : ''}`,
          );
        }
        return items;
      }
    }

    // 1) 属性名补全（上下文优先）
    if (inAttrTable || inMemberHead) {
      for (const attr of SYSTEM_ATTRS) {
        push(attr, vscode.CompletionItemKind.Property, '系统属性');
      }
      // 当前文件中已使用过的自定义属性
      for (const attr of collectAttrNames(index)) {
        push(attr, vscode.CompletionItemKind.Property, '本文件使用过的属性');
      }
      for (const attr of workspaceIndex.listAttrNames()) {
        push(attr, vscode.CompletionItemKind.Property, '工程中使用过的属性');
      }
    }

    // 2) 关键字与类型
    if (!inAttrTable) {
      for (const kw of KEYWORDS) {
        push(kw, vscode.CompletionItemKind.Keyword, '关键字');
      }
      for (const t of TYPES) {
        push(t, vscode.CompletionItemKind.TypeParameter, '基本数据类型');
      }
    }

    // 3) 作用域成员
    const scope = findScope(index, position);
    for (const sym of index.fileSymbol.children) {
      push(sym.name, vscode.CompletionItemKind.Class, sym.kind === 'package' ? '包' : '类');
    }
    if (scope) {
      for (const sym of scope.children) {
        push(sym.name, vscode.CompletionItemKind.Variable, sym.detail ?? sym.kind);
      }
    }

    // 4) 工作区中的类名
    if (vscode.workspace.getConfiguration('wsv').get<boolean>('crossFile.enable', true)) {
      for (const name of workspaceIndex.listClassNames()) {
        push(name, vscode.CompletionItemKind.Class, '工作区类');
      }
    }

    // 5) 火山系统类库中的类
    if (vscode.workspace.getConfiguration('wsv').get<boolean>('library.enable', true)) {
      for (const name of volcanoLibrary.classes.keys()) {
        push(name, vscode.CompletionItemKind.Class, '火山系统类');
      }
    }

    return items;
  }
}

/** 取光标前最后一个「.」之前的接收者标识符 */
function receiverBefore(linePrefix: string): string | undefined {
  const dot = linePrefix.lastIndexOf('.');
  if (dot < 0) {
    return undefined;
  }
  const before = linePrefix.slice(0, dot);
  const match = /([A-Za-z_一-龥][\w一-龥]*)\s*$/.exec(before);
  return match?.[1];
}

function collectAttrNames(index: ReturnType<typeof getIndex>): string[] {
  const names = new Set<string>();
  const visit = (items: import('../parser/ast').WsvItem[]): void => {
    for (const item of items) {
      for (const attr of item.attrs?.attributes ?? []) {
        names.add(attr.name);
      }
      visit(item.params);
      visit(item.children);
    }
  };
  visit(index.program.items);
  if (index.program.package) {
    visit([index.program.package]);
  }
  return [...names];
}

function findScope(index: ReturnType<typeof getIndex>, position: vscode.Position) {
  return index.scopes
    .filter((s) => s.scopeRange)
    .filter((s) => {
      const r = s.scopeRange!;
      return (
        (r.start.line < position.line ||
          (r.start.line === position.line && r.start.character <= position.character)) &&
        (r.end.line > position.line ||
          (r.end.line === position.line && r.end.character >= position.character))
      );
    })
    .sort((a, b) => {
      const aLines = a.range.end.line - a.range.start.line;
      const bLines = b.range.end.line - b.range.start.line;
      return aLines - bLines;
    })[0];
}
