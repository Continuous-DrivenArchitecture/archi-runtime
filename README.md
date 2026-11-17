# archi-runtime

Run the official Linux distribution of [Archi](https://www.archimatetool.com/) from Node.js and CI through Docker. This package is a small Docker adapter; it does not redistribute Archi binaries and does not run Docker during npm installation.

## Architecture

```text
Node.js / CLI -> @continuous-driven-architecture/archi-runtime -> Docker Engine
              -> GHCR image (Archi + coArchi + Xvfb)
```

The npm package owns configuration, process lifecycle and the public API. The image owns the pinned Linux Archi installation and plugin. GitHub Actions independently validate the package/image and publish release images. jArchi is not included in this first release.

## Requirements

- Node.js 20 or newer for the npm package and CLI.
- Docker Engine or a compatible Docker API runtime. Docker Desktop is supported on Windows; Linux CI hosts are supported.
- Bind mounts must be enabled for the local workspace/output paths.

## Install from GitHub

```sh
npm install github:Continuous-DrivenArchitecture/archi-runtime
# or a tagged version:
npm install github:Continuous-DrivenArchitecture/archi-runtime#v0.1.0
```

This project is not required to be published to npm Registry. Installation does not download Archi or run Docker. The checked-in JavaScript is directly executable (ESM), so no consumer-side compilation is required.

## CLI

```sh
npx archi-runtime doctor
npx archi-runtime pull
npx archi-runtime version
npx archi-runtime run -- -h
```

Configure a run using options before the command:

```sh
npx archi-runtime --image ghcr.io/continuous-drivenarchitecture/archi-runtime:v0.1.0 \
  --workspace "./models" --output "./public" --timeout 120000 \
  run -- -h
```

Repeat `--env NAME=VALUE` to explicitly expose environment variables inside the container. No host environment variables are forwarded implicitly. `doctor` exits non-zero if Docker is unavailable or the image has not been pulled. `pull` is the only CLI command that downloads the image. `version` reports image versions from OCI labels if that image is present locally.

Optional `--cpus 2` and `--memory 1g` flags apply Docker resource limits. The equivalent `cpus` and `memory` settings can be supplied to `ArchiRuntime`.

## JavaScript API

```js
import { ArchiRuntime } from '@continuous-driven-architecture/archi-runtime';

const archi = new ArchiRuntime({
  image: 'ghcr.io/continuous-drivenarchitecture/archi-runtime:latest',
  workspace: './workspace',
  outputDirectory: './output',
  timeout: 120_000,
  env: { CI: 'true' }
});

const status = await archi.check();
if (!status.imageExists) await archi.pull();
const result = await archi.run({ args: ['-h'], signal: AbortSignal.timeout(30_000) });
console.log(result.stdout, result.stderr, result.exitCode);
```

`check()` verifies the Docker daemon and reports image presence; `pull()` downloads the configured image explicitly. `run({ args, signal, timeout, env, workspace, outputDirectory })` passes an array of strings directly to `docker run` (never through a shell) and resolves to `{ stdout, stderr, exitCode, signal }`. `timeout: 0` means no timeout. Abort signals and timeouts stop the Docker client and request removal of its uniquely named temporary container. Non-zero Archi exit codes are returned rather than hidden. Structured errors expose stable `code` values (`DOCKER_ERROR`, `INVALID_CONFIG`, `INVALID_PATH`, `INVALID_ARGUMENTS`, `TIMEOUT`, `ABORT_ERR`).

The workspace is mounted read/write at `/workspace` and is the container working directory. An optional output directory is mounted read/write at `/output`. No other host directories, Docker socket, or privileged access are mounted. Container environment variables must be passed explicitly as string values. On Linux, ensure the host directories allow writes by the image's non-root UID 10001 (or prepare permissions appropriately).

## Archi commands and models

Arguments are passed unchanged to Archi's official command-line application. This wrapper does not interpret model paths, invent import/export options, or promise that every GUI operation works headlessly. The reference container demonstrates loading a coArchi working copy and exporting an HTML report with the official arguments:

```sh
# Run from a workspace containing a model checked out with coArchi; create public first.
mkdir -p workspace/public
npx archi-runtime --workspace ./workspace run -- \
  --modelrepository.loadModel /workspace \
  --html.createReport /workspace/public
```

See the [Archi command line documentation](https://www.archimatetool.com/userguide/) and the [coArchi documentation](https://www.archimatetool.com/plugins/#coArchi) for supported operations and model prerequisites. The above report workflow is the upstream reference's documented coArchi scenario, not a claim that it works for arbitrary `.archimate` files.

## Build the image locally

Versions are pinned in [`docker/versions.env`](docker/versions.env). Archi is downloaded from the official `archimatetool/archi.io` release and its published SHA-256 is checked during build. coArchi is downloaded from the official Archi plugin distribution site; upstream does not currently publish a checksum for this artifact, so the build verifies successful archive extraction and presence of the plugin bundle.

```sh
docker build -f docker/Dockerfile -t archi-runtime:local \
  --build-arg ARCHI_VERSION=5.11.0 \
  --build-arg ARCHI_RELEASE_TAG=5_11 \
  --build-arg ARCHI_SHA256=a13f4f058c16d8653c1307a145b9dd6bddd4226abc952f58c586c46d61db219e \
  --build-arg COARCHI_VERSION=0.9.8 .
docker run --rm archi-runtime:local -h
```

The image uses Debian, required GTK/X11 libraries, Noto fonts, Xvfb and `xauth` (required by `xvfb-run`). It runs as an unprivileged `archi` user. Container OCI labels record the Archi and coArchi versions separately from the npm package version.

## GitHub Actions and releases

- `ci.yml` runs npm install, syntax checks, unit tests, export/CLI checks, package dry-run and a consumer install from the triggering GitHub commit.
- `docker-build.yml` builds the pinned image on pushes/PRs and smoke-tests Archi startup plus coArchi bundle presence. It never publishes from a pull request.
- `release.yml` publishes to `ghcr.io/continuous-drivenarchitecture/archi-runtime` for semantic `v*.*.*` tags. It checks the tag against `package.json` and publishes the version tag, a commit-specific immutable tag and `latest`. The workflow needs the repository's default `GITHUB_TOKEN` package permissions enabled.
- `update-check.yml` checks official upstream releases and can open a version-proposal PR. It does not publish an image; CI and maintainers must validate compatibility before merge/release.

For reproducible consumers, prefer a version tag rather than `latest`, for example `ghcr.io/continuous-drivenarchitecture/archi-runtime:v0.1.0`. The npm package tag and image tag represent the runtime release; the Archi/coArchi version pins remain independent in `docker/versions.env` and image labels.

## Troubleshooting

- **Docker is not installed / daemon unavailable:** install Docker Desktop or Docker Engine and start its daemon; then retry `archi-runtime doctor`.
- **Image not found:** run `archi-runtime pull`, check registry access, and verify the configured image/tag.
- **Bind mount denied or output is read-only:** verify Docker Desktop file sharing and host directory permissions. Linux image processes use UID 10001.
- **No display:** the image uses Xvfb for headless startup; it does not require mounting an X11 socket.
- **An Archi option fails:** arguments are passed literally; consult the official Archi/coArchi command line documentation and do not assume GUI/plugin operations are supported headlessly.

## Provenance and licenses

The container structure and documented coArchi command flow were technically informed by [hacketiwack/archi-container](https://github.com/hacketiwack/archi-container). This implementation is independent and does not copy its build pipeline. Archi is distributed by its original project under its own license; coArchi is maintained by the Archi project and its plugin license/provenance remain with upstream. Review their license and trademark terms before redistribution. This repository's npm adapter and glue code are MIT licensed; that license does not relicense Archi, coArchi, Debian packages, or other bundled components.
