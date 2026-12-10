/**
 * 扩展更新检查：联网读取仓库里的 release/latest.json，
 * 有新版本就提醒。首次启动会询问是否启用，之后每天后台检查一次，
 * 也可随时用命令手动检查。
 */

import * as os from 'os';
import * as path from 'path';
import * as vscode from 'vscode';
import {
  UpdateInfo,
  UPDATE_MANIFEST_URL,
  isNewerVersion,
  parseUpdateInfo,
} from '../semantics/update';
import { fetchBytes, fetchText, resolveProxy } from '../semantics/proxy';

const DAY_MS = 24 * 60 * 60 * 1000;
const KEY_PROMPTED = 'wsv.update.prompted';
const KEY_LAST_CHECK = 'wsv.update.lastCheck';
const KEY_IGNORED = 'wsv.update.ignored';

/** 代理来源：VS Code 的 http.proxy 设置，其次环境变量 */
function currentProxy(): string | undefined {
  const setting = vscode.workspace.getConfiguration('http').get<string>('proxy');
  return resolveProxy({ setting, env: process.env });
}

export class UpdateChecker {
  private timer: NodeJS.Timeout | undefined;

  constructor(
    private readonly context: vscode.ExtensionContext,
    private readonly output: vscode.OutputChannel,
  ) {}

  dispose(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
  }

  async start(): Promise<void> {
    await this.ensurePreference();
    if (!this.enabled()) {
      this.output.appendLine('更新检查：未启用');
      return;
    }
    this.timer = setInterval(() => {
      void this.check(false);
    }, DAY_MS);
    const last = this.context.globalState.get<number>(KEY_LAST_CHECK, 0);
    if (Date.now() - last > DAY_MS) {
      void this.check(false);
    }
  }

  /** 首次启动询问是否开启自动更新 */
  private async ensurePreference(): Promise<void> {
    if (this.context.globalState.get<boolean>(KEY_PROMPTED, false)) {
      return;
    }
    const pick = await vscode.window.showInformationMessage(
      '是否启用「火山 WSV」自动更新检查？每天联网检查一次仓库里的最新版本，有新版本时提醒你。',
      '启用',
      '暂不',
    );
    if (!pick) {
      return;
    }
    await vscode.workspace
      .getConfiguration('wsv')
      .update('update.enable', pick === '启用', vscode.ConfigurationTarget.Global);
    await this.context.globalState.update(KEY_PROMPTED, true);
  }

  private enabled(): boolean {
    return vscode.workspace.getConfiguration('wsv').get<boolean>('update.enable', true);
  }

  private currentVersion(): string {
    return this.context.extension?.packageJSON?.version ?? '0.0.0';
  }

  /** 检查更新；manual 为 true 时即使结果相同也给出反馈 */
  async check(manual: boolean): Promise<void> {
    if (!this.enabled() && !manual) {
      return;
    }
    let info: UpdateInfo | undefined;
    try {
      info = parseUpdateInfo(await fetchText(UPDATE_MANIFEST_URL, currentProxy()));
    } catch (err) {
      this.output.appendLine('更新检查失败: ' + String(err));
      if (manual) {
        vscode.window.showWarningMessage('更新检查失败，请检查网络连接');
      }
      return;
    }
    await this.context.globalState.update(KEY_LAST_CHECK, Date.now());
    if (!info) {
      this.output.appendLine('更新检查：版本清单格式异常');
      if (manual) {
        vscode.window.showWarningMessage('更新检查失败：版本清单格式异常');
      }
      return;
    }
    const current = this.currentVersion();
    if (!isNewerVersion(info.version, current)) {
      this.output.appendLine(`更新检查：已是最新版本 ${current}`);
      if (manual) {
        vscode.window.showInformationMessage(`已是最新版本（${current}）`);
      }
      return;
    }
    const ignored = this.context.globalState.get<string>(KEY_IGNORED, '');
    if (ignored === info.version && !manual) {
      return;
    }
    this.output.appendLine(`发现新版本 ${info.version}（当前 ${current}）`);
    const pick = await vscode.window.showInformationMessage(
      `火山 WSV 有新版本 ${info.version}（当前 ${current}）`,
      '立即更新',
      '查看更新日志',
      '稍后',
    );
    if (pick === '立即更新') {
      await this.install(info);
    } else if (pick === '查看更新日志') {
      this.showChangelog(info);
    } else if (pick === '稍后') {
      await this.context.globalState.update(KEY_IGNORED, info.version);
    }
  }

  /** 下载新版 vsix 并调用编辑器自身的命令行安装 */
  private async install(info: UpdateInfo): Promise<void> {
    if (!info.downloadUrl) {
      vscode.window.showWarningMessage('版本清单里没有下载地址');
      return;
    }
    const target = path.join(os.tmpdir(), `volcano-wsv-${info.version}.vsix`);
    try {
      await vscode.window.withProgress(
        { location: vscode.ProgressLocation.Notification, title: `正在下载 ${info.version}…` },
        async () => {
          const data = await fetchBytes(info.downloadUrl as string, currentProxy(), 60000);
          require('fs').writeFileSync(target, data);
        },
      );
    } catch (err) {
      this.output.appendLine('下载新版本失败: ' + String(err));
      vscode.window.showErrorMessage('下载新版本失败: ' + String(err));
      return;
    }
    const { spawn } = require('child_process');
    const exec = process.env.VSCODE_EXEC_PATH;
    const candidates = exec ? [exec, 'cursor', 'code'] : ['cursor', 'code'];
    let installed = false;
    for (const cmd of candidates) {
      const ok = await new Promise<boolean>((resolve) => {
        const child = spawn(cmd, ['--install-extension', target, '--force'], { stdio: 'ignore' });
        child.on('error', () => resolve(false));
        child.on('exit', (code: number | null) => resolve(code === 0));
      });
      if (ok) {
        installed = true;
        break;
      }
    }
    if (!installed) {
      vscode.window.showErrorMessage('自动安装失败，请手动安装：' + target);
      return;
    }
    const pick = await vscode.window.showInformationMessage(
      `已安装 ${info.version}，重新加载窗口后生效`,
      '重新加载',
    );
    if (pick === '重新加载') {
      await vscode.commands.executeCommand('workbench.action.reloadWindow');
    }
  }

  /** 用 webview 展示更新日志 */
  private showChangelog(info: UpdateInfo): void {
    const panel = vscode.window.createWebviewPanel(
      'wsv.updateLog',
      `火山 WSV ${info.version} 更新日志`,
      vscode.ViewColumn.One,
      { enableScripts: false },
    );
    panel.webview.html = `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="UTF-8" />
<style>
  body { font-family: var(--vscode-font-family); color: var(--vscode-foreground); padding: 16px 20px; line-height: 1.7; }
  h1 { font-size: 1.2em; }
  pre { white-space: pre-wrap; font-family: var(--vscode-editor-font-family); }
  .meta { color: var(--vscode-descriptionForeground); }
</style></head>
<body>
  <h1>火山 WSV ${info.version}</h1>
  <div class="meta">发布日期: ${info.publishedAt ?? '未知'}</div>
  <pre>${info.changelog || '(无更新日志)'}</pre>
</body></html>`;
  }
}
