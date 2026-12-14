import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { test } from 'node:test';

import { openCredential, sealCredential } from './credential-cipher.js';

test('credential round-trips and is bound to its account', () => {
  const key = randomBytes(32);
  const sealed = sealCredential('secret-blob', 'a@example.com', key);

  assert.ok(!sealed.includes('secret-blob'));
  assert.equal(openCredential(sealed, 'a@example.com', key), 'secret-blob');
  assert.throws(() => openCredential(sealed, 'b@example.com', key));
  assert.throws(() => openCredential(sealed, 'a@example.com', randomBytes(32)));
});
