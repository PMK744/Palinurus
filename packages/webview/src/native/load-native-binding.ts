import type { NativeBinding } from "./native-binding";

/**
 * Loads the compiled Rust addon for the current platform.
 *
 * Every `require` is a string literal inside a `try`, so that
 * `bun build --compile` can see the binaries and embed them in the
 * executable, while ignoring the ones that are not installed:
 *
 * 1. `native/webview.<platform>.node`, built locally by `bun run build`.
 * 2. `@palinurus/webview-<platform>`, the package installed from npm as an
 *    optional dependency of `@palinurus/webview`.
 *
 * Do not turn these into a loop or computed paths: the bundler only embeds
 * binaries it can see.
 *
 * @returns The addon exports.
 */
function loadNativeBinding(): NativeBinding {
  const errors: Array<unknown> = [];

  switch (`${process.platform}-${process.arch}`) {
    case "win32-x64": {
      try {
        return require("../../native/webview.win32-x64-msvc.node");
      } catch (error) {
        errors.push(error);
      }
      try {
        return require("@palinurus/webview-win32-x64-msvc");
      } catch (error) {
        errors.push(error);
      }
      break;
    }

    case "win32-arm64": {
      try {
        return require("../../native/webview.win32-arm64-msvc.node");
      } catch (error) {
        errors.push(error);
      }
      try {
        return require("@palinurus/webview-win32-arm64-msvc");
      } catch (error) {
        errors.push(error);
      }
      break;
    }

    case "darwin-x64": {
      try {
        return require("../../native/webview.darwin-x64.node");
      } catch (error) {
        errors.push(error);
      }
      try {
        return require("@palinurus/webview-darwin-x64");
      } catch (error) {
        errors.push(error);
      }
      break;
    }

    case "darwin-arm64": {
      try {
        return require("../../native/webview.darwin-arm64.node");
      } catch (error) {
        errors.push(error);
      }
      try {
        return require("@palinurus/webview-darwin-arm64");
      } catch (error) {
        errors.push(error);
      }
      break;
    }

    case "linux-x64": {
      try {
        return require("../../native/webview.linux-x64-gnu.node");
      } catch (error) {
        errors.push(error);
      }
      try {
        return require("@palinurus/webview-linux-x64-gnu");
      } catch (error) {
        errors.push(error);
      }
      break;
    }

    case "linux-arm64": {
      try {
        return require("../../native/webview.linux-arm64-gnu.node");
      } catch (error) {
        errors.push(error);
      }
      try {
        return require("@palinurus/webview-linux-arm64-gnu");
      } catch (error) {
        errors.push(error);
      }
      break;
    }
  }

  throw new AggregateError(
    errors,
    `@palinurus/webview has no native binary for ${process.platform}-${process.arch}. ` +
      "Reinstall dependencies, or run `bun run build` in packages/webview."
  );
}

export { loadNativeBinding };
