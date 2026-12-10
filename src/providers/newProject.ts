/**
 * 新建火山工程骨架：生成 .vprj 与 src/main.wsv。
 */

import * as vscode from 'vscode';
import { projectFileTemplate } from '../semantics/projectTemplate';
import { newFileTemplate } from '../semantics/template';

export { projectFileTemplate };

export async function createVolcanoProject(): Promise<void> {
  const name = await vscode.window.showInputBox({
    title: '新建火山工程',
    prompt: '输入工程名称',
    value: '新建工程',
    validateInput: (v) => (v.trim() ? undefined : '工程名称不能为空'),
  });
  if (!name) {
    return;
  }
  const picked = await vscode.window.showOpenDialog({
    title: '选择工程创建位置',
    canSelectFiles: false,
    canSelectFolders: true,
    canSelectMany: false,
  });
  const folder = picked?.[0];
  if (!folder) {
    return;
  }

  const projectName = name.trim();
  const root = vscode.Uri.joinPath(folder, projectName);
  const src = vscode.Uri.joinPath(root, 'src');

  await vscode.workspace.fs.createDirectory(src);

  const vprj = vscode.Uri.joinPath(root, `${projectName}.vprj`);
  await vscode.workspace.fs.writeFile(vprj, Buffer.from(projectFileTemplate(projectName), 'utf8'));

  const main = vscode.Uri.joinPath(src, 'main.wsv');
  await vscode.workspace.fs.writeFile(main, Buffer.from(newFileTemplate('程序类'), 'utf8'));

  const document = await vscode.workspace.openTextDocument(main);
  await vscode.window.showTextDocument(document);
  vscode.window.showInformationMessage(`已创建火山工程: ${root.fsPath}`);
}
