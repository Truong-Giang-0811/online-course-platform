import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { fileURLToPath, URL } from 'node:url'

export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },

  plugins: [react(), tailwindcss()],

  server: {
    proxy: {
      '/api': 'http://127.0.0.1:5001',

      '/socket.io': {
        target: 'http://127.0.0.1:5001',
        ws: true,
        changeOrigin: true,
      },
    },
  },

  // Cho phép truy cập qua Cloudflare Tunnel (Quick Tunnel và tên miền riêng); preview dùng lại proxy ở trên.
  preview: {
    allowedHosts: ['.trycloudflare.com', '.vutruonggiang08.id.vn'],
  },

  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.js',
  },
})