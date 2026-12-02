import { DefaultIdleWait } from "../constants";
import { pumpEvents } from "../native";

import type { Webview } from "../webview";

/**
 * Drives the native event loop cooperatively.
 *
 * All windows on a thread share one native event loop. While any webview is
 * running, the loop is pumped from `setImmediate`, so the JavaScript event
 * loop (timers, promises, I/O and async bindings) keeps working.
 */
class Scheduler {
  /**
   * The webviews currently being run.
   */
  private static readonly running = new Set<Webview>();

  /**
   * Whether a tick is currently scheduled.
   */
  private static scheduled = false;

  /**
   * The maximum time, in milliseconds, a pump may block while idle.
   * Higher values use less CPU, lower values keep timers and I/O responsive.
   */
  public static idleWait = DefaultIdleWait;

  /**
   * Starts pumping events for a webview.
   * @param webview The webview to run.
   */
  public static start(webview: Webview): void {
    // Add the webview to the running set
    this.running.add(webview);

    // Schedule a tick if one is not already pending
    if (this.scheduled) return;
    this.scheduled = true;
    setImmediate(() => this.tick());
  }

  /**
   * Stops pumping events for a webview.
   * @param webview The webview to stop.
   */
  public static stop(webview: Webview): void {
    this.running.delete(webview);
  }

  /**
   * Pumps the native event loop once and dispatches the results.
   */
  private static tick(): void {
    try {
      // Process the pending operating system events
      pumpEvents(this.idleWait);
    } finally {
      // Dispatch messages for each running webview
      for (const webview of [...this.running]) {
        // Check if the window was closed during the pump
        if (webview.closed) {
          this.running.delete(webview);
          webview.onClosed();
        } else {
          webview.dispatchMessages();
        }
      }

      // Schedule the next tick if any webviews are still running
      this.scheduled = this.running.size > 0;
      if (this.scheduled) setImmediate(() => this.tick());
    }
  }
}

export { Scheduler };
