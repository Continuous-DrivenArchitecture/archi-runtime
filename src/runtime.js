import { normalizeConfig } from './config.js';
import { DockerAdapter } from './docker-adapter.js';

export class ArchiRuntime {
  constructor(options = {}) {
    this.config = normalizeConfig(options);
    this.adapter = new DockerAdapter(this.config);
  }

  check(options) { return this.adapter.check(options); }
  pull(options) { return this.adapter.pull(options); }
  run(options = {}) {
    const { args = [], ...runOptions } = options;
    return this.adapter.run(args, runOptions);
  }
}
