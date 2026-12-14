/**
 * Công cụ tạo phiên Google cho quản trị viên eHub ID. Chạy trên máy quản trị viên; trang quản trị
 * gọi vào đây khi bấm "Thêm tài khoản Google".
 */
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline/promises';

import {
  checkAgyStatus,
  getAgyBinaryPath,
  GoogleOAuthManager,
} from '../../../packages/core/src/main/services/agent/agyBinary';
import { normalizeServerUrl } from '../../../packages/core/src/main/services/ehubid/ehubIdService';
import { windowsCredentialStore } from '../../../packages/core/src/main/services/ehubid/winCredential';
import { enroll } from './enroll';
import { createAgentServer } from './server';

const PORT = 47832;
const serverUrl = normalizeServerUrl(process.env.EHUB_SERVER ?? 'http://localhost:3010');
const adminOrigin = new URL(process.env.EHUB_ADMIN_ORIGIN ?? 'http://localhost:5173').origin;

const console_ = createInterface({ input: process.stdin, output: process.stdout });
const ask = (question: string, signal?: AbortSignal): Promise<string> =>
  console_.question(question, { signal: signal ?? AbortSignal.timeout(180_000) });

const openBrowser = (url: string): void => {
  // Không qua cmd.exe: URL có ký tự & và đến từ đầu ra của agy.
  if (url.startsWith('https://')) spawn('rundll32', ['url.dll,FileProtocolHandler', url]);
};

async function signIn(): Promise<string | undefined> {
  const binary = await getAgyBinaryPath();
  if (!binary) throw new Error('Máy này chưa có lõi AI agy. Cài eGovAI hoặc agy trước.');
  const oauth = new GoogleOAuthManager();
  const prompt = new AbortController();
  try {
    return await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Quá thời gian đăng nhập Google.')), 240_000);
      oauth.start(
        binary,
        (event) => {
          console.log(event.message);
          if (event.stage === 'needs_input') {
            void ask('Dán mã xác thực: ', prompt.signal)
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
  run: async (email, ticket) => {
    console.log(`\nThêm tài khoản ${email}. Đăng nhập trên trình duyệt vừa mở.`);
    const saved = await enroll(
      {
        credentials: windowsCredentialStore(),
        signIn,
        verify: async () => (await checkAgyStatus()).authenticated,
        confirm: async (question) => /^c/iu.test((await ask(`${question} (c/K) `)).trim()),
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
