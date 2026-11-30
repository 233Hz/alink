import { defineStore } from 'pinia';
import { ref, computed, watch } from 'vue';
import { supabase } from '../lib/supabase';
import type { Category, Website, CategoryFormData, WebsiteFormData } from '../types';
import { useAuthStore } from './auth';
import {
  readNavCache,
  writeNavCache,
  clearNavCache,
  readActiveCategoryId,
  writeActiveCategoryId,
} from '../lib/persistence';

export const useNavStore = defineStore('nav', () => {
  const categories = ref<Category[]>([]);
  const websites = ref<Website[]>([]);
  const activeCategoryId = ref<string>(readActiveCategoryId() || 'ALL');
  const searchQuery = ref<string>('');
  // 初始即为 true：应用刚启动、尚未拿到任何数据（缓存或网络），
  // 避免首帧误判为「没有内容」而闪现空状态。
  const loading = ref<boolean>(true);
  const error = ref<string | null>(null);

  // --- 本地缓存相关状态 ---
  /** 内存中的数据是否来自/已写入本地缓存（即首屏无需等待网络） */
  const hydratedFromCache = ref<boolean>(false);
  /** 缓存归属的用户 ID，用于多账号切换时判定是否串号 */
  const cachedUserId = ref<string | null>(null);
  /** 最近一次成功同步时间戳 */
  const lastSyncedAt = ref<number | null>(null);
  /** 后台静默校验中（不影响界面交互） */
  const isRevalidating = ref<boolean>(false);

  const authStore = useAuthStore();

  // Sort categories by order_index ascending
  const sortedCategories = computed(() => {
    return [...categories.value].sort((a, b) => a.order_index - b.order_index);
  });

  // Sort websites by order_index ascending
  const sortedWebsites = computed(() => {
    return [...websites.value].sort((a, b) => a.order_index - b.order_index);
  });

  // 按分类分组的网址索引：一次遍历建表，避免每个分类都 filter 一遍全量数据
  // key 为 null 表示未分类；组内已按 order_index 升序
  const websitesByCategory = computed(() => {
    const map = new Map<string | null, Website[]>();
    for (const site of websites.value) {
      const key = site.category_id ?? null;
      const bucket = map.get(key);
      if (bucket) {
        bucket.push(site);
      } else {
        map.set(key, [site]);
      }
    }
    map.forEach((list) => list.sort((a, b) => a.order_index - b.order_index));
    return map;
  });

  // Calculate website counts per category
  const categoriesWithCounts = computed(() => {
    return sortedCategories.value.map(cat => ({
      ...cat,
      website_count: websitesByCategory.value.get(cat.id)?.length ?? 0,
    }));
  });

  const uncategorizedCount = computed(() => {
    return websitesByCategory.value.get(null)?.length ?? 0;
  });

  const totalWebsitesCount = computed(() => websites.value.length);

  /** 是否已有可渲染的内容（无论来自缓存还是网络），用于决定是否展示首屏骨架 */
  const hasContent = computed(() => categories.value.length > 0 || websites.value.length > 0);

  // 记住用户最后停留的分类，下次打开直接恢复
  watch(activeCategoryId, (id) => {
    writeActiveCategoryId(id);
  });

  // Filtered websites based on activeCategory and searchQuery
  const filteredWebsites = computed(() => {
    let list = sortedWebsites.value;

    // Filter by category
    if (activeCategoryId.value === 'UNCATEGORIZED') {
      list = list.filter(w => !w.category_id);
    } else if (activeCategoryId.value !== 'ALL') {
      list = list.filter(w => w.category_id === activeCategoryId.value);
    }

    // Filter by search query
    const q = searchQuery.value.trim().toLowerCase();
    if (q) {
      list = list.filter(w => {
        const titleMatch = w.title.toLowerCase().includes(q);
        const urlMatch = w.url.toLowerCase().includes(q);
        const descMatch = (w.description || '').toLowerCase().includes(q);
        return titleMatch || urlMatch || descMatch;
      });
    }

    return list;
  });

  // Grouped websites for the "ALL" view when not searching
  const groupedCategoriesWithWebsites = computed(() => {
    if (searchQuery.value.trim() || activeCategoryId.value !== 'ALL') {
      return [];
    }

    const groups: { category: Category | null; websites: Website[] }[] =
      sortedCategories.value.map((cat) => ({
        category: cat,
        websites: websitesByCategory.value.get(cat.id) ?? [],
      }));

    // Add uncategorized if any exist
    const uncategorized = websitesByCategory.value.get(null) ?? [];
    if (uncategorized.length > 0) {
      groups.push({
        category: {
          id: 'UNCATEGORIZED',
          user_id: '',
          name: '未分类',
          icon: 'Bookmark',
          order_index: 9999,
          created_at: '',
          updated_at: '',
        },
        websites: uncategorized,
      });
    }

    return groups;
  });

  /** 把 Supabase / PostgREST 的错误翻译成用户能看懂的中文提示 */
  function friendlyError(err: unknown): string {
    const e = err as { code?: string; message?: string; status?: number } | null;
    const code = e?.code ?? '';
    const message = e?.message ?? '';

    if (message.includes('Invalid schema')) {
      return '数据库 schema 未暴露给 Data API，请在 Supabase 控制台把 web_nav 加入 Exposed schemas';
    }
    if (code === 'PGRST205' || message.includes('Could not find the table')) {
      return '数据表不存在或未暴露，请检查 Supabase 项目配置';
    }
    if (code === 'PGRST106') {
      return '数据库 schema 未暴露给 Data API，请检查 Supabase 项目配置';
    }
    if (message.includes('JWT') || e?.status === 401) {
      return '登录凭证已失效，请重新登录后再试';
    }
    if (code === '42501' || message.includes('row-level security')) {
      return '没有权限访问该数据，请重新登录后再试';
    }
    if (message.includes('Failed to fetch') || message.includes('NetworkError') || message.includes('Load failed')) {
      return '网络连接失败，请检查网络后重试';
    }
    return message || '操作失败，请稍后重试';
  }

  /** 判定错误是否源于会话失效 / RLS 拒绝 */
  function isSessionError(err: unknown): boolean {
    const e = err as { message?: string; code?: string; status?: number } | null;
    return (
      !!e?.message?.includes('violates row-level security') ||
      e?.code === '42501' ||
      e?.status === 401
    );
  }

  function handleDbError(err: unknown): never {
    console.error('Database operation failed:', err);
    throw new Error(friendlyError(err));
  }

  const LEGACY_GUEST_KEYS = ['alink_guest_categories', 'alink_guest_websites'];

  function dropLegacyGuestStorage() {
    try {
      LEGACY_GUEST_KEYS.forEach((key) => localStorage.removeItem(key));
    } catch {
      /* 忽略 */
    }
  }

  /** 缓存里记着的分类可能已被删除，避免恢复出一个空白页面 */
  function reconcileActiveCategory() {
    const id = activeCategoryId.value;
    if (id === 'ALL' || id === 'UNCATEGORIZED') return;
    if (!categories.value.some((c) => c.id === id)) {
      activeCategoryId.value = 'ALL';
    }
  }

  /**
   * 用本地缓存同步填充内存数据 —— 同步执行、零网络、零等待。
   * 缓存按用户归属：一旦发现缓存属于其他账号就整份丢弃，绝不展示上一个账号的数据。
   */
  function hydrateFromCache(): boolean {
    dropLegacyGuestStorage();

    const currentUserId = authStore.user?.id ?? null;
    let cached = readNavCache();

    // 缓存属于其他账号：直接丢弃（内存 + 磁盘）
    if (cached && currentUserId && cached.userId !== currentUserId) {
      cached = null;
      clearNavCache();
      categories.value = [];
      websites.value = [];
      cachedUserId.value = null;
      hydratedFromCache.value = false;
      lastSyncedAt.value = null;
      return false;
    }

    // 同一账号的缓存已经恢复过，不重复填充
    if (hydratedFromCache.value && (!currentUserId || cachedUserId.value === currentUserId)) {
      return hasContent.value;
    }

    if (!cached) return false;

    categories.value = cached.categories;
    websites.value = cached.websites;
    cachedUserId.value = cached.userId;
    lastSyncedAt.value = cached.updatedAt || null;
    hydratedFromCache.value = true;
    reconcileActiveCategory();
    return hasContent.value;
  }

  /** 把当前内存数据落盘，供下次冷启动秒开 */
  function persistCache() {
    const userId = authStore.user?.id;
    if (!userId) return;
    // 内存数据属于其他账号时不落盘，避免把上一个账号的数据写进新账号的缓存
    if (cachedUserId.value && cachedUserId.value !== userId) return;
    if (writeNavCache(userId, categories.value, websites.value)) {
      cachedUserId.value = userId;
      lastSyncedAt.value = Date.now();
    }
  }

  /** 登出 / 切换账号时彻底清空，防止上一个账号的数据残留 */
  function resetNavState() {
    categories.value = [];
    websites.value = [];
    hydratedFromCache.value = false;
    cachedUserId.value = null;
    lastSyncedAt.value = null;
    activeCategoryId.value = 'ALL';
    clearNavCache();
  }

  let inflightFetch: Promise<void> | null = null;
  /** 发起在途请求时的用户，用于判断结果是否仍然有效 */
  let inflightUserId: string | null = null;
  /** 数据代际：账号一切换就自增，旧请求的结果一律作废 */
  let dataGeneration = 0;

  // 账号切换 / 登出：丢弃上一个账号的数据并重新拉取，保证快捷入口始终属于当前账号
  watch(
    () => authStore.user?.id ?? null,
    (userId, prevUserId) => {
      if (userId === prevUserId) return;

      if (prevUserId) {
        // 登出或换号：作废所有在途请求的结果，清空上个账号的数据
        dataGeneration += 1;
        resetNavState();
        loading.value = false;
        isRevalidating.value = false;
        error.value = null;
      }

      if (userId) {
        void fetchData();
      }
    }
  );

  /**
   * 拉取数据：先同步命中缓存让界面立即可用，再在后台静默重新校验。
   * 同一账号的并发调用复用同一个请求；账号一旦切换，旧请求结果作废并重新拉取。
   */
  async function fetchData(): Promise<void> {
    const currentUserId = authStore.user?.id ?? null;

    // 1) 首屏：本地缓存直接渲染，不等网络（缓存归属错误时会在内部丢弃）
    hydrateFromCache();

    // 2) 同一账号的请求在飞行中则复用；账号已切换则不复用，立即开新的
    if (inflightFetch && inflightUserId === currentUserId) {
      return inflightFetch;
    }

    const generation = ++dataGeneration;

    const task: Promise<void> = (async () => {
      // 只有「完全没东西可展示」时才让用户看到加载态
      loading.value = !hasContent.value;
      isRevalidating.value = true;
      error.value = null;

      try {
        if (authStore.user && !authStore.session) {
          await authStore.ensureSession();
        }

        if (!authStore.isAuthenticated || !authStore.user) {
          if (generation === dataGeneration) resetNavState();
          return;
        }

        // 缓存属于其他账号：先丢弃，避免短暂串号展示
        if (cachedUserId.value && cachedUserId.value !== authStore.user.id) {
          categories.value = [];
          websites.value = [];
        }

        // 两张表并行拉取，缩短网络往返
        const [catRes, webRes] = await Promise.all([
          supabase.from('categories').select('*').order('order_index', { ascending: true }),
          supabase.from('websites').select('*').order('order_index', { ascending: true }),
        ]);

        // 请求期间账号发生切换：结果已过期，交给新的请求处理
        if (generation !== dataGeneration) return;

        if (catRes.error) throw catRes.error;
        if (webRes.error) throw webRes.error;

        categories.value = catRes.data || [];
        websites.value = webRes.data || [];
        cachedUserId.value = authStore.user.id;
        reconcileActiveCategory();

        hydratedFromCache.value = true;
        persistCache();
      } catch (err) {
        if (generation !== dataGeneration) return;
        console.error('Error fetching navigation data:', err);
        // 网络失败时保留缓存数据继续可用，仅以横幅提示同步失败
        error.value = isSessionError(err) ? '登录凭证已失效，请重新登录' : friendlyError(err);
      } finally {
        // 只有仍是最新代际的请求才收尾（已被新请求取代时不要覆盖新状态）
        if (generation === dataGeneration) {
          loading.value = false;
          isRevalidating.value = false;
          inflightFetch = null;
          inflightUserId = null;
        }
      }
    })();

    inflightFetch = task;
    inflightUserId = currentUserId;
    return task;
  }

  // --- Category Actions ---
  async function createCategory(data: CategoryFormData) {
    if (authStore.user && !authStore.session) {
      await authStore.ensureSession();
    }

    if (!authStore.isAuthenticated || !authStore.user) {
      throw new Error('请先登录后再进行此操作');
    }

    const maxOrder = categories.value.reduce((max, c) => Math.max(max, c.order_index), -1);
    const order_index = data.order_index ?? (maxOrder + 1);

    const { data: newCat, error: err } = await supabase
      .from('categories')
      .insert({
        user_id: authStore.user.id,
        name: data.name.trim(),
        icon: data.icon || 'Folder',
        order_index,
      })
      .select()
      .single();

    if (err) handleDbError(err);
    if (newCat) {
      categories.value.push(newCat);
      persistCache();
    }
    return newCat;
  }

  async function updateCategory(id: string, data: Partial<CategoryFormData>) {
    if (authStore.user && !authStore.session) {
      await authStore.ensureSession();
    }

    if (!authStore.isAuthenticated || !authStore.user) {
      throw new Error('请先登录后再进行此操作');
    }

    const updatePayload: Partial<Pick<Category, 'name' | 'icon' | 'order_index'>> = {};
    if (data.name !== undefined) updatePayload.name = data.name.trim();
    if (data.icon !== undefined) updatePayload.icon = data.icon;
    if (data.order_index !== undefined) updatePayload.order_index = data.order_index;

    const { data: updated, error: err } = await supabase
      .from('categories')
      .update(updatePayload)
      .eq('id', id)
      .select()
      .single();

    if (err) handleDbError(err);
    const idx = categories.value.findIndex(c => c.id === id);
    if (idx !== -1 && updated) {
      categories.value[idx] = updated;
      persistCache();
    }
    return updated;
  }

  async function deleteCategory(id: string, deleteWebsites: boolean) {
    if (authStore.user && !authStore.session) {
      await authStore.ensureSession();
    }

    if (!authStore.isAuthenticated || !authStore.user) {
      throw new Error('请先登录后再进行此操作');
    }

    if (!deleteWebsites) {
      // Move websites to uncategorized (category_id = null)
      const { error: webErr } = await supabase.from('websites').update({ category_id: null }).eq('category_id', id);
      if (webErr) handleDbError(webErr);
      websites.value.forEach(w => {
        if (w.category_id === id) {
          w.category_id = null;
        }
      });
    } else {
      // Cascade delete websites
      const { error: webErr } = await supabase.from('websites').delete().eq('category_id', id);
      if (webErr) handleDbError(webErr);
      websites.value = websites.value.filter(w => w.category_id !== id);
    }

    // Delete the category itself
    const { error: err } = await supabase.from('categories').delete().eq('id', id);
    if (err) handleDbError(err);

    categories.value = categories.value.filter(c => c.id !== id);
    if (activeCategoryId.value === id) {
      activeCategoryId.value = 'ALL';
    }
    persistCache();
  }

  /**
   * 批量写入分类顺序。
   * 全部成功才落缓存；有任何失败就抛出，交给调用方回滚 + 提示，
   * 避免出现「界面顺序变了、云端没变、还提示成功」的假成功。
   */
  async function saveBatchCategoriesOrder(catsToUpdate: Category[]) {
    if (authStore.user && !authStore.session) {
      await authStore.ensureSession();
    }

    if (!authStore.isAuthenticated || !authStore.user) {
      persistCache();
      throw new Error('登录已失效，请重新登录后再试');
    }

    const errors = await Promise.all(
      catsToUpdate.map(async (c) => {
        const { error } = await supabase
          .from('categories')
          .update({ order_index: c.order_index })
          .eq('id', c.id);
        return error;
      })
    );

    const failed = errors.filter((err): err is NonNullable<typeof err> => !!err);
    if (failed.length > 0) {
      console.error('批量更新分类顺序失败：', failed);
      handleDbError(failed[0]);
    }
    persistCache();
  }

  async function reorderCategories(orderedIds: string[]) {
    const previousOrder = new Map<string, number>();
    const updated: Category[] = [];

    orderedIds.forEach((id, newIndex) => {
      const cat = categories.value.find(c => c.id === id);
      if (!cat) return;
      if (!previousOrder.has(id)) previousOrder.set(id, cat.order_index);
      cat.order_index = newIndex;
      updated.push(cat);
    });

    try {
      await saveBatchCategoriesOrder(updated);
    } catch (err) {
      // 回滚内存顺序，让界面与云端保持一致
      previousOrder.forEach((order, id) => {
        const cat = categories.value.find(c => c.id === id);
        if (cat) cat.order_index = order;
      });
      throw err;
    }
  }

  // --- Website Actions ---
  async function createWebsite(data: WebsiteFormData) {
    const targetCategoryId = data.category_id || null;
    const sameCategorySites = websites.value.filter(w => w.category_id === targetCategoryId);
    const maxOrder = sameCategorySites.reduce((max, w) => Math.max(max, w.order_index), -1);
    const order_index = data.order_index ?? (maxOrder + 1);

    if (authStore.user && !authStore.session) {
      await authStore.ensureSession();
    }

    if (!authStore.isAuthenticated || !authStore.user) {
      throw new Error('请先登录后再进行此操作');
    }

    const { data: newWeb, error: err } = await supabase
      .from('websites')
      .insert({
        user_id: authStore.user.id,
        category_id: targetCategoryId,
        title: data.title.trim(),
        url: data.url.trim(),
        description: data.description.trim(),
        icon_url: data.icon_url.trim(),
        order_index,
      })
      .select()
      .single();

    if (err) handleDbError(err);
    if (newWeb) {
      websites.value.push(newWeb);
      persistCache();
    }
    return newWeb;
  }

  async function updateWebsite(id: string, data: Partial<WebsiteFormData>) {
    if (authStore.user && !authStore.session) {
      await authStore.ensureSession();
    }

    if (!authStore.isAuthenticated || !authStore.user) {
      throw new Error('请先登录后再进行此操作');
    }

    const updatePayload: Partial<
      Pick<Website, 'title' | 'url' | 'description' | 'icon_url' | 'category_id' | 'order_index'>
    > = {};
    if (data.title !== undefined) updatePayload.title = data.title.trim();
    if (data.url !== undefined) updatePayload.url = data.url.trim();
    if (data.description !== undefined) updatePayload.description = data.description.trim();
    if (data.icon_url !== undefined) updatePayload.icon_url = data.icon_url.trim();
    if (data.category_id !== undefined) updatePayload.category_id = data.category_id || null;
    if (data.order_index !== undefined) updatePayload.order_index = data.order_index;

    const { data: updated, error: err } = await supabase
      .from('websites')
      .update(updatePayload)
      .eq('id', id)
      .select()
      .single();

    if (err) handleDbError(err);
    const idx = websites.value.findIndex(w => w.id === id);
    if (idx !== -1 && updated) {
      websites.value[idx] = updated;
      persistCache();
    }
    return updated;
  }

  async function deleteWebsite(id: string) {
    if (authStore.user && !authStore.session) {
      await authStore.ensureSession();
    }

    if (!authStore.isAuthenticated || !authStore.user) {
      throw new Error('请先登录后再进行此操作');
    }

    const { error: err } = await supabase.from('websites').delete().eq('id', id);
    if (err) handleDbError(err);
    websites.value = websites.value.filter(w => w.id !== id);
    persistCache();
  }

  /** 批量写入网址顺序，语义与 saveBatchCategoriesOrder 一致：有失败就抛出 */
  async function saveBatchWebsitesOrder(sitesToUpdate: Website[]) {
    if (authStore.user && !authStore.session) {
      await authStore.ensureSession();
    }

    if (!authStore.isAuthenticated || !authStore.user) {
      persistCache();
      throw new Error('登录已失效，请重新登录后再试');
    }

    const errors = await Promise.all(
      sitesToUpdate.map(async (w) => {
        const { error } = await supabase
          .from('websites')
          .update({ order_index: w.order_index })
          .eq('id', w.id);
        return error;
      })
    );

    const failed = errors.filter((err): err is NonNullable<typeof err> => !!err);
    if (failed.length > 0) {
      console.error('批量更新网址顺序失败：', failed);
      handleDbError(failed[0]);
    }
    persistCache();
  }

  async function reorderWebsites(_categoryId: string | null, orderedIds: string[]) {
    const previousOrder = new Map<string, number>();
    const updated: Website[] = [];

    orderedIds.forEach((id, newIndex) => {
      const site = websites.value.find(w => w.id === id);
      if (!site) return;
      if (!previousOrder.has(id)) previousOrder.set(id, site.order_index);
      site.order_index = newIndex;
      updated.push(site);
    });

    try {
      await saveBatchWebsitesOrder(updated);
    } catch (err) {
      previousOrder.forEach((order, id) => {
        const site = websites.value.find(w => w.id === id);
        if (site) site.order_index = order;
      });
      throw err;
    }
  }

  return {
    categories,
    websites,
    activeCategoryId,
    searchQuery,
    loading,
    error,
    hydratedFromCache,
    lastSyncedAt,
    isRevalidating,
    hasContent,
    sortedCategories,
    sortedWebsites,
    categoriesWithCounts,
    uncategorizedCount,
    totalWebsitesCount,
    filteredWebsites,
    groupedCategoriesWithWebsites,
    hydrateFromCache,
    resetNavState,
    fetchData,
    createCategory,
    updateCategory,
    deleteCategory,
    reorderCategories,
    createWebsite,
    updateWebsite,
    deleteWebsite,
    reorderWebsites,
  };
});
