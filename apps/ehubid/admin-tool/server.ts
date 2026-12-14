import { createServer, type IncomingMessage, type Server } from 'node:http';

/** Việc công cụ đang chờ quản trị viên làm trên trang quản trị. */
export type Step = 'code' | 'confirm';
export type Ask = (step: Step, signal?: AbortSignal) => Promise<string>;

export interface AgentOptions {
  /** Địa chỉ trang quản trị eHub ID; chỉ trang này được gọi công cụ. */
  adminOrigin: string;
  run: (email: string, ticket: string, ask: Ask) => Promise<string>;
}

interface Body {
  email?: unknown;
  ticket?: unknown;
  value?: unknown;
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
  let busy = false;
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
    const reply = (status: number, body: unknown): void => {
      response.writeHead(status, {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
        'Access-Control-Allow-Origin': adminOrigin,
        Vary: 'Origin',
      });
      response.end(JSON.stringify(body));
    };

    // Trang web lạ (kể cả qua DNS rebinding) không được mở đăng nhập Google trên máy này.
    const address = server.address();
    const port = typeof address === 'object' && address ? address.port : 0;
    if (request.headers.host !== `127.0.0.1:${port}` || request.headers.origin !== adminOrigin) {
      return reply(403, { error: 'Nguồn gọi không được phép.' });
    }
    if (request.method === 'OPTIONS') {
      response.writeHead(204, {
        'Access-Control-Allow-Origin': adminOrigin,
        'Access-Control-Allow-Methods': 'GET, POST',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Allow-Private-Network': 'true',
      });
      return response.end();
    }
    const route = `${request.method} ${request.url}`;
    if (route === 'GET /health') return reply(200, { ok: true });
    if (route === 'GET /status') return reply(200, { step: pending?.step ?? null });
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
      if (busy) return reply(409, { error: 'Đang thêm một tài khoản khác.' });
      busy = true;
      try {
        reply(201, { email: await run(email, ticket, ask) });
      } finally {
        busy = false;
        pending = null;
      }
    } catch (error) {
      reply(400, { error: error instanceof Error ? error.message : String(error) });
    }
  });
  return server;
}
