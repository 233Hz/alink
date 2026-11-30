import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';

// https://vite.dev/config/
export default defineConfig(({ command, isPreview }) => ({
  // GitHub Pages 部署在 /alink/ 子路径；dev 与 preview 分别按各自场景取 base，
  // 不再依赖 process.env.NODE_ENV（它可能被 --mode 等参数改变）。
  base: command === 'build' || isPreview ? '/alink/' : '/',
  plugins: [vue()],
  build: {
    rollupOptions: {
      output: {
        // 把体积大且更新频率低的依赖拆成独立 chunk，利用长期缓存
        manualChunks(id) {
          const path = id.replace(/\\/g, '/');
          if (!path.includes('node_modules')) return;
          if (path.includes('@supabase')) return 'supabase';
          if (path.includes('sortablejs')) return 'sortable';
          if (path.includes('/vue/') || path.includes('/pinia/') || path.includes('@vue/')) {
            return 'vue';
          }
          return;
        },
      },
    },
  },
}));
