import assert from 'node:assert/strict';
import test from 'node:test';

import { createDiscoveryMetadata } from './oidc.controller.js';

test('discovery advertises the groups scope and claim', () => {
  const metadata = createDiscoveryMetadata();

  assert.equal(metadata.scopes_supported.includes('groups'), true);
  assert.equal(metadata.claims_supported.includes('groups'), true);
  assert.equal(metadata.jwks_uri.endsWith('/jwks'), true);
  assert.equal(metadata.userinfo_endpoint.endsWith('/userinfo'), true);
});
