import { describe, expect, it } from 'vitest';
import { reorderIds } from './reorder';

const list = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }];

describe('reorderIds', () => {
  it('向后移动', () => {
    expect(reorderIds(list, 0, 2)).toEqual(['b', 'c', 'a', 'd']);
  });

  it('向前移动', () => {
    expect(reorderIds(list, 3, 0)).toEqual(['d', 'a', 'b', 'c']);
  });

  it('移到末尾', () => {
    expect(reorderIds(list, 0, 3)).toEqual(['b', 'c', 'd', 'a']);
  });

  it('原地不动时顺序不变', () => {
    expect(reorderIds(list, 1, 1)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('越界下标不会丢数据', () => {
    expect(reorderIds(list, 9, 0)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('不修改入参', () => {
    const original = list.map((item) => item.id);
    reorderIds(list, 0, 3);
    expect(list.map((item) => item.id)).toEqual(original);
  });
});
