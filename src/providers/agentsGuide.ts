/**
 * AGENTS.md 引导：检查项目根目录的 AGENTS.md 是否已有火山语法提示与避坑说明，
 * 没有就询问用户是否补上（含插件 CLI 的调用方式，便于 AI 直接换算行号 / 查结构）。
 */

import * as vscode from 'vscode';
import { AGENTS_MARKER, buildAgentsGuide } from '../semantics/agentsTemplate';

const MARKER = AGENTS_MARKER;

export interface GuideCheck {
  folder: vscode.WorkspaceFolder;
  uri: vscode.Uri;
  existing: boolean;
  hasVolcanoSection: boolean;
}

export interface GuideResult {
  /** 已补充或已存在火山章节的目录 */
  done: string[];
  /** 没有工作区目录 */
  noWorkspace: boolean;
  /** 用户取消 */
  cancelled: boolean;
  message: string;
}

function readFile(uri: vscode.Uri): Thenable<string | undefined> {
  return vscode.workspace.fs.readFile(uri).then(
    (bytes) => Buffer.from(bytes).toString('utf8'),
    () => undefined,
  );
}

/** 生成 AGENTS.md 中的火山章节 */
export function buildGuide(cliPath: string): string {
  return buildAgentsGuide(cliPath);
}

/** 检查各工作区根目录的 AGENTS.md */
export async function checkAgentsGuides(): Promise<GuideCheck[]> {
  const folders = vscode.workspace.workspaceFolders ?? [];
  const out: GuideCheck[] = [];
  for (const folder of folders) {
    const uri = vscode.Uri.joinPath(folder.uri, 'AGENTS.md');
    const text = await readFile(uri);
    out.push({
      folder,
      uri,
      existing: text !== undefined,
      hasVolcanoSection: text !== undefined && (text.includes(MARKER) || text.includes('火山 .wsv 源码约定')),
    });
  }
  return out;
}

/** 把火山章节写入（已存在则替换该章节） */
export async function writeAgentsGuide(uri: vscode.Uri, cliPath: string): Promise<void> {
  const section = buildAgentsGuide(cliPath);
  const current = await readFile(uri);
  if (current === undefined) {
    await vscode.workspace.fs.writeFile(uri, Buffer.from(section, 'utf8'));
    return;
  }
  const start = current.indexOf(MARKER);
  if (start >= 0) {
    const next = current.indexOf(MARKER, start + MARKER.length);
    const end = next >= 0 ? next : current.length;
    const merged = current.slice(0, start) + section.trimEnd() + current.slice(end);
    await vscode.workspace.fs.writeFile(uri, Buffer.from(merged, 'utf8'));
    return;
  }
  const merged = current.replace(/\s*$/, '') + '\n\n' + section;
  await vscode.workspace.fs.writeFile(uri, Buffer.from(merged, 'utf8'));
}

/** 检测并补充，返回结果供界面反馈 */
export async function applyAgentsGuide(context: vscode.ExtensionContext): Promise<GuideResult> {
  const checks = await checkAgentsGuides();
  if (!checks.length) {
    return { done: [], noWorkspace: true, cancelled: false, message: '当前没有打开的工作区目录' };
  }
  const missing = checks.filter((c) => !c.hasVolcanoSection);
  if (!missing.length) {
    return { done: [], noWorkspace: false, cancelled: false, message: 'AGENTS.md 已包含火山语法提示，无需修改' };
  }
  const cliPath = vscode.Uri.joinPath(context.extensionUri, 'dist', 'wsv-cli.mjs').fsPath;
  const names = missing.map((c) => c.folder.name).join('、');
  const pick = await vscode.window.showInformationMessage(
    `检测到项目 ${names} 的 AGENTS.md 中没有火山 .wsv 语法提示与避坑说明，是否补上？`,
    '补上',
    '暂不',
  );
  if (pick !== '补上') {
    return { done: [], noWorkspace: false, cancelled: true, message: '已取消，未修改 AGENTS.md' };
  }
  for (const check of missing) {
    await writeAgentsGuide(check.uri, cliPath);
  }
  const message = `已更新 ${names} 的 AGENTS.md`;
  void vscode.window.showInformationMessage(message);
  return { done: missing.map((c) => c.folder.name), noWorkspace: false, cancelled: false, message };
}