import { describe, expect, it } from 'vitest';
import {
  extractApexDomain,
  extractDomain,
  getFaviconCandidates,
  getFallbackFavicon,
  getWebsiteIconUrl,
  normalizeUrl,
  suggestTitleFromUrl,
} from './index';

describe('normalizeUrl', () => {
  it('缺少协议时补 https', () => {
    expect(normalizeUrl('example.com')).toBe('https://example.com');
    expect(normalizeUrl('  example.com/path ')).toBe('https://example.com/path');
  });

  it('保留已有协议且不重复添加', () => {
    expect(normalizeUrl('http://example.com')).toBe('http://example.com');
    expect(normalizeUrl('https://example.com')).toBe('https://example.com');
  });

  it('空输入返回空串', () => {
    expect(normalizeUrl('   ')).toBe('');
  });
});

describe('extractDomain', () => {
  it('去掉 www 与路径', () => {
    expect(extractDomain('https://www.github.com/foo/bar')).toBe('github.com');
    expect(extractDomain('github.com')).toBe('github.com');
  });

  it('无法解析时原样返回输入', () => {
    expect(extractDomain('')).toBe('');
  });
});

describe('extractApexDomain', () => {
  it('多级子域回退到根域', () => {
    expect(extractApexDomain('chat.deepseek.com')).toBe('deepseek.com');
    expect(extractApexDomain('m.bilibili.com')).toBe('bilibili.com');
  });

  it('识别常见的多段后缀', () => {
    expect(extractApexDomain('www.bbc.co.uk')).toBe('bbc.co.uk');
    expect(extractApexDomain('news.sina.com.cn')).toBe('sina.com.cn');
  });

  it('本身就是根域时保持不变', () => {
    expect(extractApexDomain('example.com')).toBe('example.com');
    expect(extractApexDomain('localhost')).toBe('localhost');
  });
});

describe('getFaviconCandidates', () => {
  it('候选数量保持精简（每个候选都是一次真实请求）', () => {
    const candidates = getFaviconCandidates('https://chat.deepseek.com/foo');
    expect(candidates).toHaveLength(4);
    expect(candidates.map((c) => c.url)).toEqual([
      'https://icon.horse/icon/chat.deepseek.com',
      'https://icon.horse/icon/deepseek.com',
      'https://chat.deepseek.com/favicon.ico',
      'https://www.google.com/s2/favicons?domain=chat.deepseek.com&sz=128',
    ]);
  });

  it('用户自定义图标优先级最高', () => {
    const candidates = getFaviconCandidates('https://example.com', 'https://cdn.example.com/icon.png');
    expect(candidates[0]?.url).toBe('https://cdn.example.com/icon.png');
  });

  it('自定义图标为 /favicon.ico 时视为未填写', () => {
    const candidates = getFaviconCandidates('https://example.com', 'https://example.com/favicon.ico');
    expect(candidates[0]?.url).not.toBe('https://example.com/favicon.ico');
  });

  it('无法解析域名时只返回自定义图标', () => {
    expect(getFaviconCandidates('', 'https://cdn.example.com/icon.png')).toHaveLength(1);
    expect(getFaviconCandidates('')).toHaveLength(0);
  });
});

describe('getFallbackFavicon / getWebsiteIconUrl', () => {
  it('兜底走 icon.horse', () => {
    expect(getFallbackFavicon('https://www.example.com/a')).toBe(
      'https://icon.horse/icon/example.com'
    );
  });

  it('自定义图标优先，否则回退到 favicon 服务', () => {
    expect(getWebsiteIconUrl({ url: 'https://example.com', icon_url: 'https://cdn.x/icon.png' })).toBe(
      'https://cdn.x/icon.png'
    );
    expect(getWebsiteIconUrl({ url: 'https://example.com', icon_url: '' })).toBe(
      'https://icon.horse/icon/example.com'
    );
  });
});

describe('suggestTitleFromUrl', () => {
  it('命中内置映射', () => {
    expect(suggestTitleFromUrl('https://github.com/foo/bar')).toBe('GitHub');
    expect(suggestTitleFromUrl('https://www.bilibili.com')).toBe('哔哩哔哩');
  });

  it('未命中时按主域名首字母大写', () => {
    expect(suggestTitleFromUrl('https://foo.dev')).toBe('Foo');
  });
});
