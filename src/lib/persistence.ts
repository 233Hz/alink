/**
 * ALink 本地持久化层
 *
 * 目标：冷启动时先用本地缓存瞬间渲染，网络请求退居后台做静默校验（stale-while-revalidate）。
 * 缓存按用户 ID 归属，多账号共用同一浏览器时不会串号；退出登录会立即清除。
 */
import type { Category, Website } from '../types';

const NAV_CACHE_KEY = 'alink_nav_cache_v1';
const ACTIVE_CATEGORY_KEY = 'alink_active_category_v1';
const CACHE_VERSION = 1;

export interface NavCachePayload {
  version: number;
  userId: string;
  categories: Category[];
  websites: Website[];
  /** 最后一次成功同步的时间戳，用于判断缓存新鲜度 */
  updatedAt: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asNumber(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

/** 逐字段白名单重建，避免把历史遗留字段或脏数据带回内存 */
function toCategory(value: unknown): Category | null {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.name !== 'string') {
    return null;
  }
  return {
    id: value.id,
    user_id: asString(value.user_id),
    name: value.name,
    icon: asString(value.icon, 'Folder'),
    order_index: asNumber(value.order_index),
    created_at: asString(value.created_at),
    updated_at: asString(value.updated_at),
  };
}

function toWebsite(value: unknown): Website | null {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.url !== 'string') {
    return null;
  }
  return {
    id: value.id,
    user_id: asString(value.user_id),
    category_id: typeof value.category_id === 'string' ? value.category_id : null,
    title: asString(value.title),
    url: value.url,
    description: asString(value.description),
    icon_url: asString(value.icon_url),
    order_index: asNumber(value.order_index),
    created_at: asString(value.created_at),
    updated_at: asString(value.updated_at),
  };
}

/** 读取缓存；任何损坏、跨版本或解析失败都安全退化为 null */
export function readNavCache(): NavCachePayload | null {
  try {
    const raw = localStorage.getItem(NAV_CACHE_KEY);
    if (!raw) return null;

    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || parsed.version !== CACHE_VERSION) return null;
    if (typeof parsed.userId !== 'string' || !parsed.userId) return null;

    const categories = Array.isArray(parsed.categories)
      ? parsed.categories.map(toCategory).filter((c): c is Category => c !== null)
      : [];
    const websites = Array.isArray(parsed.websites)
      ? parsed.websites.map(toWebsite).filter((w): w is Website => w !== null)
      : [];

    return {
      version: CACHE_VERSION,
      userId: parsed.userId,
      categories,
      websites,
      updatedAt: asNumber(parsed.updatedAt),
    };
  } catch {
    return null;
  }
}

/** 写入缓存；配额超限等异常只降级为「本次不缓存」，绝不打断业务流程 */
export function writeNavCache(userId: string, categories: Category[], websites: Website[]): boolean {
  if (!userId) return false;
  try {
    const payload: NavCachePayload = {
      version: CACHE_VERSION,
      userId,
      categories,
      websites,
      updatedAt: Date.now(),
    };
    localStorage.setItem(NAV_CACHE_KEY, JSON.stringify(payload));
    return true;
  } catch (err) {
    console.warn('ALink: 本地缓存写入失败，已跳过本次持久化', err);
    return false;
  }
}

export function clearNavCache(): void {
  try {
    localStorage.removeItem(NAV_CACHE_KEY);
    localStorage.removeItem(ACTIVE_CATEGORY_KEY);
  } catch {
    /* 忽略：隐私模式下 localStorage 可能不可用 */
  }
}

/** 记住上次浏览的分类，重新打开时直接回到原位置 */
export function readActiveCategoryId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_CATEGORY_KEY);
  } catch {
    return null;
  }
}

export function writeActiveCategoryId(id: string): void {
  try {
    localStorage.setItem(ACTIVE_CATEGORY_KEY, id);
  } catch {
    /* 忽略 */
  }
}

const SEARCH_HISTORY_KEY = 'alink_search_history_v1';
const MAX_SEARCH_HISTORY = 10;
export function readSearchHistory(): string[] {
  try {
    const raw = localStorage.getItem(SEARCH_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
  } catch {
    return [];
  }
}

export function writeSearchHistory(history: string[]): boolean {
  try {
    localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(history.slice(0, MAX_SEARCH_HISTORY)));
    return true;
  } catch {
    return false;
  }
}

export function addSearchHistoryItem(query: string): string[] {
  const trimmed = query.trim();
  if (!trimmed) return readSearchHistory();
  const current = readSearchHistory();
  const filtered = current.filter((item) => item.toLowerCase() !== trimmed.toLowerCase());
  const updated = [trimmed, ...filtered].slice(0, MAX_SEARCH_HISTORY);
  writeSearchHistory(updated);
  return updated;
}

export function removeSearchHistoryItem(query: string): string[] {
  const trimmed = query.trim();
  const current = readSearchHistory();
  const updated = current.filter((item) => item.toLowerCase() !== trimmed.toLowerCase());
  writeSearchHistory(updated);
  return updated;
}

export function clearSearchHistory(): void {
  try {
    localStorage.removeItem(SEARCH_HISTORY_KEY);
  } catch {
    /* 忽略 */
  }
}

const SEARCH_ENGINE_KEY = 'alink_search_engine';

/** 记住上次使用的搜索引擎（与其它本地状态统一走本模块，避免散落各处） */
export function readSearchEngineId(): string | null {
  try {
    return localStorage.getItem(SEARCH_ENGINE_KEY);
  } catch {
    return null;
  }
}

export function writeSearchEngineId(id: string): void {
  try {
    localStorage.setItem(SEARCH_ENGINE_KEY, id);
  } catch {
    /* 忽略 */
  }
}

/**
 * 已解析成功的 favicon（domain -> url）持久化缓存。
 *
 * 之前只存在内存 Map 里，刷新一次就失效，导致每次冷启动都要重新走一遍
 * 多级兜底（包含必然失败的候选）。这里落盘并带 30 天 TTL，把失败链路
 * 从「每次访问」变成「每 30 天一次」。
 */
const FAVICON_CACHE_KEY = 'alink_favicon_cache_v1';
const FAVICON_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const FAVICON_MAX_ENTRIES = 300;

interface FaviconCacheEntry {
  url: string;
  at: number;
}

type FaviconCacheMap = Record<string, FaviconCacheEntry>;

/** 进程内副本，避免每张卡片都 JSON.parse 一遍整个缓存 */
let faviconCache: FaviconCacheMap | null = null;

function loadFaviconCache(): FaviconCacheMap {
  if (faviconCache) return faviconCache;

  const result: FaviconCacheMap = {};
  try {
    const raw = localStorage.getItem(FAVICON_CACHE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (isRecord(parsed)) {
      for (const [domain, entry] of Object.entries(parsed)) {
        if (!isRecord(entry)) continue;
        const url = asString(entry.url);
        if (!url) continue;
        result[domain] = { url, at: asNumber(entry.at) };
      }
    }
  } catch {
    /* 损坏的缓存直接当作空 */
  }
  faviconCache = result;
  return result;
}

function flushFaviconCache(): void {
  if (!faviconCache) return;
  try {
    localStorage.setItem(FAVICON_CACHE_KEY, JSON.stringify(faviconCache));
  } catch {
    /* 配额超限时放弃持久化，不影响页面 */
  }
}

export function readFaviconResolution(domain: string): string | null {
  if (!domain) return null;
  const cache = loadFaviconCache();
  const entry = cache[domain];
  if (!entry) return null;

  if (Date.now() - entry.at > FAVICON_TTL_MS) {
    delete cache[domain];
    flushFaviconCache();
    return null;
  }
  return entry.url;
}

export function writeFaviconResolution(domain: string, url: string): void {
  if (!domain || !url) return;

  const cache = loadFaviconCache();
  cache[domain] = { url, at: Date.now() };

  // 超出上限时按时间淘汰最旧的条目
  const keys = Object.keys(cache);
  if (keys.length > FAVICON_MAX_ENTRIES) {
    keys
      .sort((a, b) => cache[a].at - cache[b].at)
      .slice(0, keys.length - FAVICON_MAX_ENTRIES)
      .forEach((key) => delete cache[key]);
  }

  flushFaviconCache();
}


