import type { IncomingMessage, ServerResponse } from 'node:http';

import { createServer } from '../src/app/server.js';
import { ensureInfrastructure } from '../src/app/bootstrap.js';

const app = createServer();

/** Điểm vào cho Vercel Function: khởi tạo hạ tầng lười ở request đầu của mỗi instance. */
export default async function handler(
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  try {
    await ensureInfrastructure();
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    process.stdout.write(`Infrastructure init failed: ${message}\n`);
    response.statusCode = 503;
    response.setHeader('content-type', 'application/json');
    response.end(
      JSON.stringify({
        error: { code: 'SERVICE_UNAVAILABLE', message: 'Service is starting up.' },
      }),
    );
    return;
  }

  app(request, response);
}
