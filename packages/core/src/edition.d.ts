// Mỗi app trỏ bí danh `@ehub/edition` tới `src/edition.ts` của nó (electron.vite.config.ts,
// vitest.config.ts). Khai báo này cho phép kiểm tra kiểu lõi mà không gắn với app nào.
declare module '@ehub/edition' {
  import type { Edition } from '@ehub/shared/edition'
  const edition: Edition
  export default edition
}
