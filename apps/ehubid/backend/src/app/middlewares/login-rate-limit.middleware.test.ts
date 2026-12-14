import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Request, Response } from 'express';

import { createLoginRateLimit } from './login-rate-limit.middleware.js';

test('blocks after repeated failures, resets on success and after the window', () => {
  let time = 0;
  const limit = createLoginRateLimit(2, () => time);
  const attempt = (status: number): boolean => {
    let allowed = false;
    let finish: (() => void) | undefined;
    const response = {
      statusCode: status,
      setHeader: () => undefined,
      on: (_event: string, listener: () => void) => (finish = listener),
    } as unknown as Response;
    limit({ ip: '1', body: { email: 'A@x' } } as Request, response, (error?: unknown) => {
      allowed = error === undefined;
    });
    finish?.();
    return allowed;
  };

  assert.equal(attempt(401), true);
  assert.equal(attempt(200), true);
  assert.equal(attempt(401), true);
  assert.equal(attempt(401), true);
  assert.equal(attempt(200), false);
  time += 15 * 60 * 1000;
  assert.equal(attempt(200), true);
});
