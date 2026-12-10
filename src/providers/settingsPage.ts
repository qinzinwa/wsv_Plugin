/**
 * 插件设置页面（Webview）。
 *
 * 包含「关于」区块（名称 / 版本号 / 开发者 / 链接）与设置开关区块，
 * 开关直接绑定 wsv.* 工作区配置。
 */

import * as vscode from 'vscode';
import { applyAgentsGuide } from './agentsGuide';

export const SETTINGS_SECTIONS: {
  key: string;
  title: string;
  desc: string;
}[] = [
  { key: 'wsv.diagnostics.enable', title: '语法诊断', desc: '解析失败、属性表未闭合、重名成员等问题的实时提示' },
  { key: 'wsv.completion.enable', title: '代码补全', desc: '关键字、基本数据类型与当前作用域成员的补全' },
  { key: 'wsv.format.enable', title: '文档格式化', desc: '使用「格式化文档」按 4 空格规范化缩进' },
  { key: 'wsv.hover.enable', title: '悬停提示', desc: '鼠标悬停显示成员签名、类型与注释' },
  { key: 'wsv.inlayHints.enable', title: '内联类型提示', desc: '在成员名后直接显示类型、返回值类型与初始值' },
  { key: 'wsv.compactAttributes.enable', title: '紧凑显示', desc: '成员定义行上的属性表默认收起，光标停到那一行时自动展开' },
  { key: 'wsv.mathOperators.enable', title: '数学符号', desc: '运算符按数学写法显示：== 变 =、!= 与 <> 变 ≠、<= 变 ≤、>= 变 ≥' },
  { key: 'wsv.crossFile.enable', title: '跨文件符号索引', desc: '索引工作区里的其它 .wsv 文件，跳转定义与成员检查会跨文件生效' },
  { key: 'wsv.update.enable', title: '自动更新检查', desc: '每天联网读取仓库里的版本清单，发现新版本时提醒' },
];

const DEVELOPER = 'qinzinwa';
const COMPANY = '广州翊柯信息技术有限公司';
const REPO_URL = 'https://github.com/qinzinwa/wsv_Plugin';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderHtml(version: string): string {
  const toggles = SETTINGS_SECTIONS.map((s) => {
    const checked = vscode.workspace.getConfiguration().get<boolean>(s.key, true) ? 'checked' : '';
    return `
      <label class="row">
        <input type="checkbox" data-key="${escapeHtml(s.key)}" ${checked} />
        <span class="label">
          <span class="title">${escapeHtml(s.title)}</span>
          <span class="desc">${escapeHtml(s.desc)}</span>
          <code class="key">${escapeHtml(s.key)}</code>
        </span>
      </label>`;
  }).join('');

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline';" />
<title>火山 WSV 设置</title>
<style>
  body {
    font-family: var(--vscode-font-family);
    font-size: var(--vscode-font-size);
    color: var(--vscode-foreground);
    padding: 0 24px 32px;
    line-height: 1.6;
  }
  h1 { font-size: 1.4em; margin: 24px 0 4px; }
  h2 { font-size: 1.05em; margin: 28px 0 8px; border-bottom: 1px solid var(--vscode-panel-border); padding-bottom: 6px; }
  .meta { color: var(--vscode-descriptionForeground); font-size: 0.95em; }
  table { border-collapse: collapse; margin-top: 8px; }
  td { padding: 3px 12px 3px 0; vertical-align: top; }
  td.k { color: var(--vscode-descriptionForeground); white-space: nowrap; }
  .row { display: flex; gap: 10px; align-items: flex-start; margin: 10px 0; }
  .row input { margin-top: 4px; }
  .label { display: flex; flex-direction: column; }
  .title { font-weight: 600; }
  .desc { color: var(--vscode-descriptionForeground); font-size: .92em; }
  code.key { color: var(--vscode-descriptionForeground); font-size: .85em; }
  a { color: var(--vscode-textLink-foreground); }
  .version { font-family: var(--vscode-editor-font-family); }
  .action-row { display: flex; align-items: center; gap: 12px; margin-top: 10px; }
  button {
    font-family: var(--vscode-font-family);
    font-size: var(--vscode-font-size);
    color: var(--vscode-button-foreground);
    background: var(--vscode-button-background);
    border: 1px solid transparent;
    border-radius: 3px;
    padding: 5px 14px;
    cursor: pointer;
  }
  button:hover { background: var(--vscode-button-hoverBackground); }
  button:active { background: var(--vscode-button-activeBackground); }
  button:focus-visible { outline: 1px solid var(--vscode-focusBorder); outline-offset: 2px; }
  button[disabled] {
    color: var(--vscode-button-secondaryForeground, var(--vscode-disabledForeground));
    background: var(--vscode-button-secondaryBackground, var(--vscode-button-background));
    cursor: default;
  }
  .status { color: var(--vscode-descriptionForeground); font-size: .9em; }
  .status.ok { color: var(--vscode-charts-green, #4ec9b0); }
  .status.err { color: var(--vscode-charts-red, #f48771); }
</style>
</head>
<body>
  <h1>火山 WSV 语言支持</h1>
  <div class="meta">火山软件开发平台 <code>.wsv</code> 源码的语法高亮与语言服务</div>

  <h2>关于</h2>
  <table>
    <tr><td class="k">插件名称</td><td>火山 WSV 语言支持</td></tr>
    <tr><td class="k">版本号</td><td class="version">v${escapeHtml(version)}</td></tr>
    <tr><td class="k">开发者</td><td>${escapeHtml(DEVELOPER)}</td></tr>
    <tr><td class="k">公司</td><td>${escapeHtml(COMPANY)}</td></tr>
    <tr><td class="k">扩展标识</td><td class="version">qinzinwa.volcano-wsv</td></tr>
    <tr><td class="k">项目地址</td><td><a href="${REPO_URL}">${REPO_URL}</a></td></tr>
    <tr><td class="k">兼容环境</td><td>VS Code ${escapeHtml('^1.85.0')} 及以上 / Cursor</td></tr>
  </table>

  <h2>设置</h2>
  ${toggles}

  <h2>版本与更新</h2>
  <div class="action-row">
    <button id="check-update">检查更新</button>
    <span class="status" id="update-status"></span>
  </div>

  <h2>AGENTS.md 引导</h2>
  <div class="row">
    <span class="label">
      <span class="title">一键添加火山语法提示与避坑说明</span>
      <span class="desc">检查工作区根目录的 AGENTS.md，若缺少火山 .wsv 的语法约定与行号换算用法则补上，供 AI 协同时参考。</span>
    </span>
  </div>
  <div class="action-row">
    <button id="agents-guide">检测并添加</button>
    <span class="status" id="agents-status"></span>
  </div>

  <h2>语言服务</h2>
  <table>
    <tr><td class="k">语法高亮</td><td>TextMate 语法 <code class="version">source.wsv</code></td></tr>
    <tr><td class="k">结构解析</td><td>包 / 类 / 方法 / 参数 / 常量 / 变量，属性表与代码块完整还原</td></tr>
    <tr><td class="k">大纲视图</td><td>包 → 类 → 成员 → 参数</td></tr>
    <tr><td class="k">跳转 / 引用 / 重命名</td><td>按作用域解析标识符</td></tr>
    <tr><td class="k">结构表格</td><td>卡片式结构视图 + 火山类表视图（含火山行号 ↔ 源码行号）</td></tr>
    <tr><td class="k">内联提示</td><td>成员名后直接显示类型、返回值类型与初始值</td></tr>
    <tr><td class="k">行号换算</td><td>火山行号 ↔ 源码行号双向换算，并提供命令行工具供 AI 调用</td></tr>
    <tr><td class="k">AST 导出</td><td>导出 JSON，便于 AI 工具消费</td></tr>
  </table>

  <script>
    const vscode = acquireVsCodeApi();
    for (const box of document.querySelectorAll('input[data-key]')) {
      box.addEventListener('change', () => {
        vscode.postMessage({ type: 'toggle', key: box.dataset.key, value: box.checked });
      });
    }
    const btn = document.getElementById('agents-guide');
    const status = document.getElementById('agents-status');
    const updateBtn = document.getElementById('check-update');
    const updateStatus = document.getElementById('update-status');
    if (updateBtn) {
      updateBtn.addEventListener('click', () => {
        updateBtn.disabled = true;
        updateStatus.className = 'status';
        updateStatus.textContent = '正在检查…';
        vscode.postMessage({ type: 'check-update' });
      });
    }
    if (btn) {
      btn.addEventListener('click', () => {
        btn.disabled = true;
        status.className = 'status';
        status.textContent = '正在检测…';
        vscode.postMessage({ type: 'agents-guide' });
      });
    }
    window.addEventListener('message', (ev) => {
      const msg = ev.data;
      if (!msg) {
        return;
      }
      if (msg.type === 'update-checked') {
        if (updateBtn) updateBtn.disabled = false;
        updateStatus.className = 'status';
        updateStatus.textContent = msg.message;
        return;
      }
      if (msg.type !== 'agents-guide-result') {
        return;
      }
      if (btn) btn.disabled = false;
      status.className = 'status ' + (msg.ok ? 'ok' : 'err');
      status.textContent = msg.message;
    });
  </script>
</body>
</html>`;
}

export class WsvSettingsPanel {
  private static current: WsvSettingsPanel | undefined;

  private constructor(
    private readonly panel: vscode.WebviewPanel,
    private readonly extensionVersion: string,
    private readonly context: vscode.ExtensionContext,
  ) {}

  static show(context: vscode.ExtensionContext): void {
    const panel = vscode.window.createWebviewPanel(
      'wsv.settings',
      '火山 WSV 设置',
      vscode.ViewColumn.Active,
      { enableScripts: true, retainContextWhenHidden: true },
    );
    WsvSettingsPanel.current = new WsvSettingsPanel(panel, context.extension?.packageJSON?.version ?? '0.0.0', context);
    WsvSettingsPanel.current.render();
  }

  static revive(context: vscode.ExtensionContext, panel: vscode.WebviewPanel): void {
    WsvSettingsPanel.current = new WsvSettingsPanel(panel, context.extension?.packageJSON?.version ?? '0.0.0', context);
    WsvSettingsPanel.current.render();
  }

  private render(): void {
    this.panel.webview.html = renderHtml(this.extensionVersion);
    this.panel.webview.onDidReceiveMessage((msg: { type?: string; key?: string; value?: boolean }) => {
      if (msg?.type === 'toggle' && msg.key) {
        vscode.workspace
          .getConfiguration()
          .update(msg.key, !!msg.value, vscode.ConfigurationTarget.Workspace)
          .then(() => this.render(), () => undefined);
      }
      if (msg?.type === 'check-update') {
        void vscode.commands.executeCommand('wsv.checkUpdate');
        const status = this.panel.webview.postMessage({
          type: 'update-checked',
          message: '已发起检查，结果见通知。',
        });
        void status;
      }
      if (msg?.type === 'agents-guide') {
        void applyAgentsGuide(this.context).then((result) => {
          void this.panel.webview.postMessage({ type: 'agents-guide-result', message: result.message, ok: !result.cancelled && !result.noWorkspace });
        });
      }
    });
  }
}
