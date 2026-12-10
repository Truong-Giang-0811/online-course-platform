import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { fileURLToPath, URL } from 'node:url'

// Giữ nguyên proxy API và cấu hình Vitest hiện tại.
export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      '/api': 'http://localhost:5001',
    },
  },
  // Cho phép truy cập qua Cloudflare Tunnel (Quick Tunnel và tên miền riêng); preview dùng lại proxy /api ở trên.
  preview: {
    allowedHosts: ['.trycloudflare.com', '.vutruonggiang08.id.vn'],
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.js',
  },
})
