/**
 * 文档解析缓存：按 URI 缓存最近一次解析结果，文本变化时重建。
 */

import { WsvIndex, buildIndex } from '../semantics/index';

interface Entry {
  text: string;
  index: WsvIndex;
}

const cache = new Map<string, Entry>();

export function getIndex(uri: string, text: string): WsvIndex {
  const hit = cache.get(uri);
  if (hit && hit.text === text) {
    return hit.index;
  }
  const index = buildIndex(text);
  cache.set(uri, { text, index });
  return index;
}

export function dropIndex(uri: string): void {
  cache.delete(uri);
}
