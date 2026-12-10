/**
 * 新建 WSV 文件：按火山文本格式生成带文档头与包声明的模板。
 */

import * as vscode from 'vscode';
import { classNameFromFile, newFileTemplate } from '../semantics/template';

export { classNameFromFile, newFileTemplate };

export async function createWsvFile(): Promise<vscode.Uri | undefined> {
  const name = await vscode.window.showInputBox({
    title: '新建 WSV 文件',
    prompt: '输入文件名（不含扩展名）',
    value: '新建文件',
    validateInput: (value) => (value.trim() ? undefined : '文件名不能为空'),
  });
  if (!name) {
    return undefined;
  }

  const folder = await pickTargetFolder();
  if (!folder) {
    return undefined;
  }

  const fileName = name.trim().toLowerCase().endsWith('.wsv') ? name.trim() : `${name.trim()}.wsv`;
  const uri = vscode.Uri.joinPath(folder, fileName);
  if (await exists(uri)) {
    vscode.window.showErrorMessage(`文件已存在: ${fileName}`);
    return undefined;
  }

  await vscode.workspace.fs.writeFile(uri, Buffer.from(newFileTemplate(classNameFromFile(fileName)), 'utf8'));
  await vscode.window.showTextDocument(uri);
  return uri;
}

async function exists(uri: vscode.Uri): Promise<boolean> {
  try {
    await vscode.workspace.fs.stat(uri);
    return true;
  } catch {
    return false;
  }
}

async function pickTargetFolder(): Promise<vscode.Uri | undefined> {
  const picked = await vscode.window.showOpenDialog({
    title: '选择新建位置',
    canSelectFiles: false,
    canSelectFolders: true,
    canSelectMany: false,
    defaultUri: vscode.window.activeTextEditor?.document.uri,
  });
  return picked?.[0];
}
