import { resolve } from 'path'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import corePkg from '../../packages/core/package.json'
import officePkg from '../../packages/eoffice/package.json'

// Các gói workspace (@ehub/*) là mã nguồn TypeScript → luôn đóng gói vào bản build.
// unified/remark là ESM-only → đóng gói luôn thay vì require() trong bản CJS.
const BUNDLED = ['@ehub/core', '@ehub/eoffice', '@ehub/shared', 'unified', 'remark-parse', 'remark-gfm']
// Thư viện chạy của lõi được cài vào resources/app/node_modules khi đóng gói → để ngoài.
const RUNTIME = Object.keys({ ...corePkg.dependencies, ...officePkg.dependencies }).filter(
  (d) => !BUNDLED.includes(d)
)
const alias = { '@ehub/edition': resolve(__dirname, 'src/edition.ts') }

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin({ include: RUNTIME, exclude: BUNDLED })],
    resolve: { alias }
  },
  preload: {
    plugins: [externalizeDepsPlugin({ include: RUNTIME, exclude: BUNDLED })],
    resolve: { alias }
  },
  renderer: {
    resolve: { alias },
    plugins: [react(), tailwindcss()]
  }
})
