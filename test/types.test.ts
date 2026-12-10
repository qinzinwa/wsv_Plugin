import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildIndex, resolveName } from '../src/semantics/index';
import { TypeIndex, extractTypeInfo, typeIndex } from '../src/semantics/types';
import { resolveReceiverTypeByName, resolveMemberAccess } from '../src/semantics/memberAccess';

function corpus(name: string): string {
  return readFileSync(new URL(`./corpus/${name}`, import.meta.url), 'utf8');
}

describe('类型索引与成员访问', () => {
  it('建立类与成员索引', () => {
    const index = buildIndex(corpus('types.wsv'));
    const { classes, members } = extractTypeInfo(index, 'types.wsv');
    expect(classes.map((c) => c.name)).toEqual(['基础对象', '派生对象']);
    expect(classes[1].baseClass).toBe('基础对象');
    expect(members.map((m) => m.name)).toEqual(['取名字', '计数器', '加一']);
    expect(members[0].className).toBe('基础对象');
  });

  it('沿继承链查找成员', () => {
    const index = buildIndex(corpus('types.wsv'));
    const { classes, members } = extractTypeInfo(index, 'types.wsv');
    const ti = new TypeIndex();
    for (const c of classes) {
      ti.addClass(c);
    }
    for (const m of members) {
      ti.addMember(m);
    }

    const own = ti.findMember('派生对象', '加一');
    expect(own?.owner).toBe('派生对象');

    const inherited = ti.findMember('派生对象', '取名字');
    expect(inherited?.owner).toBe('基础对象');

    expect(ti.membersOf('派生对象').map((m) => m.name).sort()).toEqual(['加一', '取名字', '计数器']);
  });

  it('解析成员访问的接收者类型', () => {
    const index = buildIndex(corpus('types.wsv'));
    const classSymbol = index.fileSymbol.children.find((c) => c.name === '派生对象');
    const scope = classSymbol;

    // 类名作为接收者
    expect(resolveReceiverTypeByName(index, '派生对象', scope)).toBe('派生对象');
    // 未定义的名字没有类型
    expect(resolveReceiverTypeByName(index, '不存在的东西', scope)).toBeUndefined();
    // 局部解析可用
    expect(resolveName(index, '派生对象', scope)?.name).toBe('派生对象');
  });

  it('识别 “接收者.成员” 形式的出现位置', () => {
    const text = '<火山程序 类型 = "通常" 版本 = 1 />\n\n类 A\n{\n    方法 B\n    {\n        计数器.加一 ()\n    }\n}\n';
    const index = buildIndex(text);
    const occ = index.occurrences.find((o) => o.name === '加一');
    expect(occ?.receiver).toBe('计数器');
    const counter = index.occurrences.find((o) => o.name === '计数器');
    expect(counter?.receiver).toBeUndefined();
  });

  it('通过类型索引定位成员访问的成员', () => {
    const index = buildIndex(corpus('types.wsv'));
    const { classes, members } = extractTypeInfo(index, 'types.wsv');
    for (const c of classes) {
      typeIndex.addClass(c);
    }
    for (const m of members) {
      typeIndex.addMember(m);
    }

    const text = '<火山程序 类型 = "通常" 版本 = 1 />\n\n类 A\n{\n    方法 B\n    {\n        派生对象.加一 ()\n    }\n}\n';
    const idx = buildIndex(text);
    const occ = idx.occurrences.find((o) => o.name === '加一');
    expect(occ?.receiver).toBe('派生对象');
    const resolved = resolveMemberAccess(idx, occ!);
    expect(resolved?.member.name).toBe('加一');
    expect(resolved?.owner).toBe('派生对象');
  });
});
