import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'

// Trang quản trị là ứng dụng riêng (admin.html); máy chủ dev cần trỏ /admin/* về đúng trang.
const adminPages: Plugin = {
  name: 'admin-pages',
  configureServer(server) {
    server.middlewares.use((request, _response, next) => {
      if (/^\/admin(\/|\?|$)/.test(request.url ?? '')) request.url = '/admin.html'
      next()
    })
  },
}

const page = (name: string) => fileURLToPath(new URL(name, import.meta.url))

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), adminPages],
  build: { rollupOptions: { input: [page('index.html'), page('admin.html')] } },
})
