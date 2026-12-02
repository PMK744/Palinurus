import type { ScriptKind } from "../enums";

/**
 * The context a client script receives in the page.
 */
interface ClientScriptContext<P> {
  /**
   * The latest props sent from the component.
   */
  readonly props: P;

  /**
   * Sends a JSON-serializable message to the component's `onMessage`.
   * @param data The message.
   */
  send(data: unknown): void;
}

/**
 * The object a client script may return to receive updates and clean up.
 */
interface ClientScriptInstance<P> {
  /**
   * Called when the component renders with different props.
   * @param props The new props.
   */
  update?(props: P): void;

  /**
   * Called when the component unmounts or the element is removed.
   */
  dispose?(): void;
}

/**
 * A function that runs in the page against an element, such as a canvas.
 *
 * Inline scripts are sent to the page as source, so they must be
 * self-contained: no imports and no references to outer variables. Use a
 * client module (`clientModule`) to import code or packages.
 */
type ClientScript<P = any, E extends Element = any> = (
  element: E,
  context: ClientScriptContext<P>
) => ClientScriptInstance<P> | void;

/**
 * A client script ready to be sent to the page.
 */
interface PreparedScript {
  /**
   * The identifier of the script, stable for the same source.
   */
  id: string;

  /**
   * How the script is delivered.
   */
  kind: ScriptKind;

  /**
   * The source: a function expression, or an ES module.
   */
  code: string;
}

/**
 * A message from a client script, sent from the page.
 */
interface ScriptMessage {
  /**
   * The renderer identifier of the element.
   */
  id: number;

  /**
   * The attachment key of the script on the element.
   */
  key: string;

  /**
   * The message data, when the script called `send`.
   */
  data?: unknown;

  /**
   * The error message, when the script threw.
   */
  error?: string;
}

export {
  ClientScriptContext,
  ClientScriptInstance,
  ClientScript,
  PreparedScript,
  ScriptMessage
};
