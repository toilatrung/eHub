/**
 * Đóng gói công cụ tạo phiên thành một file .exe chạy độc lập (không cần repo, backend hay Node).
 * Chạy: node build.mjs [--server=https://api] [--admin-origin=https://web]  (cần Node 24+ và esbuild của backend)
 * Kết quả: dist/ehubid-admin-tool.exe và dist/ehubid-admin-tool.json (địa chỉ máy chủ, sửa được).
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(resolve(here, '../backend/package.json'));
const esbuild = require('esbuild');
const arg = (name, fallback) =>
  process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;

const dist = resolve(here, 'dist');
rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

await esbuild.build({
  entryPoints: [resolve(here, 'main.ts')],
  outfile: resolve(dist, 'tool.cjs'),
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node24',
  tsconfig: resolve(here, 'tsconfig.json'),
  define: { __UI_HTML__: JSON.stringify(readFileSync(resolve(here, 'ui.html'), 'utf8')) },
  logLevel: 'warning',
});

writeFileSync(
  resolve(dist, 'sea-config.json'),
  JSON.stringify({ main: 'tool.cjs', output: 'tool.blob', disableExperimentalSEAWarning: true }),
);
const exe = resolve(dist, 'ehubid-admin-tool.exe');
copyFileSync(process.execPath, exe);
execFileSync(process.execPath, ['--experimental-sea-config', 'sea-config.json'], { cwd: dist, stdio: 'inherit' });
// Chèn blob vào bản sao node.exe (cách chính thức trong tài liệu Node: postject).
execFileSync(
  process.platform === 'win32' ? 'npx.cmd' : 'npx',
  ['--yes', 'postject@1.0.0-alpha.6', 'ehubid-admin-tool.exe', 'NODE_SEA_BLOB', 'tool.blob',
   '--sentinel-fuse', 'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2'],
  { cwd: dist, stdio: 'inherit', shell: process.platform === 'win32' },
);
writeFileSync(
  resolve(dist, 'ehubid-admin-tool.json'),
  JSON.stringify(
    {
      server: arg('server', 'https://ehubid-api.vercel.app'),
      adminOrigin: arg('admin-origin', 'https://ehubid-web.vercel.app'),
    },
    null,
    2,
  ) + '\n',
);
console.log('Xong:', exe);
