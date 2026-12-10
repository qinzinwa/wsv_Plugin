/**
 * 工程文件（.vprj / .vsln / .vgrp）相关能力：大纲、路径跳转、工程结构查看。
 */

import * as vscode from 'vscode';
import { ProjDocument, ProjNode, parseProject } from '../project/parser';
import { ProjectInfo, projectKindOf, readProjectInfo } from '../project/model';

export const PROJECT_SELECTOR: vscode.DocumentSelector = [
  { language: 'volcano-project', scheme: '*' },
];

const cache = new Map<string, { text: string; doc: ProjDocument; info: ProjectInfo }>();

export function getProjectDocument(uri: string, text: string): { doc: ProjDocument; info: ProjectInfo } {
  const hit = cache.get(uri);
  if (hit && hit.text === text) {
    return { doc: hit.doc, info: hit.info };
  }
  const doc = parseProject(text);
  const kind = projectKindOf(text) ?? 'vprj';
  const info = readProjectInfo(doc, kind);
  cache.set(uri, { text, doc, info });
  return { doc, info };
}

export function clearProjectCache(uri?: string): void {
  if (uri) {
    cache.delete(uri);
  } else {
    cache.clear();
  }
}

/* ------------------------------------------------------------------ */
/* 大纲                                                                */
/* ------------------------------------------------------------------ */

function symbolKind(key: string, isBlock: boolean): vscode.SymbolKind {
  if (isBlock) {
    if (key === 'files' || key === 'file') {
      return vscode.SymbolKind.File;
    }
    if (key === 'root_filter' || key === 'child_filter') {
      return vscode.SymbolKind.Namespace;
    }
    return vscode.SymbolKind.Module;
  }
  if (key.endsWith('.file_name') || key.endsWith('file_name')) {
    return vscode.SymbolKind.File;
  }
  if (key === 'name' || key === 'project_identifier' || key === 'doc_format_version') {
    return vscode.SymbolKind.Property;
  }
  return vscode.SymbolKind.Field;
}

function toSymbol(node: ProjNode): vscode.DocumentSymbol {
  const range = new vscode.Range(
    node.keyRange.startLine,
    node.keyRange.startChar,
    node.keyRange.endLine,
    node.keyRange.endChar,
  );
  const symbol = new vscode.DocumentSymbol(
    node.key,
    node.isBlock ? '' : (node.value ?? ''),
    symbolKind(node.key, node.isBlock),
    range,
    range,
  );
  symbol.children = node.children.map(toSymbol);
  return symbol;
}

export class ProjectSymbolProvider implements vscode.DocumentSymbolProvider {
  provideDocumentSymbols(document: vscode.TextDocument): vscode.DocumentSymbol[] {
    const { doc } = getProjectDocument(document.uri.toString(), document.getText());
    return doc.root.children.map(toSymbol);
  }
}

/* ------------------------------------------------------------------ */
/* 路径跳转                                                            */
/* ------------------------------------------------------------------ */

const PATH_RE = /[^\s"']+\.(wsv|vprj|vsln|vgrp)/i;

export class ProjectDefinitionProvider implements vscode.DefinitionProvider {
  provideDefinition(document: vscode.TextDocument, position: vscode.Position): vscode.Definition | undefined {
    const line = document.lineAt(position.line).text;
    const match = PATH_RE.exec(line);
    if (!match) {
      return undefined;
    }
    // 光标必须落在路径上
    if (position.character < match.index || position.character > match.index + match[0].length) {
      return undefined;
    }
    let rel = match[0].replace(/\\\\/g, '\\');
    const base = vscode.Uri.file(document.uri.fsPath.replace(/[\\/][^\\/]+$/, ''));
    // 类库路径以 *plugins 开头，指向火山安装目录，无法定位
    if (rel.startsWith('*')) {
      return undefined;
    }
    const target = vscode.Uri.joinPath(base, ...rel.split(/[\\/]/).filter(Boolean));
    return new vscode.Location(target, new vscode.Position(0, 0));
  }
}

/* ------------------------------------------------------------------ */
/* 命令                                                                */
/* ------------------------------------------------------------------ */

function printTree(node: ProjNode, depth: number, out: string[]): void {
  for (const child of node.children) {
    const pad = '  '.repeat(depth);
    out.push(`${pad}${child.key}${child.isBlock ? '' : ` = ${child.value ?? ''}`}`);
    if (child.isBlock) {
      printTree(child, depth + 1, out);
    }
  }
}

export function describeProject(info: ProjectInfo): string[] {
  const lines: string[] = [];
  lines.push(`类型: ${info.kind.toUpperCase()}`);
  if (info.name) {
    lines.push(`名称: ${info.name}`);
  }
  if (info.identifier) {
    lines.push(`标识: ${info.identifier}`);
  }
  if (info.sourceFiles.length) {
    lines.push(`源文件 (${info.sourceFiles.length}):`);
    for (const f of info.sourceFiles) {
      lines.push(`  ${f}`);
    }
  }
  if (info.subProjects.length) {
    lines.push(`子项目 (${info.subProjects.length}):`);
    for (const p of info.subProjects) {
      lines.push(`  ${p}`);
    }
  }
  if (info.modules.length) {
    lines.push(`依赖模块 (${info.modules.length}):`);
    for (const m of info.modules) {
      lines.push(`  ${m.name} — ${m.path}${m.numFiles ? ` (${m.numFiles} 个文件)` : ''}`);
    }
  }
  if (info.settings.length) {
    lines.push('设置:');
    for (const s of info.settings) {
      lines.push(`  ${s.key} = ${s.value}`);
    }
  }
  if (info.extras.length) {
    lines.push('其它:');
    for (const e of info.extras) {
      lines.push(`  ${e.key} = ${e.value}`);
    }
  }
  return lines;
}

export async function showProjectStructure(document: vscode.TextDocument, output: vscode.OutputChannel): Promise<void> {
  const { info, doc } = getProjectDocument(document.uri.toString(), document.getText());
  output.clear();
  output.appendLine(`=== ${document.uri.fsPath} ===`);
  output.appendLine(describeProject(info).join('\n'));
  output.appendLine('--- 原始结构 ---');
  const tree: string[] = [];
  printTree(doc.root, 0, tree);
  output.appendLine(tree.join('\n'));
  output.show(true);
}

export async function openProjectFiles(document: vscode.TextDocument): Promise<void> {
  const { info } = getProjectDocument(document.uri.toString(), document.getText());
  if (!info.sourceFiles.length) {
    vscode.window.showInformationMessage('该工程文件未声明源程序文件');
    return;
  }
  const base = vscode.Uri.file(document.uri.fsPath.replace(/[\\/][^\\/]+$/, ''));
  const picked = await vscode.window.showQuickPick(
    info.sourceFiles.map((f) => ({
      label: f,
      uri: vscode.Uri.joinPath(base, ...f.replace(/\\\\/g, '\\').split(/[\\/]/).filter(Boolean)),
    })),
    { placeHolder: '选择要打开的源程序文件' },
  );
  if (picked) {
    await vscode.window.showTextDocument(picked.uri);
  }
}
