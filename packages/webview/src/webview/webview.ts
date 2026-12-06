import { DefaultWebviewProperties } from "../constants";
import { IpcCodec } from "../ipc";
import { NativeWebview } from "../native";
import { AppDataDirectory } from "../paths";
import { Scheduler } from "../scheduler";

import type {
  BindCallback,
  RawBindCallback,
  WebviewProperties,
  WindowSize
} from "../types";

/**
 * Represents a native window hosting a web page.
 */
class Webview {
  /**
   * The native webview instance.
   */
  private readonly handle: NativeWebview;

  /**
   * The bound functions, keyed by name.
   */
  private readonly bindings = new Map<string, RawBindCallback>();

  /**
   * The pending `run` promises waiting for the window to close.
   */
  private readonly closeWaiters: Array<{
    resolve: () => void;
    reject: (reason: Error) => void;
  }> = [];

  /**
   * The properties the webview was created with.
   */
  public readonly properties: WebviewProperties;

  /**
   * Whether the window was closed by the user or destroyed.
   */
  public get closed(): boolean {
    return this.handle.closed;
  }

  /**
   * Why the web view failed to start, if it did.
   */
  public get error(): string | null {
    return this.handle.error ?? null;
  }

  /**
   * **Unsafe:** the native window handle.
   * This is a `HWND` on Windows, a `NSWindow*` on macOS and a `GtkWindow*` on
   * Linux.
   */
  public get unsafeWindowHandle(): bigint {
    return this.handle.windowHandle;
  }

  /**
   * Creates a new webview window.
   * @param properties The properties of the webview.
   */
  public constructor(properties?: Partial<WebviewProperties>) {
    // Assign the properties with the default properties
    this.properties = { ...DefaultWebviewProperties, ...properties };

    // Create the native webview
    const {
      devtools,
      contextMenu,
      reload,
      find,
      fullscreen,
      allowFullscreen,
      icon,
      title,
      size,
      transparent,
      decorations,
      dataDirectory
    } = this.properties;
    this.handle = new NativeWebview({
      devtools,
      contextMenu,
      reload,
      find,
      fullscreen,
      allowFullscreen,
      icon: icon ?? undefined,
      title,
      width: size.width,
      height: size.height,
      hint: size.hint as number,
      transparent,
      decorations,
      // Give each app its own profile unless one is set
      dataDirectory: dataDirectory ?? AppDataDirectory.resolve()
    });
  }

  /**
   * Sets the title of the window.
   * @param title The new title.
   */
  public setTitle(title: string): void {
    this.handle.setTitle(title);
  }

  /**
   * Whether the window is in fullscreen, set by the app or by the page.
   */
  public get isFullscreen(): boolean {
    return this.handle.isFullscreen;
  }

  /**
   * Puts the window in borderless fullscreen, or restores it. Leaving
   * fullscreen also leaves the page's fullscreen element, if any.
   * @param enabled Whether the window is fullscreen.
   */
  public setFullscreen(enabled: boolean): void {
    this.handle.setFullscreen(enabled);
  }

  /**
   * Sets the window icon.
   * @param icon The bytes of a PNG, ICO, JPEG or BMP image.
   */
  public setIcon(icon: Uint8Array): void {
    this.handle.setIcon(icon);
  }

  /**
   * Sets the size of the window.
   * @param size The new size.
   */
  public setSize(size: WindowSize): void {
    this.handle.setSize(size.width, size.height, size.hint as number);
  }

  /**
   * Shows or hides the window.
   * @param visible Whether the window is visible.
   */
  public setVisible(visible: boolean): void {
    this.handle.setVisible(visible);
  }

  /**
   * Navigates the webview to a URL, `data:` URLs are supported.
   * @param url The URL to navigate to.
   */
  public navigate(url: string): void {
    this.handle.navigate(url);
  }

  /**
   * Replaces the page with an HTML document.
   * @param html The HTML document.
   */
  public setHTML(html: string): void {
    this.handle.setHTML(html);
  }

  /**
   * Injects JavaScript that runs on every page load, before `window.onload`.
   * @param source The JavaScript source.
   */
  public init(source: string): void {
    this.handle.init(source);
  }

  /**
   * Evaluates JavaScript in the current page, the result is ignored.
   * @param source The JavaScript source.
   */
  public eval(source: string): void {
    this.handle.eval(source);
  }

  /**
   * Opens the developer tools, if enabled.
   */
  public openDevtools(): void {
    this.handle.openDevtools();
  }

  /**
   * Exposes a function to the page as `window[name]`, an async function.
   * A thrown error, or rejected promise, rejects the call in the page.
   * @param name The name of the function in the page.
   * @param callback The function to call.
   */
  public bind(name: string, callback: BindCallback): void {
    this.bindRaw(name, async (id, args) => {
      try {
        // Call the function and resolve the page call with its result
        const result = await callback(...args);
        this.return(id, 0, IpcCodec.encode(result));
      } catch (reason) {
        // Reject the page call with the error
        this.return(id, 1, IpcCodec.encode(reason));
      }
    });
  }

  /**
   * Exposes a low-level handler to the page as `window[name]`.
   * Each call must be settled with {@link Webview.return}.
   * @param name The name of the function in the page.
   * @param callback The handler to call.
   */
  public bindRaw(name: string, callback: RawBindCallback): void {
    this.bindings.set(name, callback);
    this.handle.bind(name);
  }

  /**
   * Removes a bound function from the page.
   * @param name The name of the function.
   */
  public unbind(name: string): void {
    this.bindings.delete(name);
    this.handle.unbind(name);
  }

  /**
   * Settles a call to a bound function.
   * @param id The identifier of the call.
   * @param status 0 resolves the call, any other value rejects it.
   * @param json The JSON result, or an empty string for `undefined`.
   */
  public return(id: string, status: number, json: string): void {
    if (!this.closed) this.handle.return(id, status, json);
  }

  /**
   * Shows the window and processes its events until it is closed.
   * This does not block the event loop, so several webviews can run at once.
   * @returns A promise that resolves when the window is closed, or rejects
   * if the web view failed to start.
   */
  public run(): Promise<void> {
    // Check if the window is already closed
    if (this.closed) {
      const error = this.error;
      return error ? Promise.reject(new Error(error)) : Promise.resolve();
    }

    // Wait for the window to close while the scheduler pumps events
    return new Promise((resolve, reject) => {
      this.closeWaiters.push({ resolve, reject });
      Scheduler.start(this);
    });
  }

  /**
   * Closes the window and frees its native resources.
   */
  public destroy(): void {
    this.handle.destroy();
    Scheduler.stop(this);
    this.onClosed();
  }

  /**
   * Dispatches the calls received from the page since the last pump.
   * @internal Called by the {@link Scheduler}.
   */
  public dispatchMessages(): void {
    for (const raw of this.handle.takeMessages()) {
      // Decode the message, ignoring malformed ones
      const call = IpcCodec.decode(raw);
      if (!call) continue;

      try {
        // Get the handler for the bound function
        const handler = this.bindings.get(call.name);
        if (!handler) throw new Error(`"${call.name}" is not bound.`);

        // Call the handler with the arguments
        handler(call.id, call.args);
      } catch (reason) {
        // Reject the page call with the error
        this.return(call.id, 1, IpcCodec.encode(reason));
      }
    }
  }

  /**
   * Releases the bindings and settles the pending `run` promises.
   * @internal Called by the {@link Scheduler}.
   */
  public onClosed(): void {
    this.bindings.clear();

    // Reject if the web view failed to start, otherwise resolve
    const error = this.error;
    for (const waiter of this.closeWaiters.splice(0)) {
      if (error)
        waiter.reject(new Error(`Failed to start the webview: ${error}`));
      else waiter.resolve();
    }
  }
}

export { Webview };
