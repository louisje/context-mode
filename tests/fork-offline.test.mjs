import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkLocalVersion } from '../src/core/ops/doctor-env.ts';
import { TOOLS } from '../src/core/tools/registry.ts';
test('doctor version row is local and never calls fetch', t => {
  t.mock.method(globalThis, 'fetch', () => { throw new Error('network forbidden'); });
  assert.equal(checkLocalVersion('abcdef1234567890','2.2.4').status,'PASS');
  assert.match(checkLocalVersion(undefined,'2.2.4').detail,/remote version check disabled/);
  assert.equal(checkLocalVersion(undefined,undefined).status,'UNKNOWN');
  assert.equal(globalThis.fetch.mock.callCount(),0);
});
test('upgrade is not registered', () => {
  assert.equal(TOOLS.length,8);
  assert.ok(!TOOLS.some(t=>t.name==='ctx_upgrade'));
});
