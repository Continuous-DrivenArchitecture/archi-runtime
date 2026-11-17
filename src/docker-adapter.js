import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { mkdir, stat } from 'node:fs/promises';
import { DockerError, AbortError, TimeoutError, ArchiRuntimeError } from './errors.js';

function execute(binary, args, { signal, timeout = 0, capture = true, onTerminate } = {}) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new AbortError());
    let child;
    try {
      child = spawn(binary, args, { shell: false, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (cause) {
      reject(new DockerError(`Unable to start Docker (${cause.message})`, { cause }));
      return;
    }
    let stdout = '';
    let stderr = '';
    let timeoutId;
    let settled = false;
    let killedByTimeout = false;
    const cleanup = () => {
      if (timeoutId) clearTimeout(timeoutId);
      signal?.removeEventListener('abort', abort);
    };
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      cleanup();
      fn(value);
    };
    const abort = () => { child.kill(); onTerminate?.(); };
    child.stdout.on('data', chunk => { if (capture) stdout += chunk.toString(); });
    child.stderr.on('data', chunk => { if (capture) stderr += chunk.toString(); });
    child.once('error', cause => finish(reject, new DockerError(`Docker is not installed or could not be started: ${cause.message}`, { cause })));
    child.once('close', (code, signalName) => {
      const result = { stdout, stderr, exitCode: code ?? 1, signal: signalName };
      if (killedByTimeout) return finish(reject, new TimeoutError(timeout));
      if (signal?.aborted) return finish(reject, new AbortError());
      finish(resolve, result);
    });
    signal?.addEventListener('abort', abort, { once: true });
    if (timeout > 0) {
      timeoutId = setTimeout(() => { killedByTimeout = true; child.kill(); onTerminate?.(); }, timeout);
      timeoutId.unref?.();
    }
  });
}

export class DockerAdapter {
  constructor(config) { this.config = config; }

  async docker(args, options) {
    try {
      const result = await execute(this.config.dockerPath, args, options);
      if (result.exitCode !== 0) {
        throw new DockerError(result.stderr.trim() || `Docker exited with code ${result.exitCode}`, {
          details: { ...result, args }
        });
      }
      return result;
    } catch (error) {
      if (error instanceof DockerError || error instanceof TimeoutError || error instanceof AbortError) throw error;
      throw new DockerError(error.message, { cause: error });
    }
  }

  async check({ signal } = {}) {
    let version;
    try {
      version = await this.docker(['version', '--format', '{{.Server.Version}}'], { signal });
    } catch (cause) {
      throw new DockerError(`Docker Engine is unavailable. Install/start Docker Desktop or Docker Engine, then retry. ${cause.message}`, { cause });
    }
    let imageExists = false;
    try {
      await this.docker(['image', 'inspect', this.config.image], { signal });
      imageExists = true;
    } catch (error) {
      if (!(error instanceof DockerError)) throw error;
    }
    return { dockerVersion: version.stdout.trim(), image: this.config.image, imageExists };
  }

  async pull({ signal } = {}) {
    return this.docker(['pull', this.config.image], { signal, timeout: 0 });
  }

  async run(args, { signal, timeout = this.config.timeout, cpus = this.config.cpus, memory = this.config.memory, env = {}, workspace, outputDirectory } = {}) {
    if (!Array.isArray(args) || args.some(value => typeof value !== 'string')) {
      throw new ArchiRuntimeError('args must be an array of strings', { code: 'INVALID_ARGUMENTS' });
    }
    if (!Number.isFinite(timeout) || timeout < 0 || (cpus !== undefined && (!Number.isFinite(cpus) || cpus <= 0)) ||
        (memory !== undefined && (typeof memory !== 'string' || !/^\d+(?:\.\d+)?(?:b|k|m|g)$/i.test(memory)))) {
      throw new ArchiRuntimeError('Invalid timeout or Docker resource limit', { code: 'INVALID_CONFIG' });
    }
    if (!env || Array.isArray(env) || typeof env !== 'object') {
      throw new ArchiRuntimeError('env must be an object of explicit container environment variables', { code: 'INVALID_CONFIG' });
    }
    if ((workspace !== undefined && typeof workspace !== 'string') || (outputDirectory !== undefined && typeof outputDirectory !== 'string')) {
      throw new ArchiRuntimeError('workspace and outputDirectory must be path strings', { code: 'INVALID_PATH' });
    }
    const inputPath = workspace ? path.resolve(workspace) : this.config.workspace;
    const outputPath = outputDirectory ? path.resolve(outputDirectory) : this.config.output;
    try {
      if (!(await stat(inputPath)).isDirectory()) throw new Error('not a directory');
      if (outputPath) await mkdir(outputPath, { recursive: true });
    } catch (cause) {
      throw new ArchiRuntimeError(`Workspace/output path is invalid: ${cause.message}`, { code: 'INVALID_PATH', cause });
    }
    const runtimeEnv = { ...this.config.env, ...env };
    for (const [key, value] of Object.entries(runtimeEnv)) {
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key) || typeof value !== 'string') {
        throw new ArchiRuntimeError(`Invalid container environment variable: ${key}`, { code: 'INVALID_CONFIG' });
      }
    }
    const name = `archi-runtime-${randomUUID()}`;
    const cleanupContainer = () => {
      try {
        const cleanup = spawn(this.config.dockerPath, ['rm', '--force', name], {
          shell: false, windowsHide: true, stdio: 'ignore'
        });
        cleanup.unref();
      } catch { /* The daemon may already have removed it. */ }
    };
    const argsList = ['run', '--rm', '--init', '--name', name,
      '--mount', `type=bind,src=${inputPath},dst=/workspace,rw`];
    if (outputPath) argsList.push('--mount', `type=bind,src=${outputPath},dst=/output,rw`);
    if (cpus !== undefined) argsList.push('--cpus', String(cpus));
    if (memory !== undefined) argsList.push('--memory', memory);
    for (const [key, value] of Object.entries(runtimeEnv)) argsList.push('--env', `${key}=${value}`);
    argsList.push('--workdir', '/workspace', this.config.image, ...args);
    try {
      const result = await execute(this.config.dockerPath, argsList, { signal, timeout, onTerminate: cleanupContainer });
      if (result.exitCode === 125) {
        const message = /no such image|pull access denied|manifest unknown/i.test(result.stderr)
          ? `Image ${this.config.image} is unavailable. Run "archi-runtime pull" first.`
          : `Docker could not start the Archi container. Check that the Docker daemon is running. ${result.stderr.trim()}`;
        throw new DockerError(message, { details: { ...result, args: argsList } });
      }
      return result;
    } catch (error) {
      throw error;
    }
  }
}
