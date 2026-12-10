import { describe, expect, it } from 'vitest';
import { projectFileTemplate, solutionFileTemplate } from '../src/semantics/projectTemplate';
import { parseProject } from '../src/project/parser';
import { readProjectInfo } from '../src/project/model';

describe('工程骨架模板', () => {
  it('生成的 .vprj 可被解析且结构正确', () => {
    const text = projectFileTemplate('我的工程');
    const doc = parseProject(text);
    expect(doc.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    const info = readProjectInfo(doc, 'vprj');
    expect(info.name).toBe('我的工程');
    expect(info.identifier).toBe('wutao.vproject.pc.win.1');
    expect(info.sourceFiles).toEqual(['src\\main.wsv']);
    expect(info.settings).toContainEqual({ key: 'settings.project.auto_support_high_dpi', value: 'true' });
  });

  it('生成的 .vsln 可被解析', () => {
    const text = solutionFileTemplate('解决方案', ['a\\a.vprj', 'b\\b.vprj']);
    const doc = parseProject(text);
    const info = readProjectInfo(doc, 'vsln');
    expect(info.name).toBe('解决方案');
    expect(info.subProjects).toEqual(['a\\a.vprj', 'b\\b.vprj']);
  });
});
