/**
 * Công cụ tạo phiên Google cho quản trị viên eHub ID. Chạy trên máy quản trị viên; trang quản trị
 * gọi vào đây khi bấm "Thêm tài khoản Google".
 */
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import {
  checkAgyStatus,
  getAgyBinaryPath,
  GoogleOAuthManager,
} from '../../../packages/core/src/main/services/agent/agyBinary';
import { normalizeServerUrl } from '../../../packages/core/src/main/services/ehubid/ehubIdService';
import { windowsCredentialStore } from '../../../packages/core/src/main/services/ehubid/winCredential';
import { enroll } from './enroll';
import { createAgentServer, type Ask } from './server';

const PORT = 47832;
/**
 * Địa chỉ máy chủ và trang quản trị, ưu tiên theo thứ tự: tham số dòng lệnh (--server, --admin-origin),
 * biến môi trường (EHUB_SERVER, EHUB_ADMIN_ORIGIN), file ehubid-admin-tool.json cạnh công cụ, rồi mặc định local.
 */
const argValue = (name: string): string | undefined =>
  process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);

const fileConfig = ((): { server?: string; adminOrigin?: string } => {
  const path = join(dirname(process.execPath.endsWith('node.exe') ? process.argv[1] ?? '' : process.execPath), 'ehubid-admin-tool.json');
  try {
    return existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as object) : {};
  } catch {
    return {};
  }
})();

const serverUrl = normalizeServerUrl(
  argValue('server') ?? process.env.EHUB_SERVER ?? fileConfig.server ?? 'http://localhost:3010',
);
const adminOrigin = new URL(
  argValue('admin-origin') ??
    process.env.EHUB_ADMIN_ORIGIN ??
    fileConfig.adminOrigin ??
    'http://localhost:5173',
).origin;

const openBrowser = (url: string): void => {
  // Không qua cmd.exe: URL có ký tự & và đến từ đầu ra của agy.
  if (url.startsWith('https://')) spawn('rundll32', ['url.dll,FileProtocolHandler', url]);
};

/** Mở giao diện của chính công cụ (đăng nhập, dán mã, xác nhận) trong trình duyệt mặc định. */
const openOwnUi = (): void => {
  spawn('rundll32', ['url.dll,FileProtocolHandler', `http://127.0.0.1:${PORT}/`]);
};

async function signIn(ask: Ask): Promise<string | undefined> {
  const binary = await getAgyBinaryPath();
  if (!binary) throw new Error('Máy này chưa có lõi AI agy. Cài eGovAI hoặc agy trước.');
  const oauth = new GoogleOAuthManager();
  const prompt = new AbortController();
  let asking = false;
  try {
    return await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Quá thời gian đăng nhập Google.')), 360_000);
      oauth.start(
        binary,
        (event) => {
          console.log(event.message);
          if (event.stage === 'needs_input' && !asking) {
            asking = true;
            console.log('Dán mã đó vào cửa sổ "Tạo phiên Google".');
            void ask('code', prompt.signal)
              .then((code) => oauth.submitInput(code))
              .catch(() => {});
          }
          if (event.stage === 'success') {
            clearTimeout(timer);
            resolve(event.email);
          }
          if (event.stage === 'error') {
            clearTimeout(timer);
            reject(new Error(event.message));
          }
        },
        openBrowser,
      );
    });
  } finally {
    prompt.abort();
    oauth.cancel();
  }
}

async function upload(ticket: string, credential: string): Promise<string> {
  const response = await fetch(`${serverUrl}/api/v1/agy/enroll`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ticket, credential }),
    signal: AbortSignal.timeout(15_000),
  });
  const body = (await response.json().catch(() => null)) as {
    data?: { email: string };
    error?: { message?: string };
  } | null;
  if (!response.ok || !body?.data) {
    throw new Error(body?.error?.message ?? `eHub ID trả lỗi HTTP ${response.status}.`);
  }
  return body.data.email;
}

createAgentServer({
  adminOrigin,
  run: async (email, ticket, ask) => {
    console.log(`\nThêm tài khoản ${email}. Đăng nhập trên trình duyệt vừa mở.`);
    openOwnUi();
    const saved = await enroll(
      {
        credentials: windowsCredentialStore(),
        // agy 1.6.x: phiên từ `agy login` nằm ở mục 'unified' và làm `agy acp --login` từ chối đăng nhập mới.
        others: [
          windowsCredentialStore({ target: 'gemini:antigravity-unified', user: 'antigravity-unified' }),
        ],
        signIn: () => signIn(ask),
        verify: async () => (await checkAgyStatus()).authenticated,
        confirm: async () => (await ask('confirm')) === 'yes',
        upload,
      },
      email,
      ticket,
    );
    console.log(`Đã lưu ${saved} lên eHub ID.`);
    return saved;
  },
}).listen(PORT, '127.0.0.1', () => {
  console.log(`Công cụ tạo phiên đang chờ tại http://127.0.0.1:${PORT}`);
  console.log(`Máy chủ eHub ID: ${serverUrl} — trang quản trị: ${adminOrigin}`);
});
