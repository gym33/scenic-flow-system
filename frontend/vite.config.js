import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

// 开发模式：前端 5173，/api 代理到后端 3000
// 生产模式：由后端托管 dist，单端口同源
export default defineConfig({
  plugins: [vue()],
  server: {
    host: 'localhost',
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    chunkSizeWarningLimit: 1500,
  },
});
