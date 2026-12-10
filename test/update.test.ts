import { describe, expect, it } from 'vitest';
import { compareVersions, isNewerVersion, parseUpdateInfo } from '../src/semantics/update';

describe('版本清单解析', () => {
  it('读取版本号与更新日志', () => {
    const info = parseUpdateInfo(
      JSON.stringify({
        version: '0.2.0',
        publishedAt: '2026-12-10',
        changelog: '新增了自动更新',
        downloadUrl: 'https://example.com/a.vsix',
        releaseUrl: 'https://example.com/releases',
      }),
    );
    expect(info?.version).toBe('0.2.0');
    expect(info?.changelog).toBe('新增了自动更新');
    expect(info?.downloadUrl).toBe('https://example.com/a.vsix');
  });

  it('缺版本号或不是合法 JSON 时返回 undefined', () => {
    expect(parseUpdateInfo('not json')).toBeUndefined();
    expect(parseUpdateInfo('{}')).toBeUndefined();
    expect(parseUpdateInfo('[]')).toBeUndefined();
    expect(parseUpdateInfo(JSON.stringify({ changelog: 'x' }))).toBeUndefined();
  });

  it('缺省字段不影响解析', () => {
    const info = parseUpdateInfo(JSON.stringify({ version: '1.0.0' }));
    expect(info?.version).toBe('1.0.0');
    expect(info?.changelog).toBe('');
    expect(info?.downloadUrl).toBeUndefined();
  });
});

describe('版本比较', () => {
  it('按数字段比较', () => {
    expect(compareVersions('0.2.0', '0.1.0')).toBeGreaterThan(0);
    expect(compareVersions('0.1.0', '0.2.0')).toBeLessThan(0);
    expect(compareVersions('0.1.0', '0.1.0')).toBe(0);
    expect(compareVersions('1.0.0', '0.9.9')).toBeGreaterThan(0);
    expect(compareVersions('0.1.10', '0.1.9')).toBeGreaterThan(0);
  });

  it('忽略 v 前缀，短的版本号按 0 补齐', () => {
    expect(compareVersions('v0.2.0', '0.2.0')).toBe(0);
    expect(compareVersions('0.2', '0.2.0')).toBe(0);
  });

  it('预发布版本低于正式版', () => {
    expect(compareVersions('0.2.0', '0.2.0-beta')).toBeGreaterThan(0);
    expect(compareVersions('0.2.0-beta', '0.2.0')).toBeLessThan(0);
  });

  it('判断是否有新版本', () => {
    expect(isNewerVersion('0.2.0', '0.1.0')).toBe(true);
    expect(isNewerVersion('0.1.0', '0.1.0')).toBe(false);
    expect(isNewerVersion('0.1.0', '0.2.0')).toBe(false);
  });
});
