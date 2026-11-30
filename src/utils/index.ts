import { readFaviconResolution, writeFaviconResolution } from '../lib/persistence';

export const COMMON_ICONS = [
  { name: 'Folder', label: '默认文件夹' },
  { name: 'Search', label: '搜索发现' },
  { name: 'Bot', label: 'AI与机器人' },
  { name: 'Code2', label: '编程开发' },
  { name: 'Sparkles', label: '创意灵感' },
  { name: 'Compass', label: '探索导航' },
  { name: 'Globe', label: '网络全球' },
  { name: 'Bookmark', label: '常用书签' },
  { name: 'Star', label: '重要精选' },
  { name: 'Wrench', label: '实用工具' },
  { name: 'BookOpen', label: '文档阅读' },
  { name: 'Coffee', label: '休闲日常' },
  { name: 'Music', label: '音频音乐' },
  { name: 'Video', label: '影音视频' },
  { name: 'ShoppingBag', label: '购物消费' },
  { name: 'Shield', label: '安全运维' },
];

export function normalizeUrl(rawUrl: string): string {
  let url = rawUrl.trim();
  if (!url) return '';
  if (!/^https?:\/\//i.test(url)) {
    url = 'https://' + url;
  }
  return url;
}

export function extractDomain(rawUrl: string): string {
  try {
    const url = normalizeUrl(rawUrl);
    const parsed = new URL(url);
    return parsed.hostname.replace(/^www\./, '');
  } catch {
    return rawUrl;
  }
}

const MULTI_PART_TLDS = new Set([
  'com.cn', 'net.cn', 'org.cn', 'gov.cn', 'edu.cn',
  'co.uk', 'org.uk', 'me.uk',
  'co.jp', 'ne.jp',
  'com.hk', 'org.hk', 'edu.hk',
  'com.tw', 'org.tw',
  'com.au', 'net.au',
]);

/**
 * 提取主域名 / 根域名（Apex Domain）
 * 例如：chat.deepseek.com -> deepseek.com, m.bilibili.com -> bilibili.com
 */
export function extractApexDomain(hostname: string): string {
  if (!hostname) return '';
  const clean = hostname.replace(/^www\./, '').toLowerCase().trim();
  const parts = clean.split('.');
  if (parts.length <= 2) return clean;

  const lastTwo = parts.slice(-2).join('.');
  if (MULTI_PART_TLDS.has(lastTwo)) {
    if (parts.length >= 3) {
      return parts.slice(-3).join('.');
    }
    return clean;
  }

  return parts.slice(-2).join('.');
}

export function getFaviconUrl(rawUrl: string): string {
  const domain = extractDomain(rawUrl);
  if (!domain) return '';
  // Cloudflare 全球 CDN，不假报 200，覆盖率高
  return `https://icon.horse/icon/${encodeURIComponent(domain)}`;
}

/**
 * Favicon 候选：url 为目标地址，timeout 为该候选能容忍的最长等待时间。
 *
 * 为什么必须有 timeout：部分海外图标服务在受限网络下是「静默丢包」——
 * 请求既不返回也不报错，img 的 @error 永远不会触发，整条兜底链路会被
 * 永久卡死在第一个候选上，表现为图标位置一直空白。
 */
export interface FaviconCandidate {
  url: string;
  timeout: number;
}

/** 单个候选的默认等待上限（毫秒） */
const FAVICON_TIMEOUT_DEFAULT = 3500;
/** 受限网络下会静默丢包的服务，给更短的超时以减少无谓等待 */
const FAVICON_TIMEOUT_OVERSEAS = 1500;

/** 这些服务在受限网络下不会返回错误，只会挂起 */
const OVERSEAS_HOSTS = ['icons.duckduckgo.com', 'google.com'];

function makeCandidate(url: string): FaviconCandidate {
  const timeout = OVERSEAS_HOSTS.some((host) => url.includes(host))
    ? FAVICON_TIMEOUT_OVERSEAS
    : FAVICON_TIMEOUT_DEFAULT;
  return { url, timeout };
}

/**
 * 本会话内已解析成功的图标地址（domain -> url）。
 * 同一域名往往出现多张卡片，记下来可避免每张卡片都重走一遍失败链路。
 */
const resolvedFaviconCache = new Map<string, string>();

export function rememberFaviconResolution(domain: string, url: string): void {
  if (!domain || !url) return;
  if (!resolvedFaviconCache.has(domain)) {
    resolvedFaviconCache.set(domain, url);
  }
  // 落盘，让下次冷启动直接命中，不必重走兜底链路
  writeFaviconResolution(domain, url);
}

export function recallFaviconResolution(domain: string): string | null {
  const inMemory = resolvedFaviconCache.get(domain);
  if (inMemory) return inMemory;

  const persisted = readFaviconResolution(domain);
  if (persisted) {
    resolvedFaviconCache.set(domain, persisted);
    return persisted;
  }
  return null;
}

/**
 * 获取多级兜底 Favicon 候选地址列表。
 *
 * 候选数量直接决定首屏请求量：此前每个域名最多 9 个候选（子域 4 + 根域 4 +
 * Google），41 张卡片就是几百次请求，绝大多数是 404 或超时。现在收敛为
 * 「已解析结果 → Icon Horse → 源站 favicon.ico → Google S2（末位备用）」，
 * 典型情况 3 个请求即可命中，覆盖率仍由多级兜底保证。
 */
export function getFaviconCandidates(rawUrl: string, customIconUrl?: string | null): FaviconCandidate[] {
  const candidates: FaviconCandidate[] = [];

  const custom = customIconUrl && customIconUrl.trim() && !customIconUrl.endsWith('/favicon.ico')
    ? customIconUrl.trim()
    : '';

  // Tier 0: 用户自定义图标，优先级最高
  if (custom) {
    candidates.push({ url: custom, timeout: FAVICON_TIMEOUT_DEFAULT });
  }

  const domain = extractDomain(rawUrl);
  if (!domain) {
    return candidates;
  }

  // Tier 1: 已解析成功过（内存或本地缓存）直接置顶，用户显式指定图标时不参与
  if (!custom) {
    const remembered = recallFaviconResolution(domain);
    if (remembered) {
      candidates.push({ url: remembered, timeout: FAVICON_TIMEOUT_DEFAULT });
    }
  }

  // Tier 2: Icon Horse（Cloudflare 全球 CDN，真实 404，覆盖率高）
  candidates.push(makeCandidate(`https://icon.horse/icon/${encodeURIComponent(domain)}`));

  // Tier 3: 子域名优先；失败后穿透尝试根域名
  const apex = extractApexDomain(domain);
  if (apex && apex !== domain) {
    candidates.push(makeCandidate(`https://icon.horse/icon/${encodeURIComponent(apex)}`));
  }

  // Tier 4: 源站根目录直链
  candidates.push(makeCandidate(`https://${domain}/favicon.ico`));

  // Tier 5: Google S2（海外/代理环境备用，末位兜底）
  candidates.push(makeCandidate(`https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`));

  // 去重（保留首次出现的超时配置）
  const seen = new Set<string>();
  return candidates.filter((c) => {
    if (seen.has(c.url)) return false;
    seen.add(c.url);
    return true;
  });
}

export function getWebsiteIconUrl(website: { icon_url?: string | null; url: string }): string {
  if (
    website.icon_url &&
    website.icon_url.trim() &&
    !website.icon_url.endsWith('/favicon.ico')
  ) {
    return website.icon_url.trim();
  }
  return getFaviconUrl(website.url);
}

export function getFallbackFavicon(rawUrl: string): string {
  const domain = extractDomain(rawUrl);
  if (!domain) return '';
  return `https://icon.horse/icon/${encodeURIComponent(domain)}`;
}

export function suggestTitleFromUrl(rawUrl: string): string {
  const domain = extractDomain(rawUrl);
  if (!domain) return '';

  const knownMap: Record<string, string> = {
    'github.com': 'GitHub',
    'google.com': 'Google',
    'baidu.com': '百度',
    'bing.com': 'Bing',
    'chatgpt.com': 'ChatGPT',
    'claude.ai': 'Claude',
    'gemini.google.com': 'Gemini',
    'deepseek.com': 'DeepSeek',
    'v2ex.com': 'V2EX',
    'juejin.cn': '稀土掘金',
    'developer.mozilla.org': 'MDN Web Docs',
    'notion.so': 'Notion',
    'figma.com': 'Figma',
    'bilibili.com': '哔哩哔哩',
    'youtube.com': 'YouTube',
    'twitter.com': 'X (Twitter)',
    'x.com': 'X (Twitter)',
    'zhihu.com': '知乎',
    'stackoverflow.com': 'Stack Overflow',
    'npm.com': 'npm',
    'npmjs.com': 'npm',
    'tailwindcss.com': 'Tailwind CSS',
    'vuejs.org': 'Vue.js',
    'react.dev': 'React',
  };

  if (knownMap[domain]) return knownMap[domain];

  // Capitalize main segment: e.g. "gitlab.com" -> "Gitlab"
  const parts = domain.split('.');
  if (parts.length >= 2) {
    const main = parts[0] === 'mail' || parts[0] === 'app' ? parts[1] : parts[0];
    return main.charAt(0).toUpperCase() + main.slice(1);
  }
  return domain;
}

function cleanHtmlTitle(title: string): string {
  let t = title.trim();
  if (typeof document !== 'undefined') {
    try {
      const txt = document.createElement('textarea');
      txt.innerHTML = t;
      t = txt.value;
    } catch {}
  } else {
    t = t
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>');
  }
  return t.replace(/\s+/g, ' ').trim();
}

export interface WebsiteMetadata {
  title?: string;
  iconUrl?: string;
}

/**
 * 爬取网页标题与官方高清原生 Favicon 图标
 */
export async function crawlWebsiteMetadata(rawUrl: string): Promise<WebsiteMetadata> {
  const url = normalizeUrl(rawUrl);
  if (!url) return {};

  const result: WebsiteMetadata = {};

  // 1. 优先尝试 Microlink：结构化提取标题与官方高分 Logo / Icon
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const res = await fetch(`https://api.microlink.io/?url=${encodeURIComponent(url)}`, {
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (res.ok) {
      const json = await res.json();
      if (json.data) {
        if (json.data.title && typeof json.data.title === 'string') {
          result.title = cleanHtmlTitle(json.data.title);
        }
        const officialIcon = json.data.logo?.url || json.data.icon?.url;
        if (officialIcon && typeof officialIcon === 'string') {
          result.iconUrl = officialIcon;
        }
      }
    }
  } catch {}

  if (result.title && result.iconUrl) {
    return result;
  }

  // 2. 备用尝试 Allorigins 跨域抓取 HTML 源码，解析 <title> 与 <link rel="icon">
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const res = await fetch(`https://api.allorigins.win/get?url=${encodeURIComponent(url)}`, {
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (res.ok) {
      const data = await res.json();
      if (data && data.contents && typeof data.contents === 'string') {
        const html = data.contents;
        if (!result.title) {
          const match = html.match(/<title[^>]*>([^<]+)<\/title>/i);
          if (match && match[1]) {
            result.title = cleanHtmlTitle(match[1]);
          }
        }
        if (!result.iconUrl) {
          const iconMatch =
            html.match(/<link[^>]+rel=["'](?:shortcut )?(?:icon|apple-touch-icon)["'][^>]+href=["']([^"']+)["']/i) ||
            html.match(/<link[^>]+href=["']([^"']+)["'][^>]+rel=["'](?:shortcut )?(?:icon|apple-touch-icon)["']/i);
          if (iconMatch && iconMatch[1]) {
            try {
              result.iconUrl = new URL(iconMatch[1], url).href;
            } catch {
              result.iconUrl = iconMatch[1];
            }
          }
        }
      }
    }
  } catch {}

  // 3. 兜底根据域名生成建议标题
  if (!result.title) {
    result.title = suggestTitleFromUrl(url);
  }

  return result;
}

/**
 * 保持向后兼容：抓取网站真实标题
 */
export async function crawlWebsiteTitle(rawUrl: string): Promise<string> {
  const meta = await crawlWebsiteMetadata(rawUrl);
  return meta.title || suggestTitleFromUrl(rawUrl);
}

export * from './iconGenerator';
