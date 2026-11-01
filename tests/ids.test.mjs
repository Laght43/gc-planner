import test from 'node:test';
import assert from 'node:assert/strict';
import { createId } from '../dist/ids.js';

test('LAN HTTP fallback generates UUIDs when randomUUID is unavailable', () => {
  const insecureCrypto = { getRandomValues: values => crypto.getRandomValues(values) };
  const ids = Array.from({ length: 100 }, () => createId(insecureCrypto));
  for (const id of ids) assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.equal(new Set(ids).size, ids.length);
});
