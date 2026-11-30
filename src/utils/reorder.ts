/**
 * 纯函数：根据一次拖拽的起止下标，算出新的 id 顺序。
 *
 * 单独放在这里（不依赖 sortablejs / DOM），这样它既能被拖拽逻辑复用，
 * 也能在 node 环境下直接做单元测试。
 */
export function reorderIds<T extends { id: string }>(
  list: readonly T[],
  oldIndex: number,
  newIndex: number
): string[] {
  const ids = list.map((item) => item.id);
  const [moved] = ids.splice(oldIndex, 1);
  if (moved === undefined) return ids;
  ids.splice(newIndex, 0, moved);
  return ids;
}
