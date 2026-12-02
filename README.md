# Palinurus

Desktop apps with React running in Bun, rendered into a native webview.

| Package                                  | Description                                                          |
| ---------------------------------------- | -------------------------------------------------------------------- |
| [`@palinurus/webview`](packages/webview) | Native webview windows in pure Rust (tao + wry) via napi-rs          |
| [`@palinurus/react`](packages/react)     | React renderer: components run in Bun and are mirrored into the page |

## Getting started

```sh
bun install
bun run build                                  # compile the Rust addon
bun packages/react/examples/file-browser.tsx
```

Requires Bun and Rust 1.92+ (pinned in `rust-toolchain.toml`). Windows needs
the WebView2 runtime (built into Windows 11); Linux needs the WebKitGTK 4.1
development packages.

## Single-file executables

Apps compile into one executable. The native addon is embedded, so the
executable runs on its own, with no `node_modules` or `.node` file next to it.
Use `palinurus build` (from `@palinurus/react`), which runs `bun build
--compile` and also bundles the app's client modules at build time:

```sh
bunx palinurus build ./app.tsx --outfile app [--target bun-linux-x64] [--minify]
```

The same build is available from code as `AppBuilder.build({ entry, outfile })`.
Plain `bun build --compile` works too when the app has no client modules
(inline client scripts are fine).

The executable contains the addon binaries that are installed, normally only
the one for the platform it was built on. Cross-compiling
(`--target=bun-linux-x64` …) also needs that platform's binary package, such
as `@palinurus/webview-linux-x64-gnu`, in `node_modules`. Package managers skip
packages for other platforms by default, so it has to be installed
explicitly. Cross-compiling hasn't been tested yet.

Client modules (`defineClientScript` / `clientModule`) are bundled from their
source files when the app runs with `bun`. An executable has no source files,
so `palinurus build` finds them while building, bundles each for the browser
and puts the bundle in their place. It recognizes
`defineClientScript(import.meta, …)` and
`clientModule(new URL("./file", import.meta.url))`. A module path passed some
other way can't be found at build time.

## Scripts

| Script           | What it does                                                   |
| ---------------- | -------------------------------------------------------------- |
| `bun run build`  | Release build of the Rust addon into `packages/webview/native` |
| `bun run check`  | clippy + TypeScript in every package                           |
| `bun run test`   | End-to-end smoke tests (opens real windows)                    |
| `bun run format` | Prettier over the whole repository                             |

## Layout

```
Cargo.toml             cargo workspace (packages/*/crate)
rust-toolchain.toml    pinned Rust version
tsconfig.json          shared TypeScript config, extended by each package
.prettierrc.json       shared formatting (double quotes, no trailing commas)
packages/
  webview/             crate/ (Rust), src/ (TS API), examples/, tests/
  react/               src/ (renderer), examples/, tests/
```

## Publishing

Publishing runs in GitHub Actions ([`publish.yml`](.github/workflows/publish.yml)).
Every package is published with the same version.

| Trigger                          | Version                  | npm tag  |
| -------------------------------- | ------------------------ | -------- |
| Push to `main`                   | `x.y.z-dev.<run number>` | `dev`    |
| GitHub Release with tag `vX.Y.Z` | `X.Y.Z`                  | `latest` |

`x.y.z` is the `version` in `packages/webview/package.json`, the next version
to be released. Install development builds with `bun add @palinurus/react@dev`.

What the workflow does:

1. Builds the Rust addon for Windows, macOS and Linux (x64 and arm64).
2. Creates one npm package per platform (`@palinurus/webview-win32-x64-msvc`
   …) holding just that binary; `@palinurus/webview` lists them as
   `optionalDependencies`, so installs only download the matching one.
3. Sets the version with [`scripts/version.ts`](scripts/version.ts) and pins
   `@palinurus/react`'s dependency on `@palinurus/webview` to it.
4. Publishes the platform packages, then `@palinurus/webview`, then
   `@palinurus/react`. Versions that already exist are skipped, so a failed
   run can be re-run.

### One-time setup

- Create the `palinurus` organization on npm (if not done yet).
- Create an npm access token that can publish to `@palinurus` (a granular
  token, or a classic "Automation" token) and add it to the GitHub repository
  as the `NPM_TOKEN` secret.

### Releasing

1. Make sure `packages/webview/package.json` has the version to release.
2. Create a GitHub Release with the tag `v<version>` (for example `v0.1.0`).
3. After it publishes, bump the version in `packages/webview/package.json` to
   the next one, so new dev builds are `<next>-dev.N`.

Notes: npm provenance is only added when the repository is public. The
`ubuntu-22.04-arm` runner used for Linux arm64 is free for public
repositories only.
