/**
 * 成员访问解析：`接收者.成员` 的类型感知查找。
 */

import { Occurrence, WsvIndex, resolveName } from './index';
import { MemberInfo, typeIndex } from './types';

/**
 * 解析接收者的类型名。
 *
 * - 接收者是当前作用域的变量 / 参数 → 取其「类型」属性
 * - 接收者是当前作用域的类 → 即该类本身
 * - 接收者是工程或系统类库中的类 → 该类本身
 */
export function resolveReceiverTypeByName(
  index: WsvIndex,
  receiver: string,
  scope: Occurrence['scope'],
): string | undefined {
  const local = resolveName(index, receiver, scope);
  if (local) {
    if (local.kind === 'class') {
      return local.name;
    }
    if (local.detail) {
      return local.detail;
    }
    return undefined;
  }
  if (typeIndex.classes.has(receiver)) {
    return receiver;
  }
  return undefined;
}

/** 由出现位置推断接收者类型 */
export function resolveReceiverType(index: WsvIndex, occ: Occurrence): string | undefined {
  if (!occ.receiver) {
    return undefined;
  }
  return resolveReceiverTypeByName(index, occ.receiver, occ.scope);
}

/** 解析 `接收者.成员` 中的成员 */
export function resolveMemberAccess(
  index: WsvIndex,
  occ: Occurrence,
): { member: MemberInfo; owner: string } | undefined {
  const type = resolveReceiverType(index, occ);
  if (!type) {
    return undefined;
  }
  return typeIndex.findMember(type, occ.name);
}
