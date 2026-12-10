import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseProject } from '../src/project/parser';
import { readProjectInfo } from '../src/project/model';

function corpus(name: string): string {
  return readFileSync(new URL(`./corpus/project/${name}`, import.meta.url), 'utf8');
}

describe('工程文件解析', () => {
  it('解析 .vprj：名称、源文件与模块', () => {
    const doc = parseProject(corpus('sample.vprj'));
    expect(doc.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    const info = readProjectInfo(doc, 'vprj');
    expect(info.name).toBe('示例工程');
    expect(info.identifier).toBe('wutao.vproject.pc.win.1');
    expect(info.sourceFiles).toEqual(['src\\main.wsv', '类_全局.wsv']);
    expect(info.modules.map((m) => m.name)).toEqual(['视窗基本类', 'WTL界面基本类']);
    expect(info.modules[0].path).toBe('*plugins\\vprj_win\\classlib\\sys\\base\\base.vgrp');
    expect(info.modules[0].numFiles).toBe(16);
    expect(info.settings).toEqual([
      { key: 'settings.project.auto_support_high_dpi', value: 'true' },
      { key: 'settings.project.out_file_name', value: '..\\out\\$(p)\\demo.exe' },
      { key: 'settings.project.result_type', value: '2' },
      { key: 'settings.project.target_platform', value: '1' },
    ]);
  });

  it('解析 .vsln：子项目与活动项目', () => {
    const doc = parseProject(corpus('sample.vsln'));
    const info = readProjectInfo(doc, 'vsln');
    expect(info.name).toBe('samples');
    expect(info.subProjects).toEqual([
      'samples\\tab_demo\\tab_demo.vprj',
      'samples\\mini_blink\\mini_blink.vprj',
    ]);
    expect(info.extras).toContainEqual({ key: '活动项目', value: '示例工程' });
  });

  it('解析 .vgrp：模块文件列表', () => {
    const doc = parseProject(corpus('sample.vgrp'));
    const info = readProjectInfo(doc, 'vgrp');
    expect(info.name).toBe('示例模块');
    expect(info.sourceFiles).toEqual(['类_示例.wsv', '类_其它.wsv']);
    expect(info.moduleFiles[0].filter).toBe('火山/视窗');
    expect(info.extras).toContainEqual({ key: 'author', value: '某人' });
  });

  it('转义与注释处理', () => {
    const doc = parseProject('a = "x\\\\y" // 注释\nb = 1\n');
    expect(doc.root.children[0].value).toBe('x\\y');
    expect(doc.root.children[1].value).toBe('1');
  });

  it('报告未闭合块', () => {
    const doc = parseProject('root\n{\n    child = 1\n');
    expect(doc.diagnostics.some((d) => d.message.includes('未闭合'))).toBe(true);
  });
});
