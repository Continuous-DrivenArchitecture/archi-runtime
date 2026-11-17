import test from 'node:test';
import assert from 'node:assert/strict';
import { chmod, mkdir, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { ArchiRuntime } from '../../src/index.js';

test('starts Archi in the configured container and captures its output', {
  skip: !process.env.ARCHI_RUNTIME_INTEGRATION_IMAGE && 'Set ARCHI_RUNTIME_INTEGRATION_IMAGE to enable Docker integration tests'
}, async () => {
  const outputDirectory = path.resolve(process.env.ARCHI_RUNTIME_INTEGRATION_OUTPUT ?? path.join(tmpdir(), 'archi-runtime-integration-output'));
  await rm(path.join(outputDirectory, 'report'), { recursive: true, force: true });
  await mkdir(outputDirectory, { recursive: true });
  // The image intentionally runs as UID 10001; the hosted runner must allow that UID to write the bind mount.
  await chmod(outputDirectory, 0o777);
  const runtime = new ArchiRuntime({
    image: process.env.ARCHI_RUNTIME_INTEGRATION_IMAGE,
    workspace: process.cwd(),
    outputDirectory,
    timeout: 120_000
  });
  const result = await runtime.run({ args: [
    '--xmlexchange.import', '/workspace/test/integration/fixtures/minimal-model.xml',
    '--html.createReport', '/output/report'
  ] });
  assert.equal(result.exitCode, 0, result.stderr);
  const indexPath = path.join(outputDirectory, 'report', 'index.html');
  const indexStat = await stat(indexPath);
  assert.ok(indexStat.isFile() && indexStat.size > 0, 'Archi must produce a non-empty HTML report index');
  const html = await readFile(indexPath);
  assert.match(html.toString('utf8'), /html/i, 'the report artifact must contain HTML');
  assert.match(html.toString('utf8'), /archi-runtime integration model|Example Business Actor/i,
    'the generated report must contain content from the fixture model');
  console.log(`Archi integration report: ${indexPath} (${indexStat.size} bytes, sha256:${createHash('sha256').update(html).digest('hex')})`);
});
