import { ConcurrentRoot } from "react-reconciler/constants";

import { Bindings, DefaultRootProperties } from "../constants";
import { PageScript } from "../client";
import { EventDispatcher } from "../events";
import { HostContainer } from "../nodes";
import { Reconciler } from "../renderer";

import type { ReactNode } from "react";
import type { Webview } from "@palinurus/webview";
import type { EventPayload, RootProperties, ScriptMessage } from "../types";

/**
 * Renders React elements, running in Bun, into a webview.
 *
 * ```tsx
 * const root = createRoot(webview);
 * root.render(<App />);
 * ```
 */
class WebviewRoot {
  /**
   * The webview the root renders into.
   */
  public readonly webview: Webview;

  /**
   * The properties of the root.
   */
  public readonly properties: RootProperties;

  /**
   * The root host container.
   */
  public readonly container: HostContainer;

  /**
   * The dispatcher of page events.
   */
  private readonly dispatcher: EventDispatcher;

  /**
   * The React fiber root.
   */
  private readonly fiberRoot: ReturnType<typeof Reconciler.createContainer>;

  /**
   * Creates a new webview root.
   * @param webview The webview to render into.
   * @param properties The properties of the root.
   */
  public constructor(webview: Webview, properties?: Partial<RootProperties>) {
    // Assign the properties with the default properties
    this.webview = webview;
    this.properties = { ...DefaultRootProperties, ...properties };

    // Create the container, sending its operations to the page
    this.container = new HostContainer((operations) =>
      this.webview.eval(PageScript.apply(operations))
    );
    this.dispatcher = new EventDispatcher(this.container);

    // Create the React root
    this.fiberRoot = Reconciler.createContainer(
      this.container,
      ConcurrentRoot,
      null,
      false,
      null,
      "",
      (error) => console.error("Uncaught error in a React component:", error),
      (error) =>
        console.error("Error caught by a React error boundary:", error),
      (error) => console.error("Recoverable React error:", error),
      () => {},
      null
    );

    // Listen for the page runtime, then install it
    this.bindPage();
    this.webview.init(PageScript.runtime(this.properties.selector));
  }

  /**
   * Renders a React element into the webview.
   * @param element The element to render.
   */
  public render(element: ReactNode): void {
    Reconciler.updateContainer(element, this.fiberRoot, null, null);
  }

  /**
   * Removes the rendered element from the webview.
   */
  public unmount(): void {
    Reconciler.updateContainer(null, this.fiberRoot, null, null);
  }

  /**
   * Binds the host functions the page runtime calls.
   */
  private bindPage(): void {
    // The page (re)loaded, send it the whole tree
    this.webview.bindRaw(Bindings.Ready, (id) => {
      this.webview.return(id, 0, "");
      this.container.mount();
    });

    // An event with a React listener happened in the page
    this.webview.bindRaw(Bindings.Event, (id, args) => {
      this.webview.return(id, 0, "");
      this.dispatcher.dispatch(args[0] as EventPayload);
    });

    // A client script sent a message, or failed
    this.webview.bindRaw(Bindings.Script, (id, args) => {
      this.webview.return(id, 0, "");
      this.onScriptMessage(args[0] as ScriptMessage);
    });
  }

  /**
   * Routes a client script message to the component that attached it.
   * @param message The message sent from the page.
   */
  private onScriptMessage(message: ScriptMessage): void {
    const element = this.container.elements.get(message.id);

    // Report script errors, the page console is not visible
    if (message.error !== undefined) {
      const tag = element ? `<${element.type}>` : `element ${message.id}`;
      console.error(`Client script failed on ${tag}:\n${message.error}`);
      return;
    }

    try {
      element?.scripts.get(message.key)?.onMessage(message.data);
    } catch (reason) {
      console.error(reason);
    }
  }
}

/**
 * Creates a root that renders React elements into a webview.
 * @param webview The webview to render into.
 * @param properties The properties of the root.
 * @returns The webview root.
 */
function createRoot(
  webview: Webview,
  properties?: Partial<RootProperties>
): WebviewRoot {
  return new WebviewRoot(webview, properties);
}

export { WebviewRoot, createRoot };
