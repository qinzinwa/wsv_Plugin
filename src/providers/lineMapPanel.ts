/**
 * 一键对照面板：火山行号 ↔ 源码行号。
 *
 * 之前只能手输行号换算，还得先选方向，交互很别扭。
 * 这里做成一个可搜索的对照表：
 *  - 左列火山行号、右列源码行号，一眼对齐；
 *  - 输入关键字实时过滤；
 *  - 点任意一行即跳到源码位置；
 *  - 顶部有输入框，直接输入火山行号或源码行号都能定位。
 */

import * as vscode from 'vscode';
import { getIndex } from '../parser/cache';
import { buildLineMapping, VolcanoRow } from '../semantics/volcanoRows';

function esc(text: string): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const KIND_SHORT: Record<string, string> = {
  package: 'pkg',
  class: 'cls',
  var: 'var',
  const: 'cst',
  method: 'mth',
  param: 'par',
  statement: 'stm',
  comment: 'cmt',
};

export class WsvLineMapPanel {
  static show(document: vscode.TextDocument): void {
    const index = getIndex(document.uri.toString(), document.getText());
    const mapping = buildLineMapping(index);
    const file = document.uri.fsPath.split(/[\\/]/).pop() ?? '';

    const panel = vscode.window.createWebviewPanel(
      'wsv.lineMap',
      `行号对照: ${file}`,
      vscode.ViewColumn.Active,
      { enableScripts: true, retainContextWhenHidden: true },
    );

    const rows = mapping.rows;
    const body = rows.map((r) => renderRow(r)).join('');

    panel.webview.html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline';" />
<title>行号对照</title>
<style>
  :root {
    --bg: var(--vscode-editor-background);
    --fg: var(--vscode-foreground);
    --dim: var(--vscode-descriptionForeground);
    --line: var(--vscode-panel-border);
    --accent: var(--vscode-textLink-foreground);
    --code: var(--vscode-editor-font-family);
  }
  body {
    font-family: var(--vscode-font-family);
    font-size: var(--vscode-font-size);
    color: var(--fg);
    background: var(--bg);
    margin: 0;
    padding: 14px 16px 40px;
  }
  .head { display: flex; align-items: baseline; gap: 12px; margin-bottom: 10px; }
  .head h1 { font-size: 1.1em; margin: 0; font-weight: 600; }
  .head .meta { color: var(--dim); font-size: .9em; }
  input {
    width: 100%; box-sizing: border-box;
    padding: 6px 10px; margin-bottom: 10px;
    background: var(--vscode-input-background);
    color: var(--vscode-input-foreground);
    border: 1px solid var(--vscode-input-border, var(--line));
    border-radius: 4px;
    font-family: var(--code);
  }
  table { border-collapse: collapse; width: 100%; }
  th {
    text-align: left; font-size: .78em; color: var(--dim); font-weight: 600;
    border-bottom: 1px solid var(--line); padding: 4px 8px;
  }
  td { padding: 3px 8px; border-bottom: 1px solid color-mix(in srgb, var(--line) 40%, transparent); }
  td.v, td.s { width: 78px; font-variant-numeric: tabular-nums; color: var(--dim); }
  td.k { width: 46px; color: var(--dim); }
  td.n { font-family: var(--code); }
  tr:hover td { background: color-mix(in srgb, var(--accent) 8%, transparent); }
  tr { cursor: pointer; }
  .hit td { background: color-mix(in srgb, var(--accent) 16%, transparent); }
  .empty { color: var(--dim); padding: 8px; }
  .tip { color: var(--dim); font-size: .85em; margin-bottom: 10px; }
  .tip code { color: var(--fg); }
</style>
</head>
<body>
  <div class="head">
    <h1>行号对照</h1>
    <span class="meta">${esc(file)} · ${rows.length} 行</span>
  </div>
  <div class="tip">左列是火山 IDE 类表行号，右列是源码行号。点任意一行跳到源码；输入框可直接输入行号或关键字。</div>
  <input id="q" placeholder="输入行号或关键字过滤，例如 12 / 按钮" />
  <table>
    <thead><tr><th>火山行</th><th>源码行</th><th>类别</th><th>名称</th></tr></thead>
    <tbody id="rows">${body}</tbody>
  </table>
  <script>
    const vscode = acquireVsCodeApi();
    const q = document.getElementById('q');
    const tbody = document.getElementById('rows');
    const all = Array.from(tbody.querySelectorAll('tr'));
    q.addEventListener('input', () => {
      const v = q.value.trim();
      let visible = 0;
      for (const tr of all) {
        const vnum = Number(v);
        let ok;
        if (v !== '' && !Number.isNaN(vnum)) {
          ok = tr.dataset.v === v || tr.dataset.s === v;
        } else {
          ok = v === '' || tr.dataset.text.includes(v);
        }
        tr.style.display = ok ? '' : 'none';
        if (ok) visible++;
      }
      tbody.innerHTML = visible ? '' : '<tr><td class="empty" colspan="4">没有匹配的行</td></tr>';
      if (visible) {
        tbody.append(...all.filter(tr => tr.style.display !== 'none'));
      }
    });
    tbody.addEventListener('click', (e) => {
      const tr = e.target.closest('tr');
      if (!tr || !tr.dataset.line) return;
      vscode.postMessage({ type: 'reveal', line: Number(tr.dataset.line) });
    });
  </script>
</body>
</html>`;

    panel.webview.onDidReceiveMessage((msg: { type?: string; line?: number }) => {
      if (msg?.type === 'reveal' && typeof msg.line === 'number') {
        const pos = new vscode.Position(msg.line, 0);
        const editor = vscode.window.activeTextEditor;
        if (editor && editor.document.uri.toString() === document.uri.toString()) {
          editor.selection = new vscode.Selection(pos, pos);
          editor.revealRange(new vscode.Range(pos, pos), vscode.TextEditorRevealType.InCenter);
        }
      }
    });
  }
}

function renderRow(r: VolcanoRow): string {
  const name = r.name.replace(/\s+/g, ' ').trim();
  return `
    <tr data-v="${r.no}" data-s="${r.line + 1}" data-line="${r.line}" data-text="${esc(name)}">
      <td class="v">${r.no}</td>
      <td class="s">${r.line + 1}</td>
      <td class="k">${esc(KIND_SHORT[r.kind] ?? r.kind)}</td>
      <td class="n">${esc(name)}</td>
    </tr>`;
}