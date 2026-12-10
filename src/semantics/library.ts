/**
 * 火山系统类库索引。
 *
 * 火山安装目录结构：
 *   <安装目录>/plugins/<项目类型>/classlib/{sys,user}/<模块>/<模块>.vgrp
 *
 * .vgrp 中列出模块包含的 .wsv 源文件，解析后即可提供系统类 / 方法的
 * 补全、跳转定义与悬停说明。
 */

import * as vscode from 'vscode';
import { parseProject } from '../project/parser';
import { WsvIndex, WsvSymbol, buildIndex } from './index';
import { LibrarySymbol, extractLibrarySymbols } from './librarySymbols';
import { extractTypeInfo, typeIndex } from './types';

export { extractLibrarySymbols };
export type { LibrarySymbol };

export interface LibraryClass {
  name: string;
  uri: vscode.Uri;
  /** 所在模块名 */
  module: string;
  baseClass?: string;
  comment?: string;
  nameRange: { start: { line: number; character: number }; end: { line: number; character: number } };
}

export interface LibraryMember {
  name: string;
  className: string;
  uri: vscode.Uri;
  kind: string;
  detail?: string;
  comment?: string;
  nameRange: { start: { line: number; character: number }; end: { line: number; character: number } };
}

export interface LibraryModule {
  name: string;
  vgrp: vscode.Uri;
  fileCount: number;
}

/** 纯数据：从解析结果中提取类与成员符号（便于单测） */
export class VolcanoLibrary {
  readonly classes = new Map<string, LibraryClass>();
  readonly members = new Map<string, LibraryMember[]>();
  readonly modules: LibraryModule[] = [];
  scannedRoot = '';
  scanned = false;

  async scan(rootPath: string, log?: (msg: string) => void): Promise<void> {
    this.classes.clear();
    this.members.clear();
    this.modules.length = 0;
    this.scannedRoot = rootPath;
    this.scanned = true;
    if (!rootPath) {
      return;
    }

    const vgrps = await this.findVgrpFiles(rootPath);
    log?.(`发现 ${vgrps.length} 个模块定义文件`);

    for (const vgrp of vgrps) {
      try {
        const bytes = await vscode.workspace.fs.readFile(vgrp);
        const text = Buffer.from(bytes).toString('utf8');
        const doc = parseProject(text);
        const moduleName =
          doc.root.children.find((c) => !c.isBlock && c.key === 'name')?.value ?? vgrp.fsPath.split(/[\\/]/).pop() ?? '';
        const fileNodes = doc.root.children.filter((c) => c.isBlock && c.key === 'file');
        const dir = vscode.Uri.file(vgrp.fsPath.replace(/[\\/][^\\/]+$/, ''));

        let indexed = 0;
        for (const fileNode of fileNodes) {
          const fileName = fileNode.children.find((c) => !c.isBlock && c.key === 'name')?.value;
          if (!fileName) {
            continue;
          }
          const uri = vscode.Uri.joinPath(dir, ...fileName.replace(/\\\\/g, '\\').split(/[\\/]/).filter(Boolean));
          try {
            const srcBytes = await vscode.workspace.fs.readFile(uri);
            const srcText = Buffer.from(srcBytes).toString('utf8');
            const index = buildIndex(srcText);
            indexed += this.collect(index, uri, moduleName);
            const { classes, members } = extractTypeInfo(index, uri.fsPath);
            for (const cls of classes) {
              typeIndex.addClass(cls);
            }
            for (const member of members) {
              typeIndex.addMember(member);
            }
          } catch {
            // 源文件缺失时跳过
          }
        }
        this.modules.push({ name: moduleName, vgrp, fileCount: fileNodes.length });
        log?.(`模块「${moduleName}」: ${fileNodes.length} 个文件，索引 ${indexed} 个符号`);
      } catch {
        // 忽略无法解析的模块
      }
    }
  }

  private async findVgrpFiles(rootPath: string): Promise<vscode.Uri[]> {
    const pattern = new vscode.RelativePattern(rootPath, 'plugins/*/classlib/**/*.vgrp');
    try {
      return await vscode.workspace.findFiles(pattern, '**/{node_modules,.git}/**', 5000);
    } catch {
      return [];
    }
  }

  private collect(index: WsvIndex, uri: vscode.Uri, moduleName: string): number {
    let count = 0;
    for (const sym of extractLibrarySymbols(index)) {
      if (sym.kind === 'class') {
        this.classes.set(sym.name, {
          name: sym.name,
          uri,
          module: moduleName,
          baseClass: sym.baseClass,
          comment: sym.comment,
          nameRange: sym.nameRange,
        });
        count++;
        continue;
      }
      const list = this.members.get(sym.name) ?? [];
      list.push({
        name: sym.name,
        className: sym.className ?? '',
        uri,
        kind: sym.kind,
        detail: sym.detail,
        comment: sym.comment,
        nameRange: sym.nameRange,
      });
      this.members.set(sym.name, list);
      count++;
    }
    return count;
  }

  findClass(name: string): LibraryClass | undefined {
    return this.classes.get(name);
  }

  findMembers(name: string): LibraryMember[] {
    return this.members.get(name) ?? [];
  }

  get size(): number {
    return this.classes.size;
  }
}

export const volcanoLibrary = new VolcanoLibrary();

/** 由库索引构造符号描述（用于悬停） */
export function describeLibraryClass(cls: LibraryClass): string {
  const lines = [`\`\`\`wsv`, `类 ${cls.name}${cls.baseClass ? ` : ${cls.baseClass}` : ''}`, '```'];
  if (cls.comment) {
    lines.push(cls.comment);
  }
  lines.push(`*来源：${cls.module}*`);
  return lines.join('\n');
}

export function describeLibraryMember(member: LibraryMember): string {
  const kindText: Record<string, string> = {
    method: '方法',
    var: '变量',
    const: '常量',
    class: '类',
  };
  const lines = [
    '```wsv',
    `${kindText[member.kind] ?? member.kind} ${member.className}.${member.name}${member.detail ? ` : ${member.detail}` : ''}`,
    '```',
  ];
  if (member.comment) {
    lines.push(member.comment);
  }
  lines.push(`*来源：${member.className}（${member.kind}）*`);
  return lines.join('\n');
}

export type { WsvSymbol };
