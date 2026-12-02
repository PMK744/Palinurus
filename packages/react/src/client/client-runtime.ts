import type { Namespace, OperationCode, ScriptKind } from "../enums";
import type { EventPayload, EventTargetSnapshot, Operation } from "../types";

/**
 * The runtime installed in the page, as `window.__rwr`.
 *
 * It applies operations from the host renderer and sends events back.
 * This function is serialized with `toString()` and runs in the page, so it
 * must be self-contained: no imports, no references to outer variables. Every
 * value it needs is passed as a parameter.
 *
 * @param codes The `OperationCode` enum.
 * @param namespaces The `Namespace` enum.
 * @param kinds The `ScriptKind` enum.
 * @param selector The CSS selector of the root element.
 * @param nonBubbling The native events that only reach their target.
 * @param bindings The names of the host functions to call.
 */
function clientRuntime(
  codes: typeof OperationCode,
  namespaces: typeof Namespace,
  kinds: typeof ScriptKind,
  selector: string,
  nonBubbling: Array<string>,
  bindings: { Ready: string; Event: string; Script: string }
): void {
  const page = window as unknown as Record<string, unknown>;
  if (page.__rwr) return;

  // The nodes created by the host, keyed by renderer identifier
  const nodes = new Map<number, Node>();
  const ids = new WeakMap<Node, number>();

  // The event types each element listens to
  const listeners = new WeakMap<Element, Set<string>>();
  const documentListeners = new Set<string>();

  // The input values sent to the host, used to skip their echoes
  const sentValues = new WeakMap<Element, Array<string>>();

  /**
   * A client script attached to an element.
   */
  interface AttachedScript {
    props: unknown;
    disposed: boolean;
    handle: { update?(props: unknown): void; dispose?(): void } | null;
  }

  /**
   * A client script function, as defined by the host.
   */
  type ScriptFunction = (
    element: Element,
    context: { readonly props: unknown; send(data: unknown): void }
  ) => AttachedScript["handle"] | void;

  // The client scripts defined by the host, and the scripts attached to
  // elements, keyed by renderer identifier then attachment key
  const scripts = new Map<string, Promise<ScriptFunction>>();
  const attached = new Map<number, Map<string, AttachedScript>>();

  let root: Element | null = null;

  /**
   * Gets the root element React renders into.
   */
  function container(): Element {
    root ??= document.querySelector(selector) ?? document.body;
    return root;
  }

  /**
   * Gets a node by renderer identifier, 0 is the root element.
   */
  function get(id: number): Node {
    const node = id === 0 ? container() : nodes.get(id);
    if (!node) throw new Error(`Unknown node ${id}.`);
    return node;
  }

  /**
   * Forgets a removed node and its descendants, disposing their scripts.
   */
  function forget(node: Node): void {
    const id = ids.get(node);
    if (id !== undefined) {
      nodes.delete(id);
      detachAll(id);
    }
    node.childNodes.forEach(forget);
  }

  /**
   * Reports a client script error to the host, which logs it.
   */
  function reportScriptError(id: number, key: string, error: unknown): void {
    console.error(error);
    const message =
      error instanceof Error ? (error.stack ?? error.message) : String(error);
    callHost(bindings.Script, { id, key, error: message });
  }

  /**
   * Defines a client script sent by the host.
   */
  function defineScript(id: string, kind: ScriptKind, code: string): void {
    // Inline scripts are function expressions
    if (kind === kinds.Inline) {
      scripts.set(
        id,
        new Promise<ScriptFunction>((resolve) =>
          resolve((0, eval)(`(${code})`))
        )
      );
      return;
    }

    // Modules are imported, their default export is the script
    const url = URL.createObjectURL(
      new Blob([code], { type: "text/javascript" })
    );
    scripts.set(
      id,
      import(url).then((module: { default?: ScriptFunction }) => {
        URL.revokeObjectURL(url);
        if (typeof module.default !== "function") {
          throw new Error(`The client module ${id} has no default export.`);
        }
        return module.default;
      })
    );
  }

  /**
   * Runs a client script against an element.
   */
  function attachScript(
    id: number,
    key: string,
    script: string,
    props: unknown
  ): void {
    const element = get(id) as Element;

    // Replace an existing attachment with the same key
    detachScript(id, key);
    const instance: AttachedScript = { props, disposed: false, handle: null };
    const forElement = attached.get(id) ?? new Map<string, AttachedScript>();
    forElement.set(key, instance);
    attached.set(id, forElement);

    // Run the script once it is defined, modules load asynchronously
    const definition =
      scripts.get(script) ??
      Promise.reject(new Error(`Unknown client script ${script}.`));
    definition
      .then((run) => {
        if (instance.disposed) return;
        const context = {
          get props() {
            return instance.props;
          },
          send: (data: unknown) => callHost(bindings.Script, { id, key, data })
        };
        instance.handle = run(element, context) ?? null;
      })
      .catch((error: unknown) => reportScriptError(id, key, error));
  }

  /**
   * Sends new props to an attached client script.
   */
  function updateScript(id: number, key: string, props: unknown): void {
    const instance = attached.get(id)?.get(key);
    if (!instance) return;
    instance.props = props;
    try {
      instance.handle?.update?.(props);
    } catch (error) {
      reportScriptError(id, key, error);
    }
  }

  /**
   * Disposes a client script attached to an element.
   */
  function detachScript(id: number, key: string): void {
    const forElement = attached.get(id);
    const instance = forElement?.get(key);
    if (!forElement || !instance) return;

    forElement.delete(key);
    if (forElement.size === 0) attached.delete(id);

    instance.disposed = true;
    try {
      instance.handle?.dispose?.();
    } catch (error) {
      reportScriptError(id, key, error);
    }
  }

  /**
   * Disposes every client script attached to an element.
   */
  function detachAll(id: number): void {
    for (const key of [...(attached.get(id)?.keys() ?? [])]) {
      detachScript(id, key);
    }
  }

  /**
   * Calls a host function, ignoring the result.
   */
  function callHost(name: string, ...args: Array<unknown>): void {
    const fn = page[name] as
      ((...args: Array<unknown>) => Promise<unknown>) | undefined;
    fn?.(...args).catch(() => {});
  }

  /**
   * Sets a DOM property, skipping echoes of values typed by the user.
   */
  function setProperty(element: Element, name: string, value: unknown): void {
    const target = element as unknown as Record<string, unknown>;

    if (name === "value") {
      // The host echoes the values the page sent, the input is already ahead
      const sent = sentValues.get(element);
      const index = sent ? sent.indexOf(value as string) : -1;
      if (sent && index !== -1) {
        sent.splice(0, index + 1);
        return;
      }
      if (target.value === value) return;
    }

    target[name] = value;
  }

  /**
   * Applies one operation from the host.
   */
  function applyOne(op: Operation): void {
    switch (op[0]) {
      case codes.Clear: {
        for (const id of [...attached.keys()]) detachAll(id);
        container().replaceChildren();
        nodes.clear();
        break;
      }
      case codes.Create: {
        const [, id, tag, namespace] = op;
        const element =
          namespace === namespaces.Svg
            ? document.createElementNS("http://www.w3.org/2000/svg", tag)
            : namespace === namespaces.MathMl
              ? document.createElementNS(
                  "http://www.w3.org/1998/Math/MathML",
                  tag
                )
              : document.createElement(tag);
        nodes.set(id, element);
        ids.set(element, id);
        break;
      }
      case codes.CreateText: {
        const [, id, text] = op;
        const node = document.createTextNode(text);
        nodes.set(id, node);
        ids.set(node, id);
        break;
      }
      case codes.Append: {
        get(op[1]).appendChild(get(op[2]));
        break;
      }
      case codes.Insert: {
        get(op[1]).insertBefore(get(op[2]), get(op[3]));
        break;
      }
      case codes.Remove: {
        const child = get(op[2]);
        get(op[1]).removeChild(child);
        forget(child);
        break;
      }
      case codes.SetAttribute: {
        (get(op[1]) as Element).setAttribute(op[2], op[3]);
        break;
      }
      case codes.RemoveAttribute: {
        (get(op[1]) as Element).removeAttribute(op[2]);
        break;
      }
      case codes.SetProperty: {
        setProperty(get(op[1]) as Element, op[2], op[3]);
        break;
      }
      case codes.SetStyle: {
        (get(op[1]) as HTMLElement).style.setProperty(op[2], op[3]);
        break;
      }
      case codes.SetText: {
        (get(op[1]) as Text).data = op[2];
        break;
      }
      case codes.Listen: {
        const element = get(op[1]) as Element;
        const types = listeners.get(element) ?? new Set<string>();
        types.add(op[2]);
        listeners.set(element, types);
        listen(op[2]);
        break;
      }
      case codes.Unlisten: {
        listeners.get(get(op[1]) as Element)?.delete(op[2]);
        break;
      }
      case codes.Call: {
        const element = get(op[1]) as unknown as Record<
          string,
          (...args: Array<unknown>) => void
        >;
        element[op[2]]?.(...op[3]);
        break;
      }
      case codes.DefineScript: {
        defineScript(op[1], op[2], op[3]);
        break;
      }
      case codes.AttachScript: {
        attachScript(op[1], op[2], op[3], op[4]);
        break;
      }
      case codes.UpdateScript: {
        updateScript(op[1], op[2], op[3]);
        break;
      }
      case codes.DetachScript: {
        detachScript(op[1], op[2]);
        break;
      }
    }
  }

  /**
   * Installs one document listener per event type, in the capture phase so
   * non-bubbling events are seen too.
   */
  function listen(type: string): void {
    if (documentListeners.has(type)) return;
    documentListeners.add(type);
    document.addEventListener(type, onEvent, true);
  }

  /**
   * Sends an event to the host, if any element on its path listens to it.
   */
  function onEvent(event: Event): void {
    const path: Array<number> = [];
    const bubbles = !nonBubbling.includes(event.type);
    let anchor = false;

    // Collect the listening elements, from the target outwards
    for (let node = event.target as Node | null; node; node = node.parentNode) {
      const id = ids.get(node);
      const types = listeners.get(node as Element);
      if (id !== undefined && types?.has(event.type)) {
        path.push(id);
        if ((node as Element).tagName === "A") anchor = true;
      }
      if (!bubbles) break;
    }
    if (path.length === 0) return;

    // The host can not cancel events in time, so cancel the common cases here
    if (event.type === "submit" || (event.type === "click" && anchor)) {
      event.preventDefault();
    }

    // Remember typed values, so their echoes from the host are skipped
    const target = event.target as Element & { value?: unknown };
    if (
      (event.type === "input" || event.type === "change") &&
      "value" in target
    ) {
      const sent = sentValues.get(target) ?? [];
      sent.push(String(target.value));
      if (sent.length > 50) sent.shift();
      sentValues.set(target, sent);
    }

    callHost(bindings.Event, serialize(event, path));
  }

  /**
   * Converts an event to a JSON payload.
   */
  function serialize(event: Event, path: Array<number>): EventPayload {
    const source = event as unknown as Record<string, unknown>;
    const payload: Record<string, unknown> = {
      type: event.type,
      path,
      timeStamp: event.timeStamp,
      target: snapshot(event.target)
    };

    // Copy the plain fields of keyboard, mouse, wheel and input events
    const fields = [
      "key",
      "code",
      "repeat",
      "altKey",
      "ctrlKey",
      "metaKey",
      "shiftKey",
      "button",
      "buttons",
      "clientX",
      "clientY",
      "pageX",
      "pageY",
      "offsetX",
      "offsetY",
      "deltaX",
      "deltaY",
      "deltaZ",
      "deltaMode",
      "data",
      "inputType"
    ];
    for (const field of fields) {
      if (field in event) payload[field] = source[field];
    }

    return payload as unknown as EventPayload;
  }

  /**
   * Converts an event target to a JSON snapshot.
   */
  function snapshot(target: EventTarget | null): EventTargetSnapshot | null {
    if (!(target instanceof Element)) return null;
    const element = target as unknown as Record<string, unknown>;

    const result: EventTargetSnapshot = {
      id: ids.get(target) ?? null,
      tagName: target.tagName,
      name: target.getAttribute("name"),
      scrollTop: target.scrollTop,
      scrollLeft: target.scrollLeft
    };

    // Form element state
    if ("value" in target) result.value = String(element.value);
    if ("checked" in target) result.checked = Boolean(element.checked);
    if ("type" in target) result.type = String(element.type);
    if ("selectedIndex" in target)
      result.selectedIndex = Number(element.selectedIndex);

    return result;
  }

  /**
   * Applies a batch of operations from the host. A failing operation is
   * logged and skipped, so it can not drop the rest of the batch.
   */
  function apply(operations: Array<Operation>): void {
    for (const op of operations) {
      try {
        applyOne(op);
      } catch (error) {
        console.error("Failed to apply operation", op, error);
      }
    }
  }

  // Expose the runtime to the host
  page.__rwr = { apply };

  // Ask the host for the tree once the document is ready
  const ready = () => callHost(bindings.Ready);
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", ready, { once: true });
  } else {
    ready();
  }
}

export { clientRuntime };
