import { describe, expect, it } from 'vitest';
import type { Category, Website } from '../types';
import { findMatchingCategories, findMatchingWebsites } from './searchSuggestions';

function site(partial: Partial<Website> & { id: string }): Website {
  return {
    user_id: 'u1',
    category_id: null,
    title: '',
    url: '',
    description: '',
    icon_url: '',
    order_index: 0,
    created_at: '',
    updated_at: '',
    ...partial,
  };
}

function category(id: string, name: string): Category {
  return {
    id,
    user_id: 'u1',
    name,
    icon: 'Folder',
    order_index: 0,
    created_at: '',
    updated_at: '',
  };
}

const categories = [category('c1', '开发工具'), category('c2', 'AI 与设计')];

const websites = [
  site({ id: 'w1', title: 'GitHub', url: 'https://github.com', category_id: 'c1' }),
  site({ id: 'w2', title: 'GitLab CI', url: 'https://gitlab.com', category_id: 'c1' }),
  site({ id: 'w3', title: '某站点', url: 'https://example.com/github', description: 'github 镜像' }),
  site({ id: 'w4', title: 'Figma', url: 'https://figma.com', category_id: 'c2' }),
];

describe('findMatchingWebsites', () => {
  it('按匹配度排序：完全匹配 > 前缀 > 包含 > URL > 描述', () => {
    const result = findMatchingWebsites('github', websites, categories);
    expect(result.map((r) => r.id)).toEqual(['w1', 'w3']);
  });

  it('尊重 limit 参数', () => {
    const result = findMatchingWebsites('git', websites, categories, 1);
    expect(result).toHaveLength(1);
    expect(result[0]?.id).toBe('w1');
  });

  it('带上分类名称，未分类显示为未分类', () => {
    const result = findMatchingWebsites('git', websites, categories);
    expect(result.find((r) => r.id === 'w1')?.categoryName).toBe('开发工具');
    expect(result.find((r) => r.id === 'w3')?.categoryName).toBe('未分类');
  });

  it('空查询返回空数组', () => {
    expect(findMatchingWebsites('   ', websites, categories)).toEqual([]);
  });
});

describe('findMatchingCategories', () => {
  it('按名称包含匹配，并统计各分类下的网址数', () => {
    const result = findMatchingCategories('开发', categories, websites);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ id: 'c1', name: '开发工具', count: 2 });
  });

  it('默认最多返回 2 个分类', () => {
    const many = [category('c1', '设计'), category('c2', '设计系统'), category('c3', '设计规范')];
    expect(findMatchingCategories('设计', many, websites)).toHaveLength(2);
  });
});
