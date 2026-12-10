/**
 * 火山 WSV 语言支持 —— 扩展入口。
 */

import * as vscode from 'vscode';
import { getIndex, dropIndex } from './parser/cache';
import { programToJson } from './parser/serialize';
import { WsvCompletionItemProvider } from './providers/completion';
import { computeDiagnostics } from './providers/diagnostics';
import { WsvFormattingProvider } from './providers/format';
import { WsvFoldingRangeProvider } from './providers/folding';
import {
  WsvDefinitionProvider,
  WsvHoverProvider,
  WsvReferenceProvider,
  WsvRenameProvider,
} from './providers/navigation';
import { WsvDocumentSymbolProvider } from './providers/symbols';
import { WsvInlayHintProvider } from './providers/inlayHints';
import { WsvSignatureHelpProvider } from './providers/signatureHelp';
import { WsvOnTypeFormattingProvider } from './providers/onTypeIndent';
import { WsvCodeActionProvider } from './providers/codeActions';
import { WsvLineMapPanel } from './providers/lineMapPanel';
import { WsvLineStatus } from './providers/lineStatus';
import { WsvCompactAttributes } from './providers/compactAttributes';
import { WsvMathOperators } from './providers/mathOperators';
import { WsvSettingsPanel } from './providers/settingsPage';
import { WsvStructurePanel } from './providers/structurePanel';
import { WsvVolcanoTable } from './providers/volcanoTable';
import { convertLineCommand, copyLineMapCommand } from './providers/lineMap';
import { applyAgentsGuide } from './providers/agentsGuide';
import { UpdateChecker } from './providers/updateChecker';
import { workspaceIndex } from './semantics/workspace';
import { volcanoLibrary } from './semantics/library';
import { createWsvFile } from './providers/newFile';
import { createVolcanoProject } from './providers/newProject';
import {
  PROJECT_SELECTOR,
  ProjectDefinitionProvider,
  ProjectSymbolProvider,
  openProjectFiles,
  showProjectStructure,
} from './providers/project';

const WSV_SELECTOR: vscode.DocumentSelector = { language: 'wsv', scheme: '*' };

let diagnosticCollection: vscode.DiagnosticCollection;
let output: vscode.OutputChannel;

export function activate(context: vscode.ExtensionContext): void {
  output = vscode.window.createOutputChannel('火山 WSV');
  context.subscriptions.push(output);

  // 兼容处理：早期版本曾提供内置图标主题，若用户仍指向它则恢复默认主题
  const iconTheme = vscode.workspace.getConfiguration('workbench').get<string>('iconTheme');
  if (iconTheme === 'volcano-icons') {
    void vscode.workspace
      .getConfiguration('workbench')
      .update('iconTheme', undefined, vscode.ConfigurationTarget.Global);
  }

  diagnosticCollection = vscode.languages.createDiagnosticCollection('wsv');
  context.subscriptions.push(diagnosticCollection);

  const config = () => vscode.workspace.getConfiguration('wsv');

  context.subscriptions.push(
    vscode.languages.registerDocumentSymbolProvider(WSV_SELECTOR, new WsvDocumentSymbolProvider()),
    vscode.languages.registerFoldingRangeProvider(WSV_SELECTOR, new WsvFoldingRangeProvider()),
    vscode.languages.registerDefinitionProvider(WSV_SELECTOR, new WsvDefinitionProvider()),
    vscode.languages.registerReferenceProvider(WSV_SELECTOR, new WsvReferenceProvider()),
    vscode.languages.registerRenameProvider(WSV_SELECTOR, new WsvRenameProvider()),
    vscode.languages.registerDocumentFormattingEditProvider(WSV_SELECTOR, new WsvFormattingProvider()),
    vscode.languages.registerInlayHintsProvider(WSV_SELECTOR, new WsvInlayHintProvider()),
    vscode.languages.registerSignatureHelpProvider(WSV_SELECTOR, new WsvSignatureHelpProvider()),
    vscode.languages.registerOnTypeFormattingEditProvider(WSV_SELECTOR, new WsvOnTypeFormattingProvider(), '\n'),
    vscode.languages.registerCodeActionsProvider(WSV_SELECTOR, new WsvCodeActionProvider(), {
      providedCodeActionKinds: [vscode.CodeActionKind.QuickFix, vscode.CodeActionKind.Refactor],
    }),
  );

  if (config().get<boolean>('hover.enable', true)) {
    context.subscriptions.push(vscode.languages.registerHoverProvider(WSV_SELECTOR, new WsvHoverProvider()));
  }
  if (config().get<boolean>('completion.enable', true)) {
    context.subscriptions.push(
      vscode.languages.registerCompletionItemProvider(WSV_SELECTOR, new WsvCompletionItemProvider(), 'w', '.', ':'),
    );
  }

  const refresh = (document: vscode.TextDocument): void => {
    if (document.languageId !== 'wsv') {
      return;
    }
    dropIndex(document.uri.toString());
    if (config().get<boolean>('crossFile.enable', true)) {
      workspaceIndex.updateFile(document.uri, document.getText());
    }
    if (config().get<boolean>('diagnostics.enable', true)) {
      diagnosticCollection.set(document.uri, computeDiagnostics(document));
    } else {
      diagnosticCollection.delete(document.uri);
    }
    compact.refresh(document);
    mathOps.refresh(document);
    if (config().get<string>('trace.parsing', 'off') === 'messages') {
      const index = getIndex(document.uri.toString(), document.getText());
      const errors = index.program.diagnostics.filter((d) => d.severity === 'error').length;
      output.appendLine(
        `[wsv] ${document.uri.fsPath} — 成员 ${index.allSymbols.length}，标识符 ${index.occurrences.length}，错误 ${errors}`,
      );
    }
  };

  /** 重新计算所有已打开的 wsv 文件的诊断 */
  const refreshDiagnostics = (): void => {
    if (!config().get<boolean>('diagnostics.enable', true)) {
      return;
    }
    for (const doc of vscode.workspace.textDocuments) {
      if (doc.languageId === 'wsv') {
        diagnosticCollection.set(doc.uri, computeDiagnostics(doc));
      }
    }
  };

  const lineStatus = new WsvLineStatus();
  context.subscriptions.push(lineStatus);
  const compact = new WsvCompactAttributes();
  context.subscriptions.push(compact);
  const mathOps = new WsvMathOperators();
  context.subscriptions.push(mathOps);
  const updateLineStatus = (): void => {
    const editor = vscode.window.activeTextEditor;
    if (editor) {
      lineStatus.update(editor.document, editor.selection.active);
    }
  };

  context.subscriptions.push(
    vscode.window.onDidChangeTextEditorSelection(updateLineStatus),
    vscode.window.onDidChangeActiveTextEditor(updateLineStatus),
    vscode.workspace.onDidOpenTextDocument(refresh),
    vscode.workspace.onDidChangeTextDocument((e) => {
      refresh(e.document);
      updateLineStatus();
    }),
    vscode.workspace.onDidCloseTextDocument((doc) => {
      diagnosticCollection.delete(doc.uri);
      dropIndex(doc.uri.toString());
    }),
    vscode.workspace.onDidDeleteFiles((event) => {
      for (const uri of event.files) {
        workspaceIndex.removeFile(uri);
      }
    }),
    vscode.workspace.onDidCreateFiles((event) => {
      for (const uri of event.files) {
        if (uri.fsPath.toLowerCase().endsWith('.wsv')) {
          void workspaceIndex.indexFile(uri);
        }
      }
    }),
    vscode.workspace.onDidSaveTextDocument(refresh),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration('wsv')) {
        vscode.workspace.textDocuments.filter((d) => d.languageId === 'wsv').forEach(refresh);
        compact.refreshAll();
        mathOps.refreshAll();
      }
      if (e.affectsConfiguration('wsv.library')) {
        scanLibrary();
      }
    }),
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('wsv.exportAst', async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor || editor.document.languageId !== 'wsv') {
        vscode.window.showWarningMessage('请在 .wsv 文件中执行该命令');
        return;
      }
      const index = getIndex(editor.document.uri.toString(), editor.document.getText());
      const json = JSON.stringify(programToJson(index.program), null, 2);
      const target = editor.document.uri.with({ path: editor.document.uri.path.replace(/\.wsv$/i, '.ast.json') });
      await vscode.workspace.fs.writeFile(target, Buffer.from(json, 'utf8'));
      output.appendLine(`AST 已导出: ${target.fsPath}`);
      vscode.window.showInformationMessage(`AST 已导出: ${target.fsPath}`);
    }),
    vscode.commands.registerCommand('wsv.copyAst', async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor || editor.document.languageId !== 'wsv') {
        vscode.window.showWarningMessage('请在 .wsv 文件中执行该命令');
        return;
      }
      const index = getIndex(editor.document.uri.toString(), editor.document.getText());
      const json = JSON.stringify(programToJson(index.program), null, 2);
      await vscode.env.clipboard.writeText(json);
      vscode.window.showInformationMessage('AST JSON 已复制到剪贴板');
    }),
    vscode.commands.registerCommand('wsv.showOutline', async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor || editor.document.languageId !== 'wsv') {
        return;
      }
      const index = getIndex(editor.document.uri.toString(), editor.document.getText());
      const lines: string[] = [];
      const walk = (symbols: typeof index.fileSymbol.children, depth: number): void => {
        for (const sym of symbols) {
          lines.push(`${'  '.repeat(depth)}${sym.name}  (${sym.kind}${sym.detail ? `: ${sym.detail}` : ''})`);
          walk(sym.children, depth + 1);
        }
      };
      walk(index.fileSymbol.children, 0);
      const text = lines.join('\n') || '(空文件)';
      output.clear();
      output.appendLine(text);
      output.show(true);
    }),
    vscode.commands.registerCommand('wsv.revealPackage', async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor || editor.document.languageId !== 'wsv') {
        return;
      }
      const index = getIndex(editor.document.uri.toString(), editor.document.getText());
      const pkg = index.program.package;
      if (!pkg) {
        vscode.window.showInformationMessage('当前文件未包含包定义');
        return;
      }
      const attrs = (pkg.attrs?.attributes ?? []).map((a) => `${a.name} = ${a.value?.text ?? '真'}`);
      vscode.window.showInformationMessage(`包 ${pkg.name}${attrs.length ? ` — ${attrs.join('; ')}` : ''}`);
    }),
  );

  vscode.workspace.textDocuments.filter((d) => d.languageId === 'wsv').forEach(refresh);
  updateLineStatus();
  compact.refreshAll();
  mathOps.refreshAll();

  // 后台建立工作区符号索引
  if (config().get<boolean>('crossFile.enable', true)) {
    void workspaceIndex.scan().then(
      () => output.appendLine(`工作区符号索引完成: ${workspaceIndex.size} 个 .wsv 文件`),
      () => undefined,
    );
  }

  // 源程序通常在火山 IDE 里改，磁盘上的变化要重新索引，
  // 否则跨文件类型定义停在旧快照上，会误报「未找到成员」
  const wsvWatcher = vscode.workspace.createFileSystemWatcher('**/*.wsv');
  context.subscriptions.push(wsvWatcher);
  const reindex = (uri: vscode.Uri): void => {
    void workspaceIndex.indexFile(uri, true).then(() => refreshDiagnostics());
  };
  wsvWatcher.onDidChange(reindex);
  wsvWatcher.onDidCreate(reindex);
  wsvWatcher.onDidDelete((uri) => {
    workspaceIndex.removeFile(uri);
    refreshDiagnostics();
  });

  // 回到窗口时补一次磁盘检查，覆盖监视器没捕捉到的改动
  context.subscriptions.push(
    vscode.window.onDidChangeWindowState((e) => {
      if (!e.focused) {
        return;
      }
      void workspaceIndex.refreshChanged().then(() => refreshDiagnostics());
    }),
  );

  // 扫描火山系统类库
  const scanLibrary = (): void => {
    if (!config().get<boolean>('library.enable', true)) {
      return;
    }
    const root = config().get<string>('library.rootPath', '');
    if (!root) {
      return;
    }
    output.appendLine(`正在扫描火山类库: ${root}`);
    void volcanoLibrary.scan(root, (msg) => output.appendLine(`  ${msg}`)).then(() => {
      output.appendLine(`火山类库索引完成: ${volcanoLibrary.size} 个类 / ${volcanoLibrary.modules.length} 个模块`);
    });
  };
  scanLibrary();

  // 检测项目 AGENTS.md 是否缺少火山语法提示
  if (config().get<boolean>('agentsGuide.enable', true)) {
    setTimeout(() => {
      void applyAgentsGuide(context);
    }, 1500);
  }

  context.subscriptions.push(
    vscode.languages.registerDocumentSymbolProvider(PROJECT_SELECTOR, new ProjectSymbolProvider()),
    vscode.languages.registerDefinitionProvider(PROJECT_SELECTOR, new ProjectDefinitionProvider()),
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('wsv.showProjectStructure', () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) {
        return;
      }
      void showProjectStructure(editor.document, output);
    }),
    vscode.commands.registerCommand('wsv.openProjectFiles', () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) {
        return;
      }
      void openProjectFiles(editor.document);
    }),
  );

  // 状态栏：显示版本号，点击打开设置页
  const version = context.extension?.packageJSON?.version ?? '0.0.0';
  const status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  status.text = `$(file-code) WSV v${version}`;
  status.tooltip = '火山 WSV 语言支持 — 点击打开设置';
  status.command = 'wsv.openSettings';
  status.show();
  context.subscriptions.push(status);

  const updateChecker = new UpdateChecker(context, output);
  context.subscriptions.push(updateChecker);
  void updateChecker.start();

  context.subscriptions.push(
    vscode.commands.registerCommand('wsv.checkUpdate', async () => {
      await updateChecker.check(true);
    }),
    vscode.commands.registerCommand('wsv.openSettings', () => WsvSettingsPanel.show(context)),
    vscode.commands.registerCommand('wsv.newFile', () => createWsvFile()),
    vscode.commands.registerCommand('wsv.newProject', () => createVolcanoProject()),
    vscode.commands.registerCommand('wsv.showVolcanoTable', () => {
      const editor = vscode.window.activeTextEditor;
      if (editor) {
        WsvVolcanoTable.show(editor.document);
      }
    }),
    vscode.commands.registerCommand('wsv.convertLine', () => convertLineCommand()),
    vscode.commands.registerCommand('wsv.copyLineMap', () => copyLineMapCommand()),
    vscode.commands.registerCommand('wsv.showLineMap', () => {
      const editor = vscode.window.activeTextEditor;
      if (editor) {
        WsvLineMapPanel.show(editor.document);
      }
    }),
    vscode.commands.registerCommand('wsv.setupAgentsGuide', async () => {
      await applyAgentsGuide(context);
    }),
    vscode.commands.registerCommand('wsv.setVolcanoRoot', async () => {
      const picked = await vscode.window.showOpenDialog({
        title: '选择火山软件开发平台安装目录',
        canSelectFiles: false,
        canSelectFolders: true,
        canSelectMany: false,
      });
      if (!picked?.[0]) {
        return;
      }
      await vscode.workspace
        .getConfiguration('wsv')
        .update('library.rootPath', picked[0].fsPath, vscode.ConfigurationTarget.Global);
      vscode.window.showInformationMessage(`已设置火山安装目录: ${picked[0].fsPath}`);
    }),
    vscode.commands.registerCommand('wsv.rescanLibrary', async () => {
      const root = config().get<string>('library.rootPath', '');
      if (!root) {
        vscode.window.showWarningMessage('请先通过「火山: 设置火山安装目录」配置目录');
        return;
      }
      await vscode.window.withProgress(
        { location: vscode.ProgressLocation.Notification, title: '正在扫描火山类库…' },
        async () => {
          await volcanoLibrary.scan(root, (msg) => output.appendLine(`  ${msg}`));
        },
      );
      vscode.window.showInformationMessage(
        `火山类库索引完成: ${volcanoLibrary.size} 个类 / ${volcanoLibrary.modules.length} 个模块`,
      );
    }),
    vscode.commands.registerCommand('wsv.showStructure', () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor || editor.document.languageId !== 'wsv') {
        vscode.window.showWarningMessage('请在 .wsv 文件中执行该命令');
        return;
      }
      WsvStructurePanel.show(editor.document);
    }),
  );
}

export function deactivate(): void {
  diagnosticCollection?.clear();
}
