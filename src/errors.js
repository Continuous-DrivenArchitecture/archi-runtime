export class ArchiRuntimeError extends Error {
  constructor(message, { code = 'ARCHI_RUNTIME_ERROR', cause, details } = {}) {
    super(message, { cause });
    this.name = 'ArchiRuntimeError';
    this.code = code;
    if (details !== undefined) this.details = details;
  }
}

export class DockerError extends ArchiRuntimeError {
  constructor(message, options = {}) {
    super(message, { code: 'DOCKER_ERROR', ...options });
    this.name = 'DockerError';
  }
}

export class TimeoutError extends ArchiRuntimeError {
  constructor(timeout) {
    super(`Archi runtime exceeded the ${timeout}ms timeout`, {
      code: 'TIMEOUT', details: { timeout }
    });
    this.name = 'TimeoutError';
  }
}

export class AbortError extends ArchiRuntimeError {
  constructor() {
    super('Archi runtime execution was aborted', { code: 'ABORT_ERR' });
    this.name = 'AbortError';
  }
}
