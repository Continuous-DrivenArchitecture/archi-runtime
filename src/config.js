import path from 'node:path';
import { ArchiRuntimeError } from './errors.js';

export const DEFAULT_IMAGE = 'ghcr.io/continuous-drivenarchitecture/archi-runtime:latest';
const ENV_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;

export function normalizeConfig(options = {}) {
  const image = options.image ?? process.env.ARCHI_RUNTIME_IMAGE ?? DEFAULT_IMAGE;
  if (typeof image !== 'string' || !image.trim() || /\s/.test(image)) {
    throw new ArchiRuntimeError('image must be a non-empty Docker image reference', { code: 'INVALID_CONFIG' });
  }
  const workspace = path.resolve(options.workspace ?? process.cwd());
  const outputDirectory = options.outputDirectory ?? options.output;
  const output = outputDirectory ? path.resolve(outputDirectory) : undefined;
  const timeout = options.timeout ?? 0;
  if (!Number.isFinite(timeout) || timeout < 0) {
    throw new ArchiRuntimeError('timeout must be a non-negative number of milliseconds', { code: 'INVALID_CONFIG' });
  }
  const cpus = options.cpus;
  if (cpus !== undefined && (!Number.isFinite(cpus) || cpus <= 0)) {
    throw new ArchiRuntimeError('cpus must be a positive number', { code: 'INVALID_CONFIG' });
  }
  const memory = options.memory;
  if (memory !== undefined && (typeof memory !== 'string' || !/^\d+(?:\.\d+)?(?:b|k|m|g)$/i.test(memory))) {
    throw new ArchiRuntimeError('memory must be a Docker limit such as 512m or 2g', { code: 'INVALID_CONFIG' });
  }
  const env = options.env ?? {};
  if (!env || Array.isArray(env) || typeof env !== 'object') {
    throw new ArchiRuntimeError('env must be an object of explicit container environment variables', { code: 'INVALID_CONFIG' });
  }
  for (const [key, value] of Object.entries(env)) {
    if (!ENV_NAME.test(key) || typeof value !== 'string') {
      throw new ArchiRuntimeError(`Invalid container environment variable: ${key}`, { code: 'INVALID_CONFIG' });
    }
  }
  return Object.freeze({
    image,
    workspace,
    output,
    timeout,
    cpus,
    memory,
    env: Object.freeze({ ...env }),
    dockerPath: options.dockerPath ?? 'docker'
  });
}
