import { createServer, type IncomingMessage, type Server } from 'node:http';

export interface AgentOptions {
  /** Địa chỉ trang quản trị eHub ID; chỉ trang này được gọi công cụ. */
  adminOrigin: string;
  run: (email: string, ticket: string) => Promise<string>;
}

async function readJson(request: IncomingMessage): Promise<{ email?: unknown; ticket?: unknown }> {
  let body = '';
  for await (const chunk of request) {
    body += String(chunk);
    if (body.length > 2000) throw new Error('Yêu cầu quá lớn.');
  }
  return JSON.parse(body) as { email?: unknown; ticket?: unknown };
}

export function createAgentServer({ adminOrigin, run }: AgentOptions): Server {
  let busy = false;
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
    if (request.method === 'GET' && request.url === '/health') return reply(200, { ok: true });
    if (request.method !== 'POST' || request.url !== '/enroll') {
      return reply(404, { error: 'Không có đường dẫn này.' });
    }
    if (busy) return reply(409, { error: 'Đang thêm một tài khoản khác.' });

    busy = true;
    try {
      const { email, ticket } = await readJson(request);
      if (typeof email !== 'string' || typeof ticket !== 'string') {
        return reply(400, { error: 'Thiếu email hoặc vé.' });
      }
      reply(201, { email: await run(email, ticket) });
    } catch (error) {
      reply(400, { error: error instanceof Error ? error.message : String(error) });
    } finally {
      busy = false;
    }
  });
  return server;
}
