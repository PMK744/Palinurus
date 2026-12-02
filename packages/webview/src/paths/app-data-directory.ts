import { createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { basename, extname, join } from "node:path";

/**
 * Resolves the default profile directory of a webview app.
 *
 * WebView2 shares one profile folder per executable by default, so every app
 * started with `bun.exe` would share cookies and storage, and two apps that
 * start the browser with different settings fail with "resource in use".
 * Instead, each app gets its own folder, keyed by its entry script:
 *
 * - Windows: `%LOCALAPPDATA%\palinurus\<app>`
 * - macOS:   `~/Library/Application Support/palinurus/<app>`
 * - Linux:   `$XDG_DATA_HOME/palinurus/<app>` (`~/.local/share` by default)
 */
class AppDataDirectory {
  /**
   * The folder all app profiles are created in, inside the platform's
   * application data directory.
   */
  private static readonly folder = "palinurus";

  /**
   * Resolves and creates the profile directory of the running app.
   * @returns The absolute path of the directory.
   */
  public static resolve(): string {
    const directory = join(this.platformBase(), this.folder, this.appName());
    mkdirSync(directory, { recursive: true });
    return directory;
  }

  /**
   * Gets the platform's per-user application data directory.
   * @returns The absolute path.
   */
  private static platformBase(): string {
    switch (process.platform) {
      case "win32":
        return process.env.LOCALAPPDATA ?? join(homedir(), "AppData", "Local");
      case "darwin":
        return join(homedir(), "Library", "Application Support");
      default:
        return process.env.XDG_DATA_HOME ?? join(homedir(), ".local", "share");
    }
  }

  /**
   * Names the app after its entry script, with a hash of the full path so
   * two scripts with the same file name do not share a profile.
   * @returns The folder name, such as `app-1a2b3c4d`.
   */
  private static appName(): string {
    const entry = Bun.main;
    const name = basename(entry, extname(entry))
      .replace(/[^a-zA-Z0-9_-]/g, "-")
      .slice(0, 40);
    const hash = createHash("sha256").update(entry).digest("hex").slice(0, 8);
    return `${name || "app"}-${hash}`;
  }
}

export { AppDataDirectory };
