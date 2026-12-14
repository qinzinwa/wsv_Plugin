/**
 * 读取当前颜色主题里各 scope 的颜色，供类表视图使用。
 *
 * 主题文件在编辑器安装目录的 extensions 下，扩展清单里能拿到路径；
 * 读不到就退回默认配色，不影响功能。
 */

import * as vscode from 'vscode';
import { readFileSync, existsSync, readdirSync } from 'fs';
import { join, dirname, resolve as resolvePath } from 'path';
import { ThemeFile, resolveScopeColors, themeNameMatches } from '../semantics/themeColors';

/** 类表用到的 scope，与语法文件保持一致 */
export const CLASS_TABLE_SCOPES = [
  'keyword.control.wsv',
  'storage.type.wsv',
  'entity.name.function.wsv',
  'support.type.wsv',
  'variable.other.property.wsv',
  'string.quoted.double.wsv',
  'string.quoted.single.wsv',
  'constant.numeric.wsv',
  'constant.language.boolean.wsv',
  'keyword.comparison.wsv',
  'keyword.assignment.wsv',
  'comment.line.wsv',
];

function readThemeFile(path: string): ThemeFile | undefined {
  try {
    if (!existsSync(path)) {
      return undefined;
    }
    return JSON.parse(readFileSync(path, 'utf8')) as ThemeFile;
  } catch {
    return undefined;
  }
}

/** 把被 include 的基础主题合并进来（被包含的在前，自己的规则覆盖） */
function withIncludes(path: string, theme: ThemeFile, depth = 0): ThemeFile {
  if (!theme.include || depth > 4) {
    return theme;
  }
  const base = readThemeFile(resolvePath(dirname(path), theme.include));
  if (!base) {
    return theme;
  }
  const merged = withIncludes(resolvePath(dirname(path), theme.include), base, depth + 1);
  return {
    ...merged,
    ...theme,
    tokenColors: [...(merged.tokenColors ?? []), ...(theme.tokenColors ?? [])],
  };
}

function themeFiles(): string[] {
  const out: string[] = [];
  for (const ext of vscode.extensions.all) {
    const dir = join(ext.extensionPath, 'themes');
    let entries: string[] = [];
    try {
      entries = readdirSync(dir);
    } catch {
      continue;
    }
    for (const name of entries) {
      if (name.endsWith('.json')) {
        out.push(join(dir, name));
      }
    }
  }
  return out;
}

/** 当前主题里各 scope 的颜色；读不到返回空表 */
export function loadScopeColors(scopes: string[] = CLASS_TABLE_SCOPES): Record<string, string> {
  const wanted = vscode.workspace.getConfiguration('workbench').get<string>('colorTheme', '');
  let best: { file: string; theme: ThemeFile; length: number } | undefined;
  for (const file of themeFiles()) {
    const theme = readThemeFile(file);
    if (!theme || !themeNameMatches(theme, wanted)) {
      continue;
    }
    const length = (theme.name ?? theme.id ?? '').length;
    if (!best || length < best.length) {
      best = { file, theme, length };
    }
  }
  if (!best) {
    return {};
  }
  return resolveScopeColors(withIncludes(best.file, best.theme), scopes);
}
