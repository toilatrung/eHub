import { readFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import { join } from 'node:path';

declare const __UI_HTML__: string | undefined;

/** Việc công cụ đang chờ quản trị viên làm trên giao diện của chính nó. */
export type Step = 'code' | 'confirm';
export type Ask = (step: Step, signal?: AbortSignal) => Promise<string>;

export interface AgentOptions {
  /** Địa chỉ trang quản trị trên máy chủ; chỉ trang này được yêu cầu thêm tài khoản. */
  adminOrigin: string;
  run: (email: string, ticket: string, ask: Ask) => Promise<string>;
}

interface Body {
  email?: unknown;
  ticket?: unknown;
  value?: unknown;
}

interface Job {
  email: string | null;
  phase: 'idle' | 'running' | 'done' | 'error';
  message: string;
}

async function readJson(request: IncomingMessage): Promise<Body> {
  let body = '';
  for await (const chunk of request) {
    body += String(chunk);
    if (body.length > 4000) throw new Error('Yêu cầu quá lớn.');
  }
  return JSON.parse(body) as Body;
}

export function createAgentServer({ adminOrigin, run }: AgentOptions): Server {
  // Bản đóng gói nhúng sẵn giao diện (xem build.mjs); khi chạy từ mã nguồn thì đọc file bên cạnh.
  const page =
    typeof __UI_HTML__ === 'string' ? Buffer.from(__UI_HTML__) : readFileSync(join(__dirname, 'ui.html'));
  let job: Job = { email: null, phase: 'idle', message: '' };
  let pending: { step: Step; answer: (value: string) => void } | null = null;

  const ask: Ask = (step, signal) =>
    new Promise((resolve, reject) => {
      const limit = AbortSignal.timeout(300_000);
      const stop = signal ? AbortSignal.any([signal, limit]) : limit;
      const entry = {
        step,
        answer: (value: string) => {
          pending = null;
          resolve(value);
        },
      };
      pending = entry;
      stop.addEventListener('abort', () => {
        if (pending === entry) pending = null;
        reject(new Error('Hết thời gian chờ quản trị viên.'));
      });
    });

  const server = createServer(async (request, response) => {
    const address = server.address();
    const port = typeof address === 'object' && address ? address.port : 0;
    const self = `http://127.0.0.1:${port}`;
    const origin = request.headers.origin;
    const route = `${request.method} ${request.url}`;
    // Trang máy chủ chỉ được xin thêm tài khoản; dán mã và xác nhận chỉ làm trên giao diện ở máy này.
    const remote = request.url === '/health' || request.url === '/enroll';
    const allowed = remote
      ? origin === adminOrigin
      : origin === self || (origin === undefined && request.method === 'GET');

    const reply = (status: number, body: unknown): void => {
      response.writeHead(status, {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
        ...(remote ? { 'Access-Control-Allow-Origin': adminOrigin, Vary: 'Origin' } : {}),
      });
      response.end(JSON.stringify(body));
    };

    // Host sai nghĩa là DNS rebinding.
    if (request.headers.host !== `127.0.0.1:${port}` || !allowed) {
      return reply(403, { error: 'Nguồn gọi không được phép.' });
    }
    if (request.method === 'OPTIONS' && remote) {
      response.writeHead(204, {
        'Access-Control-Allow-Origin': adminOrigin,
        'Access-Control-Allow-Methods': 'GET, POST',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Allow-Private-Network': 'true',
      });
      return response.end();
    }
    if (route === 'GET /') {
      response.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        // Không cho trang khác nhúng để lừa bấm nút xác nhận.
        'Content-Security-Policy':
          "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; frame-ancestors 'none'",
      });
      return response.end(page);
    }
    if (route === 'GET /health') return reply(200, { ok: true });
    if (route === 'GET /status') return reply(200, { ...job, step: pending?.step ?? null });
    if (route !== 'POST /enroll' && route !== 'POST /input') {
      return reply(404, { error: 'Không có đường dẫn này.' });
    }

    try {
      const body = await readJson(request);
      if (route === 'POST /input') {
        if (!pending) return reply(409, { error: 'Công cụ không còn chờ nhập.' });
        if (typeof body.value !== 'string') return reply(400, { error: 'Thiếu nội dung.' });
        pending.answer(body.value);
        return reply(200, { ok: true });
      }

      const { email, ticket } = body;
      if (typeof email !== 'string' || typeof ticket !== 'string') {
        return reply(400, { error: 'Thiếu email hoặc vé.' });
      }
      if (job.phase === 'running') return reply(409, { error: 'Đang thêm một tài khoản khác.' });
      job = { email, phase: 'running', message: '' };
      try {
        const saved = await run(email, ticket, ask);
        job = { email: saved, phase: 'done', message: '' };
        reply(201, { email: saved });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        job = { email, phase: 'error', message };
        reply(400, { error: message });
      } finally {
        pending = null;
      }
    } catch (error) {
      reply(400, { error: error instanceof Error ? error.message : String(error) });
    }
  });
  return server;
}
