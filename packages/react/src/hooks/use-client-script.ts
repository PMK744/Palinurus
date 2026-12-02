import { useEffect, useId, useRef } from "react";

import { HostElement } from "../nodes";
import { ScriptRegistry } from "../scripts";

import type { RefObject } from "react";
import type { ClientScriptSource } from "../scripts";

/**
 * Options for `useClientScript`.
 */
interface ClientScriptOptions {
  /**
   * Called in Bun with each message the script sends with `context.send`.
   * @param data The message.
   */
  onMessage?(data: any): void;
}

/**
 * Runs a client script in the page against the element of a ref, such as a
 * `<canvas>` for WebGL. The script runs at full speed in the page, while the
 * component keeps running in Bun: `props` are sent to the script when they
 * change, and the script can send messages back.
 *
 * Define inline scripts at module level, not inside the component: they are
 * sent to the page as source, so they can not use outer variables.
 *
 * ```tsx
 * const spin: ClientScript<{ speed: number }, HTMLCanvasElement> = (canvas, context) => {
 *   const gl = canvas.getContext("webgl2");
 *   // ...draw with context.props.speed every frame...
 * };
 *
 * function Scene({ speed }: { speed: number }) {
 *   const canvas = useRef<HTMLCanvasElement>(null);
 *   useClientScript(canvas, spin, { speed });
 *   return <canvas ref={canvas} width={640} height={480} />;
 * }
 * ```
 *
 * @param ref The ref of the element the script runs against.
 * @param script An inline client script, a script imported from a module
 * that uses `defineClientScript`, or a `clientModule`.
 * @param props JSON-serializable props sent to the script, typed by it.
 * @param options Options, such as `onMessage`.
 */
function useClientScript<P>(
  ref: RefObject<unknown>,
  script: ClientScriptSource<P>,
  props: NoInfer<P>,
  options?: ClientScriptOptions
): void {
  // A stable key for this hook on the element
  const key = useId();
  const scriptId = ScriptRegistry.identify(script);

  // The latest props and message handler, read when the script attaches
  const latest = useRef({ props, onMessage: options?.onMessage });
  latest.current = { props, onMessage: options?.onMessage };

  // Attach the script when the element or the script changes
  useEffect(() => {
    // Check that the ref points to a rendered element
    const element = ref.current;
    if (!(element instanceof HostElement)) {
      console.error(
        "useClientScript: the ref must be attached to an element, such as <canvas ref={ref} />."
      );
      return;
    }

    let attached = false;
    let cancelled = false;

    // Prepare the script, bundling modules on first use
    Promise.resolve(ScriptRegistry.prepare(script)).then(
      (prepared) => {
        if (cancelled) return;
        element.attachScript(key, prepared, latest.current.props, (data) =>
          latest.current.onMessage?.(data)
        );
        attached = true;
      },
      (error: unknown) => console.error(error)
    );

    return () => {
      cancelled = true;
      if (attached) element.detachScript(key);
    };
    // The script is identified by scriptId, so new function objects with the
    // same source do not re-attach
  }, [ref, scriptId, key]);

  // Send the props to the script when they change
  useEffect(() => {
    const element = ref.current;
    if (element instanceof HostElement) element.updateScript(key, props);
  });
}

export { useClientScript, ClientScriptOptions };
