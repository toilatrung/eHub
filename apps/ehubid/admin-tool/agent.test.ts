import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AddressInfo } from 'node:net';

import { enroll, type EnrollDeps } from './enroll';
import { createAgentServer } from './server';

const setup = (overrides: Partial<EnrollDeps> = {}) => {
  let blob: string | null = 'CU';
  const uploaded: string[] = [];
  const deps: EnrollDeps = {
    credentials: {
      read: async () => blob,
      write: async (value) => void (blob = value),
      delete: async () => void (blob = null),
    },
    signIn: async () => {
      assert.equal(blob, null);
      blob = 'MOI';
      return 'G@x';
    },
    verify: async () => true,
    confirm: async () => true,
    upload: async (_ticket, credential) => {
      uploaded.push(credential);
      return 'g@x';
    },
    ...overrides,
  };
  return { deps, uploaded, blob: () => blob };
};

test('uploads the new session and restores the previous one', async () => {
  const t = setup();
  assert.equal(await enroll(t.deps, 'g@x', 'ticket'), 'g@x');
  assert.deepEqual(t.uploaded, ['MOI']);
  assert.equal(t.blob(), 'CU');
});

test('uploads nothing on wrong email, failed check or refused confirmation', async () => {
  for (const overrides of [{}, { verify: async () => false }, { confirm: async () => false }]) {
    const t = setup(overrides);
    const email = Object.keys(overrides).length === 0 ? 'khac@x' : 'g@x';
    await assert.rejects(enroll(t.deps, email, 'ticket'));
    assert.deepEqual(t.uploaded, []);
    assert.equal(t.blob(), 'CU');
  }
});

test('only the admin origin may start an enrollment', async () => {
  let runs = 0;
  const server = createAgentServer({
    adminOrigin: 'http://admin.test',
    run: async (email) => {
      runs += 1;
      return email;
    },
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/enroll`;
  const post = (origin: string) =>
    fetch(url, {
      method: 'POST',
      headers: { Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'g@x', ticket: 't' }),
    });
  assert.equal((await post('http://evil.test')).status, 403);
  assert.equal((await post('http://admin.test')).status, 201);
  assert.equal(runs, 1);
  server.close();
});

test('the admin page answers what the tool is waiting for', async () => {
  const server = createAgentServer({
    adminOrigin: 'http://admin.test',
    run: async (_email, _ticket, ask) => ask('code'),
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const headers = { Origin: 'http://admin.test', 'Content-Type': 'application/json' };
  const post = (path: string, body: object) =>
    fetch(base + path, { method: 'POST', headers, body: JSON.stringify(body) });
  const step = async () =>
    ((await (await fetch(`${base}/status`, { headers })).json()) as { step: string | null }).step;

  const enrolled = post('/enroll', { email: 'g@x', ticket: 't' });
  while ((await step()) !== 'code') await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal((await post('/input', { value: 'ma-so' })).status, 200);
  assert.deepEqual(await (await enrolled).json(), { email: 'ma-so' });
  assert.equal((await post('/input', { value: 'x' })).status, 409);
  server.close();
});
