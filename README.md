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
