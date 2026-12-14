/**
 * 工作区级符号索引：支持跨文件的定义跳转与引用查找。
 *
 * 索引在后台增量建立，文件变化时局部更新。
 */

import * as vscode from 'vscode';
import { WsvItem } from '../parser/ast';
import { WsvIndex, WsvSymbol, buildIndex } from './index';
import { extractTypeInfo, typeIndex } from './types';
import { isBackupFile } from './index';

export interface WorkspaceSymbolHit {
  uri: vscode.Uri;
  symbol: WsvSymbol;
  index: WsvIndex;
}

interface FileEntry {
  uri: vscode.Uri;
  index: WsvIndex;
  /** 磁盘修改时间，用来发现外部编辑器（火山 IDE）改过的文件 */
  mtime: number;
}

const MAX_FILE_SIZE = 4 * 1024 * 1024;

export class WorkspaceIndex {
  private files = new Map<string, FileEntry>();
  private scanned = false;

  get size(): number {
    return this.files.size;
  }

  /** 后台扫描工作区中的 .wsv 文件 */
  async scan(force = false): Promise<void> {
    if (this.scanned && !force) {
      return;
    }
    this.scanned = true;
    const folders = vscode.workspace.workspaceFolders ?? [];
    if (!folders.length) {
      return;
    }
    const limit = vscode.workspace.getConfiguration('wsv').get<number>('crossFile.maxFiles', 2000);
    let files: vscode.Uri[] = [];
    try {
      files = await vscode.workspace.findFiles('**/*.wsv', '**/{node_modules,.git,out,dist}/**', limit);
    } catch {
      files = [];
    }
    for (const uri of files) {
      if (isBackupFile(uri.fsPath)) {
        continue; // 火山 IDE 的历史备份，不是源码
      }
      await this.indexFile(uri);
    }
  }

  async indexFile(uri: vscode.Uri, force = false): Promise<void> {
    const key = uri.toString();
    if (this.files.has(key) && !force) {
      return;
    }
    try {
      const stat = await vscode.workspace.fs.stat(uri);
      if (stat.size > MAX_FILE_SIZE) {
        return;
      }
      const bytes = await vscode.workspace.fs.readFile(uri);
      const text = Buffer.from(bytes).toString('utf8');
      const index = buildIndex(text);
      this.files.set(key, { uri, index, mtime: stat.mtime });
      this.feedTypeIndex(index, uri.fsPath);
    } catch {
      // 忽略无法读取的文件
    }
  }

  /** 重新读取磁盘上被外部修改过的文件（源程序多在火山 IDE 里改） */
  async refreshChanged(): Promise<void> {
    for (const entry of [...this.files.values()]) {
      // 打开着的文件以编辑器内容为准，由文档变更事件更新
      if (vscode.workspace.textDocuments.some((d) => d.uri.toString() === entry.uri.toString())) {
        continue;
      }
      try {
        const stat = await vscode.workspace.fs.stat(entry.uri);
        if (stat.mtime === entry.mtime) {
          continue;
        }
        const bytes = await vscode.workspace.fs.readFile(entry.uri);
        const text = Buffer.from(bytes).toString('utf8');
        const index = buildIndex(text);
        this.files.set(entry.uri.toString(), { uri: entry.uri, index, mtime: stat.mtime });
        this.feedTypeIndex(index, entry.uri.fsPath);
      } catch {
        // 文件可能已被删除
      }
    }
  }

  updateFile(uri: vscode.Uri, text: string): void {
    const index = buildIndex(text);
    // 编辑器里的内容和磁盘上的一致性未知，mtime 记 0，等文件关闭后再从磁盘校准
    this.files.set(uri.toString(), { uri, index, mtime: 0 });
    this.feedTypeIndex(index, uri.fsPath);
  }

  /** 将文件中的类与成员登记到全局类型索引 */
  private feedTypeIndex(index: WsvIndex, file: string): void {
    const { classes, members } = extractTypeInfo(index, file);
    for (const cls of classes) {
      typeIndex.addClass(cls);
    }
    for (const member of members) {
      typeIndex.addMember(member);
    }
  }

  removeFile(uri: vscode.Uri): void {
    this.files.delete(uri.toString());
    typeIndex.removeFile(uri.fsPath);
  }

  /** 工程中出现过的属性名 */
  listAttrNames(): string[] {
    const names = new Set<string>();
    for (const entry of this.files.values()) {
      const visit = (items: WsvItem[]): void => {
        for (const item of items) {
          for (const attr of item.attrs?.attributes ?? []) {
            names.add(attr.name);
          }
          visit(item.params);
          visit(item.children);
        }
      };
      visit(entry.index.program.items);
      if (entry.index.program.package) {
        visit([entry.index.program.package]);
      }
    }
    return [...names];
  }

  /** 工程中的类名 */
  listClassNames(): string[] {
    const names = new Set<string>();
    for (const entry of this.files.values()) {
      for (const sym of entry.index.fileSymbol.children) {
        if (sym.kind === 'class') {
          names.add(sym.name);
        }
      }
    }
    return [...names];
  }

  /** 按名称查找符号（优先当前文件之外的声明） */
  find(name: string, excludeUri?: string): WorkspaceSymbolHit | undefined {
    const skip = excludeUri ?? '';
    for (const entry of this.files.values()) {
      if (entry.uri.toString() === skip) {
        continue;
      }
      const hit = entry.index.allSymbols.find((s) => s.name === name);
      if (hit) {
        return { uri: entry.uri, symbol: hit, index: entry.index };
      }
    }
    return undefined;
  }

  /** 跨文件引用：同名标识符出现位置（排除当前文件） */
  findReferences(name: string, excludeUri: string): { uri: vscode.Uri; range: { start: { line: number; character: number }; end: { line: number; character: number } } }[] {
    const out: {
      uri: vscode.Uri;
      range: { start: { line: number; character: number }; end: { line: number; character: number } };
    }[] = [];
    for (const entry of this.files.values()) {
      if (entry.uri.toString() === excludeUri) {
        continue;
      }
      // 仅当该文件确实声明了同名成员时才认为其引用有意义
      const declared = entry.index.allSymbols.some((s) => s.name === name);
      if (!declared) {
        continue;
      }
      for (const occ of entry.index.occurrences) {
        if (occ.name === name) {
          out.push({ uri: entry.uri, range: occ.range });
        }
      }
    }
    return out;
  }
}

export const workspaceIndex = new WorkspaceIndex();
