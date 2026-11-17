#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { ArchiRuntime, ArchiRuntimeError } from '../src/index.js';

function usage() {
  console.log(`Usage: archi-runtime [options] <command>\n\nCommands:\n  doctor               Check Docker Engine and the configured image\n  pull                 Download the configured image\n  version              Show package and image version metadata\n  run -- <archi-args>   Run Archi with official command-line arguments\n\nOptions:\n  --image <ref>        Docker image (or ARCHI_RUNTIME_IMAGE)\n  --workspace <path>   Input/workspace directory (default: current directory)\n  --output <path>      Optional writable output directory mounted at /output\n  --timeout <ms>       Execution timeout; 0 disables it\n  --cpus <count>       Optional CPU limit\n  --memory <limit>     Optional Docker memory limit, e.g. 512m\n  --env NAME=VALUE     Explicit container environment variable (repeatable)`);
}

function parseOptions(argv) {
  const settings = {};
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    const item = argv[i];
    if (item === '--') { rest.push(...argv.slice(i)); break; }
    const key = { '--image': 'image', '--workspace': 'workspace', '--output': 'outputDirectory', '--timeout': 'timeout', '--cpus': 'cpus', '--memory': 'memory' }[item];
    if (key) {
      const value = argv[++i];
      if (!value || value.startsWith('--')) throw new ArchiRuntimeError(`Missing value for ${item}`, { code: 'CLI_USAGE' });
      settings[key] = ['timeout', 'cpus'].includes(key) ? Number(value) : value;
      continue;
    }
    if (item === '--env') {
      const pair = argv[++i];
      const equals = pair?.indexOf('=') ?? -1;
      if (equals < 1) throw new ArchiRuntimeError('--env expects NAME=VALUE', { code: 'CLI_USAGE' });
      settings.env ??= {};
      settings.env[pair.slice(0, equals)] = pair.slice(equals + 1);
      continue;
    }
    rest.push(item);
  }
  return { settings, rest };
}

async function main() {
  const { settings, rest } = parseOptions(process.argv.slice(2));
  const command = rest[0];
  if (!command || command === '--help' || command === '-h') { usage(); return; }
  const runtime = new ArchiRuntime(settings);
  if (command === 'doctor') {
    const result = await runtime.check();
    console.log(`Docker Engine: available${result.dockerVersion ? ` (${result.dockerVersion})` : ''}`);
    console.log(`Image: ${result.image} (${result.imageExists ? 'present' : 'not pulled'})`);
    if (!result.imageExists) process.exitCode = 1;
    return;
  }
  if (command === 'pull') {
    const result = await runtime.pull();
    process.stdout.write(result.stdout);
    process.stderr.write(result.stderr);
    return;
  }
  if (command === 'version') {
    const packageJson = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
    console.log(`archi-runtime ${packageJson.version}`);
    try {
      const output = await runtime.adapter.docker(['image', 'inspect', '--format', '{{json .Config.Labels}}', runtime.config.image]);
      const labels = JSON.parse(output.stdout.trim());
      console.log(`Archi ${labels?.['org.archi.version'] ?? 'version metadata unavailable'}`);
      console.log(`coArchi ${labels?.['org.coarchi.version'] ?? 'version metadata unavailable'}`);
    } catch { console.log('Archi/coArchi version metadata unavailable (image not available locally)'); }
    return;
  }
  if (command === 'run') {
    const args = rest[1] === '--' ? rest.slice(2) : rest.slice(1);
    const controller = new AbortController();
    const interrupt = () => controller.abort();
    process.once('SIGINT', interrupt);
    process.once('SIGTERM', interrupt);
    const result = await runtime.run({ args, signal: controller.signal });
    process.stdout.write(result.stdout);
    process.stderr.write(result.stderr);
    process.exitCode = result.exitCode;
    return;
  }
  throw new ArchiRuntimeError(`Unknown command: ${command}`, { code: 'CLI_USAGE' });
}

main().catch(error => {
  console.error(`${error.name ?? 'Error'}${error.code ? ` [${error.code}]` : ''}: ${error.message}`);
  if (error.code === 'CLI_USAGE') usage();
  process.exitCode = error.code === 'ABORT_ERR' ? 130 : 1;
});
