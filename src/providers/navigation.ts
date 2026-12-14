/**
 * 导航类能力：悬停、跳转定义、查找引用、重命名。
 */

import * as vscode from 'vscode';
import { getIndex } from '../parser/cache';
import {
  Occurrence,
  WsvIndex,
  WsvSymbol,
  attributeAt,
  occurrenceAt,
  referencesOf,
  resolveOccurrence,
} from '../semantics/index';
import { workspaceIndex } from '../semantics/workspace';
import { describeLibraryClass, describeLibraryMember, volcanoLibrary } from '../semantics/library';
import { resolveMemberAccess, resolveReceiverTypeByName } from '../semantics/memberAccess';
import { MemberInfo } from '../semantics/types';
import { toRange } from './symbols';

function offsetOf(document: vscode.TextDocument, position: vscode.Position): number {
  return document.offsetAt(position);
}

/** 成员信息 → 位置 */
function locationOfMember(member: MemberInfo): vscode.Location | undefined {
  if (!member.file || !member.nameRange) {
    return undefined;
  }
  return new vscode.Location(vscode.Uri.file(member.file), toRange(member.nameRange));
}

function findOccurrence(index: WsvIndex, document: vscode.TextDocument, position: vscode.Position): Occurrence | undefined {
  const offset = offsetOf(document, position);
  return occurrenceAt(index, offset);
}

const KIND_LABEL: Record<string, string> = {
  package: '包',
  class: '类',
  method: '方法',
  param: '参数',
  const: '常量',
  var: '变量',
  file: '文件',
};

const KIND_ICON: Record<string, string> = {
  package: '`📦`',
  class: '`🏷️`',
  method: '`⚙️`',
  param: '`🔹`',
  const: '`🔒`',
  var: '`📦`',
  file: '`📄`',
};

/** 成员属性 → 表格行 */
function attrRows(symbol: WsvSymbol): [string, string][] {
  const rows: [string, string][] = [];
  const attrs = symbol.item?.attrs?.attributes ?? [];
  const names = attrs.map((a) => a.name);
  const value = (n: string): string | undefined => {
    const hit = attrs.find((a) => a.name === n);
    if (!hit) {
      return undefined;
    }
    if (!hit.value) {
      return '真';
    }
    return hit.value.decoded !== undefined ? String(hit.value.decoded) : hit.value.text;
  };
  if (symbol.kind === 'class') {
    const base = value('基础类') ?? value('base_class');
    if (base) {
      rows.push(['基础类', base]);
    }
  } else if (symbol.detail) {
    rows.push([symbol.kind === 'method' ? '返回值类型' : '类型', symbol.detail]);
  }
  if (names.includes('公开') || names.includes('public')) {
    rows.push(['公开', '是']);
  }
  if (names.includes('静态') || names.includes('static')) {
    rows.push(['静态', '是']);
  }
  if (names.includes('参考') || names.includes('ref')) {
    rows.push(['参考', '是']);
  }
  const ret = value('返回值注释') ?? value('res_explain');
  if (ret) {
    rows.push(['返回值备注', ret]);
  }
  return rows;
}

/** 现代化悬停：图标 + 签名 + 属性表 + 注释 */
function symbolMarkdown(symbol: WsvSymbol): string {
  const kind = KIND_LABEL[symbol.kind] ?? symbol.kind;
  const icon = KIND_ICON[symbol.kind] ?? '`•`';
  let signature: string;
  switch (symbol.kind) {
    case 'method':
      signature = `方法 ${symbol.name} (${symbol.detail ?? ''})`;
      break;
    case 'class':
      signature = `类 ${symbol.name}${symbol.detail ? ` : ${symbol.detail}` : ''}`;
      break;
    case 'param':
      signature = `参数 ${symbol.name} : ${symbol.detail ?? '未指定类型'}`;
      break;
    case 'var':
    case 'const':
      signature = `${kind} ${symbol.name} : ${symbol.detail ?? '未指定类型'}`;
      break;
    default:
      signature = `${kind} ${symbol.name}`;
      break;
  }

  const md = new vscode.MarkdownString();
  md.isTrusted = true;
  md.supportHtml = false;
  md.appendMarkdown(`${icon} **${kind}** · \`${signature}\``);
  md.appendMarkdown('\n\n');

  const rows = attrRows(symbol);
  if (rows.length) {
    md.appendMarkdown('| 属性 | 值 |\n| --- | --- |\n');
    for (const [k, v] of rows) {
      md.appendMarkdown(`| ${k} | ${v} |\n`);
    }
    md.appendMarkdown('\n');
  }

  if (symbol.comment) {
    md.appendMarkdown(`> ${symbol.comment.replace(/\n/g, '\n> ')}\n`);
  }
  return md.value;
}

export class WsvHoverProvider implements vscode.HoverProvider {
  provideHover(document: vscode.TextDocument, position: vscode.Position): vscode.Hover | undefined {
    const index = getIndex(document.uri.toString(), document.getText());

    // 属性表里的属性名与属性值：这些不参与标识符收集，只能单独找
    const attr = attributeAt(index, position);
    if (attr) {
      const md = new vscode.MarkdownString();
      md.isTrusted = true;
      md.appendMarkdown(`\`${attr.name}\` = \`${attr.value ?? ''}\``);
      if (attr.owner) {
        md.appendMarkdown(`\n\n属于 **${attr.owner}**`);
      }
      return new vscode.Hover(md);
    }

    const occ = findOccurrence(index, document, position);
    if (!occ) {
      return undefined;
    }
    // 成员访问：`接收者.成员`
    const access = resolveMemberAccess(index, occ);
    if (access) {
      const md = new vscode.MarkdownString();
      md.isTrusted = true;
      md.appendMarkdown(`⚙️ **成员** · \`${access.owner}.${access.member.name}\``);
      md.appendMarkdown('\n\n');
      const kindText: Record<string, string> = {
        method: '方法',
        var: '变量',
        const: '常量',
        class: '类',
      };
      const rows: [string, string][] = [['类别', kindText[access.member.kind] ?? access.member.kind]];
      if (access.member.detail) {
        rows.push([access.member.kind === 'method' ? '返回值类型' : '类型', access.member.detail]);
      }
      if (access.member.comment) {
        rows.push(['备注', access.member.comment]);
      }
      md.appendMarkdown('| 属性 | 值 |\n| --- | --- |\n');
      for (const [k, v] of rows) {
        md.appendMarkdown(`| ${k} | ${v} |\n`);
      }
      if (access.member.file) {
        md.appendMarkdown(`\n${access.member.file}`);
      }
      return new vscode.Hover(md);
    }
    const symbol = resolveOccurrence(index, occ);
    if (symbol) {
      // 不给范围：悬停框跟着鼠标走，之前指向定义行会跳到别处
      return new vscode.Hover(new vscode.MarkdownString(symbolMarkdown(symbol)));
    }
    // 成员访问但类型里找不到：说清楚是类型未知还是确实没有
    if (occ.receiver) {
      const type = resolveReceiverTypeByName(index, occ.receiver, occ.scope);
      const md = new vscode.MarkdownString();
      md.isTrusted = true;
      md.appendMarkdown(`⚙️ **成员** · \`${occ.receiver}.${occ.name}\``);
      md.appendMarkdown('\n\n');
      md.appendMarkdown(
        type
          ? `类型 **${type}** 里没有这个成员。`
          : '接收者的类型未知，未做成员校验。',
      );
      return new vscode.Hover(md);
    }
    // 系统类库回退
    const libClass = volcanoLibrary.findClass(occ.name);
    if (libClass) {
      return new vscode.Hover(new vscode.MarkdownString(describeLibraryClass(libClass)));
    }
    const libMembers = volcanoLibrary.findMembers(occ.name);
    if (libMembers.length) {
      return new vscode.Hover(new vscode.MarkdownString(describeLibraryMember(libMembers[0])));
    }
    return undefined;
  }
}

export class WsvDefinitionProvider implements vscode.DefinitionProvider {
  provideDefinition(document: vscode.TextDocument, position: vscode.Position): vscode.Definition | undefined {
    const index = getIndex(document.uri.toString(), document.getText());
    const occ = findOccurrence(index, document, position);
    if (!occ) {
      return undefined;
    }
    // 成员访问：`接收者.成员`
    const access = resolveMemberAccess(index, occ);
    if (access) {
      const location = locationOfMember(access.member);
      if (location) {
        return location;
      }
    }
    const symbol = resolveOccurrence(index, occ);
    if (symbol) {
      return new vscode.Location(document.uri, toRange(symbol.nameRange));
    }
    // 跨文件回退
    if (!vscode.workspace.getConfiguration('wsv').get<boolean>('crossFile.enable', true)) {
      return undefined;
    }
    const hit = workspaceIndex.find(occ.name, document.uri.toString());
    if (hit) {
      return new vscode.Location(hit.uri, toRange(hit.symbol.nameRange));
    }
    // 系统类库回退
    const libClass = volcanoLibrary.findClass(occ.name);
    if (libClass) {
      return new vscode.Location(libClass.uri, toRange(libClass.nameRange));
    }
    const libMembers = volcanoLibrary.findMembers(occ.name);
    if (libMembers.length) {
      return new vscode.Location(libMembers[0].uri, toRange(libMembers[0].nameRange));
    }
    return undefined;
  }
}

export class WsvReferenceProvider implements vscode.ReferenceProvider {
  provideReferences(
    document: vscode.TextDocument,
    position: vscode.Position,
    _context: vscode.ReferenceContext,
  ): vscode.Location[] {
    const index = getIndex(document.uri.toString(), document.getText());
    const occ = findOccurrence(index, document, position);
    if (!occ) {
      return [];
    }
    const symbol = resolveOccurrence(index, occ);
    if (!symbol) {
      return [];
    }
    const locations = referencesOf(index, symbol).map((o) => new vscode.Location(document.uri, toRange(o.range)));
    if (vscode.workspace.getConfiguration('wsv').get<boolean>('crossFile.enable', true)) {
      for (const ref of workspaceIndex.findReferences(symbol.name, document.uri.toString())) {
        locations.push(new vscode.Location(ref.uri, toRange(ref.range)));
      }
    }
    return locations;
  }
}

export class WsvRenameProvider implements vscode.RenameProvider {
  provideRenameEdits(
    document: vscode.TextDocument,
    position: vscode.Position,
    newName: string,
  ): vscode.WorkspaceEdit | undefined {
    const index = getIndex(document.uri.toString(), document.getText());
    const occ = findOccurrence(index, document, position);
    if (!occ) {
      return undefined;
    }
    const symbol = resolveOccurrence(index, occ);
    if (!symbol) {
      return undefined;
    }
    const edit = new vscode.WorkspaceEdit();
    for (const ref of referencesOf(index, symbol)) {
      edit.replace(document.uri, toRange(ref.range), newName);
    }
    // 跨文件重命名（默认关闭）
    if (vscode.workspace.getConfiguration('wsv').get<boolean>('crossFileRename.enable', false)) {
      for (const ref of workspaceIndex.findReferences(symbol.name, document.uri.toString())) {
        edit.replace(ref.uri, toRange(ref.range), newName);
      }
    }
    return edit;
  }
}
