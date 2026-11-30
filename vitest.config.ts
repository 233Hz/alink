import { defineConfig } from 'vitest/config';

/**
 * 单元测试只覆盖纯逻辑（URL/图标/搜索/排序工具、nav store 的写入与回滚），
 * 不需要 jsdom，跑在 node 环境里最快。
 */
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.spec.ts'],
    reporters: 'default',
  },
});
