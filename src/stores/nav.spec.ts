import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import type { Session, User } from '@supabase/supabase-js';
import type { Category, Website } from '../types';

/**
 * 用可控的假 Supabase 客户端替换真实网络层，
 * 这样就能在本地直接验证「写入失败 → 回滚 + 报错」这条今天线上踩到的路径。
 */
const dbState = vi.hoisted(() => ({
  failWith: null as null | { message: string; code?: string },
  rpcCalls: [] as Array<{ fn: string; args: Record<string, unknown> }>,
}));

vi.mock('../lib/supabase', () => ({
  supabase: {
    from: () => ({
      update: () => ({
        eq: () => Promise.resolve({ error: dbState.failWith }),
      }),
    }),
    rpc: (fn: string, args: Record<string, unknown>) => {
      dbState.rpcCalls.push({ fn, args });
      return Promise.resolve({ data: null, error: dbState.failWith });
    },
  },
  supabaseUrl: 'https://example.supabase.co',
  supabaseAnonKey: 'anon-key',
  clearSupabaseAuthStorage: () => {},
}));

import { useAuthStore } from './auth';
import { useNavStore } from './nav';

const fakeUser = { id: 'u1', email: 'tester@example.com' } as unknown as User;
const fakeSession = { access_token: 'token' } as unknown as Session;

function site(id: string, order: number, categoryId: string | null = null): Website {
  return {
    id,
    user_id: 'u1',
    category_id: categoryId,
    title: `站点 ${id}`,
    url: `https://${id}.example.com`,
    description: '',
    icon_url: '',
    order_index: order,
    created_at: '',
    updated_at: '',
  };
}

function category(id: string, order: number): Category {
  return {
    id,
    user_id: 'u1',
    name: `分类 ${id}`,
    icon: 'Folder',
    order_index: order,
    created_at: '',
    updated_at: '',
  };
}

function orderOf(websites: Website[]): string[] {
  return [...websites].sort((a, b) => a.order_index - b.order_index).map((w) => w.id);
}

describe('nav store', () => {
  beforeEach(() => {
    // 提供一个最小 localStorage，让持久化层走真实路径而不是抛 ReferenceError
    const memory = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => void memory.set(key, value),
      removeItem: (key: string) => void memory.delete(key),
      clear: () => memory.clear(),
      key: (index: number) => [...memory.keys()][index] ?? null,
      get length() {
        return memory.size;
      },
    });

    setActivePinia(createPinia());
    dbState.failWith = null;
    dbState.rpcCalls = [];
    vi.spyOn(console, 'error').mockImplementation(() => {});

    const auth = useAuthStore();
    auth.user = fakeUser;
    auth.session = fakeSession;
  });

  it('排序成功后按新顺序写入 order_index', async () => {
    const nav = useNavStore();
    nav.websites = [site('a', 0), site('b', 1), site('c', 2)];

    await nav.reorderWebsites(null, ['c', 'a', 'b']);

    expect(orderOf(nav.websites)).toEqual(['c', 'a', 'b']);
    expect(nav.websites.find((w) => w.id === 'c')?.order_index).toBe(0);
  });

  it('只把 order_index 真正变化的行交给一次 RPC，避免整张列表逐条 PATCH', async () => {
    const nav = useNavStore();
    nav.websites = [site('a', 0), site('b', 1), site('c', 2), site('d', 3)];

    // c 从第 3 位挪到第 2 位：只有 b、c 的 order_index 变了
    await nav.reorderWebsites(null, ['a', 'c', 'b', 'd']);

    expect(orderOf(nav.websites)).toEqual(['a', 'c', 'b', 'd']);
    expect(dbState.rpcCalls).toHaveLength(1);
    expect(dbState.rpcCalls[0]?.fn).toBe('reorder_websites');
    expect(dbState.rpcCalls[0]?.args.p_items).toEqual([
      { id: 'c', order_index: 1 },
      { id: 'b', order_index: 2 },
    ]);
  });

  it('云端写入失败时回滚内存顺序并抛出可读错误（不再假成功）', async () => {
    const nav = useNavStore();
    nav.websites = [site('a', 0), site('b', 1), site('c', 2)];
    dbState.failWith = { message: 'permission denied for table websites', code: '42501' };

    await expect(nav.reorderWebsites(null, ['c', 'a', 'b'])).rejects.toThrow(
      '没有权限访问该数据，请重新登录后再试'
    );
    // 回滚：顺序与原来一致
    expect(orderOf(nav.websites)).toEqual(['a', 'b', 'c']);
  });

  it('schema 未暴露的错误会翻译成可操作的中文提示', async () => {
    const nav = useNavStore();
    nav.websites = [site('a', 0), site('b', 1)];
    dbState.failWith = { message: 'Invalid schema: web_nav', code: 'PGRST106' };

    await expect(nav.reorderWebsites(null, ['b', 'a'])).rejects.toThrow(/Exposed schemas/);
    expect(orderOf(nav.websites)).toEqual(['a', 'b']);
  });

  it('未登录时直接拒绝写入并回滚', async () => {
    const auth = useAuthStore();
    auth.user = null;
    auth.session = null;

    const nav = useNavStore();
    nav.websites = [site('a', 0), site('b', 1)];

    await expect(nav.reorderWebsites(null, ['b', 'a'])).rejects.toThrow('登录已失效');
    expect(orderOf(nav.websites)).toEqual(['a', 'b']);
  });

  it('分类顺序失败同样回滚', async () => {
    const nav = useNavStore();
    nav.categories = [category('c1', 0), category('c2', 1)];
    dbState.failWith = { message: 'network down' };

    await expect(nav.reorderCategories(['c2', 'c1'])).rejects.toThrow('network down');
    expect(nav.categories.find((c) => c.id === 'c2')?.order_index).toBe(1);
    expect(nav.categories.find((c) => c.id === 'c1')?.order_index).toBe(0);
  });

  it('分类计数与分组使用预建索引，结果正确（含未分类分组）', () => {
    const nav = useNavStore();
    nav.categories = [category('c1', 0), category('c2', 1)];
    nav.websites = [
      site('a', 0, 'c1'),
      site('b', 1, 'c1'),
      site('c', 0, null),
    ];

    expect(nav.categoriesWithCounts.map((c) => c.website_count)).toEqual([2, 0]);
    expect(nav.uncategorizedCount).toBe(1);

    nav.activeCategoryId = 'ALL';
    expect(nav.groupedCategoriesWithWebsites.map((g) => g.category?.id)).toEqual([
      'c1',
      'c2',
      'UNCATEGORIZED',
    ]);

    nav.activeCategoryId = 'UNCATEGORIZED';
    expect(nav.filteredWebsites.map((w) => w.id)).toEqual(['c']);
  });
});
