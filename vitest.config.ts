import { resolve } from 'path'
import { configDefaults, defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    // Kiểm thử lõi chạy với ấn bản eGovAI (lời nhắc, thương hiệu) — app gốc của lõi.
    alias: { '@ehub/edition': resolve(__dirname, 'apps/egovai/src/edition.ts') }
  },
  test: {
    include: ['packages/*/tests/**/*.test.ts', 'apps/*/tests/**/*.test.ts'],
    exclude: [...configDefaults.exclude, '.claude/**', '**/out/**']
  }
})
