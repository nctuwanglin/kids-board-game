import { configDefaults, defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: null,
      manifest: {
        name: '棋棋森林：幼兒棋藝遊戲',
        short_name: '棋棋森林',
        description: '陪 3–5 歲孩子在森林故事裡認識多種棋。',
        lang: 'zh-TW',
        start_url: '/',
        display: 'standalone',
        theme_color: '#35563c',
        background_color: '#fff8dc',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,webp,svg,woff2,mp3}'],
        navigateFallback: '/index.html',
        globIgnores: ['sw-takeover.js'],
        importScripts: ['/sw-takeover.js'],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./tests/setup.ts'],
    exclude: [...configDefaults.exclude, 'tests/e2e/**'],
    maxWorkers: 1,
  },
});
