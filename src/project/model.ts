/**
 * 工程文件语义模型：把 .vprj / .vsln / .vgrp 解析结果整理成工程视角。
 */

import { ProjDocument, ProjNode, collectIndexedValues, findNodes, getPath } from './parser';

export type ProjectKind = 'vprj' | 'vsln' | 'vgrp';

export interface ModuleRef {
  /** 显示名，如 "视窗基本类" */
  name: string;
  /** 类库组文件路径，如 *plugins\\vprj_win\\classlib\\sys\\base\\base.vgrp */
  path: string;
  /** 文件数量 */
  numFiles?: number;
}

export interface ProjectInfo {
  kind: ProjectKind;
  name?: string;
  identifier?: string;
  /** .vprj / .vgrp 中的源程序文件（相对路径） */
  sourceFiles: string[];
  /** .vsln 中引用的子项目 */
  subProjects: string[];
  /** 依赖的类库 / 模块 */
  modules: ModuleRef[];
  /** settings.* 配置项 */
  settings: { key: string; value: string }[];
  /** .vgrp 的文件条目 */
  moduleFiles: { name: string; filter?: string }[];
  /** 其它顶层键值 */
  extras: { key: string; value: string }[];
}

export function projectKindOf(fileName: string): ProjectKind | undefined {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.vprj')) {
    return 'vprj';
  }
  if (lower.endsWith('.vsln')) {
    return 'vsln';
  }
  if (lower.endsWith('.vgrp')) {
    return 'vgrp';
  }
  return undefined;
}

export function readProjectInfo(doc: ProjDocument, kind: ProjectKind): ProjectInfo {
  const root = doc.root;
  const info: ProjectInfo = {
    kind,
    sourceFiles: [],
    subProjects: [],
    modules: [],
    settings: [],
    moduleFiles: [],
    extras: [],
  };

  const scalar = (key: string): string | undefined => {
    const hit = root.children.find((c) => !c.isBlock && c.key === key);
    return hit?.value || undefined;
  };

  info.name = scalar('name');
  info.identifier = scalar('project_identifier');

  // .vprj 的名称位于 root_filter 块内
  const rootFilter = getPath(root, 'root_filter');
  const rootFilterName = rootFilter?.children.find((c) => !c.isBlock && c.key === 'name')?.value;
  if (!info.name && rootFilterName) {
    info.name = rootFilterName;
  }

  if (kind === 'vprj') {
    const rootFilter = getPath(root, 'root_filter');
    const files = rootFilter ? getPath(rootFilter, 'files') : undefined;
    if (files) {
      info.sourceFiles = collectIndexedValues(files, 'file', '.file_name');
    }
    info.modules = collectModules(root);
    info.settings = collectSettings(root);
    info.subProjects = [];
  } else if (kind === 'vsln') {
    info.subProjects = findNodes(root, (n) => !n.isBlock && n.key === 'project_file_name').map((n) => n.value ?? '');
    const active = root.children.find((c) => !c.isBlock && c.key === 'property.settings.active_project_name');
    if (active) {
      info.extras.push({ key: '活动项目', value: active.value ?? '' });
    }
  } else {
    // .vgrp
    for (const fileNode of root.children.filter((c) => c.isBlock && c.key === 'file')) {
      const nameNode = fileNode.children.find((c) => c.key === 'name');
      const filterNode = fileNode.children.find((c) => c.key === 'filter');
      info.moduleFiles.push({
        name: nameNode?.value ?? '',
        filter: filterNode?.value,
      });
    }
    info.sourceFiles = info.moduleFiles.map((f) => f.name).filter(Boolean);
    for (const key of ['author', 'version', 'explain', 'dependence', 'unique_mark']) {
      const v = scalar(key);
      if (v !== undefined) {
        info.extras.push({ key, value: v });
      }
    }
  }

  return info;
}

function collectModules(root: ProjNode): ModuleRef[] {
  const modules: ModuleRef[] = [];
  for (const node of findNodes(root, (n) => n.isBlock && n.key === 'group_file_name')) {
    // group_file_name 是标量，需回到其父块
    void node;
  }
  const visit = (node: ProjNode): void => {
    for (const child of node.children) {
      if (child.isBlock) {
        const path = child.children.find((c) => !c.isBlock && c.key === 'group_file_name');
        if (path) {
          const nameNode = child.children.find((c) => !c.isBlock && c.key === 'name');
          const numNode = child.children.find((c) => !c.isBlock && c.key === 'files.num_files');
          modules.push({
            name: nameNode?.value ?? path.value ?? '',
            path: path.value ?? '',
            numFiles: numNode ? Number(numNode.value) : undefined,
          });
        }
        visit(child);
      }
    }
  };
  visit(root);
  return modules;
}

function collectSettings(root: ProjNode): { key: string; value: string }[] {
  const out: { key: string; value: string }[] = [];
  const visit = (node: ProjNode, prefix: string): void => {
    for (const child of node.children) {
      if (child.isBlock) {
        visit(child, prefix ? `${prefix}.${child.key}` : child.key);
      } else {
        out.push({ key: prefix ? `${prefix}.${child.key}` : child.key, value: child.value ?? '' });
      }
    }
  };
  // settings.project.xxx 与 settings.project.xxx = value 两种写法
  for (const child of root.children) {
    if (child.isBlock && child.key === 'settings') {
      visit(child, 'settings');
    } else if (!child.isBlock && child.key.startsWith('settings.')) {
      out.push({ key: child.key, value: child.value ?? '' });
    }
  }
  return out;
}
