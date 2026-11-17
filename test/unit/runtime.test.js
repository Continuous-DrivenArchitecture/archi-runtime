import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { ArchiRuntime, ArchiRuntimeError, DEFAULT_IMAGE } from '../../src/index.js';

test('uses a stable default image and resolves workspace to an absolute path', () => {
  const runtime = new ArchiRuntime();
  assert.equal(runtime.config.image, DEFAULT_IMAGE);
  assert.equal(runtime.config.workspace, path.resolve('.'));
});

test('accepts explicit image, workspace, output, timeout and environment', () => {
  const runtime = new ArchiRuntime({ image: 'example/archi:1', workspace: '.', output: 'out', timeout: 1000, env: { CI: 'true' } });
  assert.equal(runtime.config.image, 'example/archi:1');
  assert.equal(runtime.config.output, path.resolve('out'));
  assert.equal(runtime.config.env.CI, 'true');
});

test('rejects invalid timeout and environment values', () => {
  assert.throws(() => new ArchiRuntime({ timeout: -1 }), { code: 'INVALID_CONFIG' });
  assert.throws(() => new ArchiRuntime({ cpus: 0 }), { code: 'INVALID_CONFIG' });
  assert.throws(() => new ArchiRuntime({ memory: 'unlimited' }), { code: 'INVALID_CONFIG' });
  assert.throws(() => new ArchiRuntime({ env: { 'BAD-NAME': 'x' } }), { code: 'INVALID_CONFIG' });
});

test('run requires an array of strings', async () => {
  const runtime = new ArchiRuntime();
  await assert.rejects(runtime.run({ args: 'not an array' }), { code: 'INVALID_ARGUMENTS' });
});

test('public errors have stable codes', () => {
  const error = new ArchiRuntimeError('failure', { code: 'TEST' });
  assert.equal(error.code, 'TEST');
  assert.equal(error.name, 'ArchiRuntimeError');
});
