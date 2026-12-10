/**
 * 火山表格行号 ↔ 源码行号 互转。
 *
 * 输入一个或多个行号（空格/逗号分隔），自动判断它是火山行号还是源码行号，
 * 逐个给出换算结果。不再让用户先选方向。
 */

import * as vscode from 'vscode';
import { getIndex } from '../parser/cache';
import { buildLineMapping, LineMapping } from '../semantics/volcanoRows';

export interface ConversionResult {
  input: number;
  inputKind: 'volcano' | 'source' | 'unknown';
  output?: number;
  text: string;
}

/** 单个行号的换算；mode 为空时自动判断 */
export function convert(mapping: LineMapping, value: number, mode?: 'volcano' | 'source'): ConversionResult {
  const asVolcano = mapping.volcanoToSource.get(value);
  const asSource = mapping.sourceToVolcano.get(value);

  if (mode === 'volcano') {
    return {
      input: value,
      inputKind: 'volcano',
      output: asVolcano,
      text: asVolcano
        ? `火山行 ${value} → 源码行 ${asVolcano}`
        : `火山行 ${value} 没有对应源码行（该文件共 ${mapping.rows.length} 行表格条目）`,
    };
  }
  if (mode === 'source') {
    return {
      input: value,
      inputKind: 'source',
      output: asSource,
      text: asSource
        ? `源码行 ${value} → 火山行 ${asSource}`
        : `源码行 ${value} 没有对应火山表格行（该行可能是空行或注释续行）`,
    };
  }
  if (asVolcano !== undefined) {
    return { input: value, inputKind: 'volcano', output: asVolcano, text: `火山行 ${value} → 源码行 ${asVolcano}` };
  }
  if (asSource !== undefined) {
    return { input: value, inputKind: 'source', output: asSource, text: `源码行 ${value} → 火山行 ${asSource}` };
  }
  return { input: value, inputKind: 'unknown', text: `行号 ${value} 既不是有效的火山表格行号，也不是带表格条目的源码行` };
}

/** 命令：交互式换算（一次可输入多个行号） */
export async function convertLineCommand(): Promise<void> {
  const editor = vscode.window.activeTextEditor;
  if (!editor || editor.document.languageId !== 'wsv') {
    void vscode.window.showInformationMessage('请先打开一个 .wsv 文件');
    return;
  }
  const doc = editor.document;
  const index = getIndex(doc.uri.toString(), doc.getText());
  const mapping = buildLineMapping(index);

  const input = await vscode.window.showInputBox({
    prompt: '输入行号（可多个，空格或逗号分隔）',
    placeHolder: '例如 12   或   12, 21, 30',
    validateInput: (v) => {
      const parts = v.trim().split(/[\s,，]+/).filter(Boolean);
      if (!parts.length) {
        return '请输入至少一个行号';
      }
      return parts.every((p) => /^\d+$/.test(p)) ? undefined : '只能输入数字行号';
    },
  });
  if (!input) {
    return;
  }

  const values = input
    .trim()
    .split(/[\s,，]+/)
    .filter(Boolean)
    .map(Number);
  const results = values.map((v) => convert(mapping, v));
  const text = results.map((r) => r.text).join('\n');

  const pick = await vscode.window.showInformationMessage(
    text,
    '复制',
    '打开对照表',
  );
  if (pick === '复制') {
    await vscode.env.clipboard.writeText(text);
  } else if (pick === '打开对照表') {
    void vscode.commands.executeCommand('wsv.showLineMap');
  }
}

/** 命令：把完整行号对照表复制到剪贴板（供 AI / 外部工具使用） */
export function copyLineMapCommand(): void {
  const editor = vscode.window.activeTextEditor;
  if (!editor || editor.document.languageId !== 'wsv') {
    void vscode.window.showInformationMessage('请先打开一个 .wsv 文件');
    return;
  }
  const doc = editor.document;
  const index = getIndex(doc.uri.toString(), doc.getText());
  const mapping = buildLineMapping(index);
  const text = mapping.rows
    .map((r) => `${r.no}\t${r.line + 1}\t${r.kind}\t${r.name}`)
    .join('\n');
  void vscode.env.clipboard.writeText(`火山行号\t源码行号\t类别\t名称\n${text}`);
  void vscode.window.showInformationMessage(`已复制 ${mapping.rows.length} 条行号对照`);
}