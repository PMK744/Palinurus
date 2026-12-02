import { Namespace, OperationCode } from "../enums";
import { PropDiffer, StyleConverter } from "../props";

import { HostParent } from "./host-parent";

import type { HostProps, PreparedScript } from "../types";
import type { HostContainer } from "./host-container";

/**
 * A client script attached to an element.
 */
interface ScriptAttachment {
  /**
   * The prepared script.
   */
  script: PreparedScript;

  /**
   * The latest props, as JSON, used to skip unchanged updates.
   */
  json: string;

  /**
   * The latest props.
   */
  props: unknown;

  /**
   * Called with messages the script sends.
   */
  onMessage: (data: unknown) => void;
}

/**
 * Represents an element, such as a `<div>`.
 *
 * This is also the public instance React hands to refs, so `ref.current`
 * exposes the methods below (`focus`, `blur`, `click` ...).
 */
class HostElement extends HostParent {
  /**
   * The tag name of the element, such as `div`.
   */
  public readonly type: string;

  /**
   * The namespace of the element.
   */
  public readonly namespace: Namespace;

  /**
   * The current props of the element.
   */
  public props: HostProps;

  /**
   * Whether the element is hidden by a suspended boundary.
   */
  public hidden = false;

  /**
   * The client scripts attached to the element, keyed by attachment key.
   */
  public readonly scripts = new Map<string, ScriptAttachment>();

  /**
   * Method calls made before the element was created in the page, such as
   * `focus()` from a mount effect while the page is still loading. They run
   * once, right after the element is created.
   */
  private pendingCalls: Array<[method: string, args: Array<unknown>]> = [];

  /**
   * The upper-case tag name, like `HTMLElement.tagName`.
   */
  public get tagName(): string {
    return this.type.toUpperCase();
  }

  /**
   * Creates a new element.
   * @param container The root container the element belongs to.
   * @param type The tag name of the element.
   * @param namespace The namespace of the element.
   * @param props The initial props of the element.
   */
  public constructor(
    container: HostContainer,
    type: string,
    namespace: Namespace,
    props: HostProps
  ) {
    super(container);
    this.type = type;
    this.namespace = namespace;
    this.props = props;
  }

  public mount(): void {
    // Create the element and register it for events
    this.mounted = true;
    this.container.register(this);
    this.send([OperationCode.Create, this.id, this.type, this.namespace]);

    // Create the children first, so a <select> value can match an option
    this.mountChildren();

    // Apply the props
    const operations = PropDiffer.diff(
      this.id,
      this.namespace,
      {},
      this.props,
      true
    );
    for (const operation of operations) this.send(operation);

    // Re-apply the hidden state
    if (this.hidden) {
      this.send([OperationCode.SetStyle, this.id, "display", "none"]);
    }

    // Re-attach the client scripts, after the props they may rely on
    for (const [key, attachment] of this.scripts) {
      this.sendAttach(key, attachment);
    }

    // Run the method calls made before the element existed in the page
    for (const [method, args] of this.pendingCalls.splice(0)) {
      this.call(method, ...args);
    }
  }

  public override unmount(): void {
    this.container.unregister(this);
    super.unmount();
  }

  /**
   * Applies new props to the element.
   * @param props The new props.
   */
  public update(props: HostProps): void {
    // Swap the props
    const previous = this.props;
    this.props = props;

    // Send the differences to the page
    if (!this.mounted) return;
    const operations = PropDiffer.diff(
      this.id,
      this.namespace,
      previous,
      props,
      false
    );
    for (const operation of operations) this.send(operation);
  }

  /**
   * Hides or shows the element.
   * @param hidden Whether the element is hidden.
   */
  public setHidden(hidden: boolean): void {
    this.hidden = hidden;

    // Restore the display style from the props when shown
    const style = this.props.style as Record<string, unknown> | undefined;
    const display = hidden
      ? "none"
      : StyleConverter.value("display", style?.display);
    this.send([OperationCode.SetStyle, this.id, "display", display]);
  }

  /**
   * Attaches a client script to the element.
   * @param key The attachment key, unique per element.
   * @param script The prepared script.
   * @param props The initial props of the script.
   * @param onMessage Called with messages the script sends.
   */
  public attachScript(
    key: string,
    script: PreparedScript,
    props: unknown,
    onMessage: (data: unknown) => void
  ): void {
    const json = JSON.stringify(props);
    const attachment = { script, json, props, onMessage };
    this.scripts.set(key, attachment);
    this.sendAttach(key, attachment);
  }

  /**
   * Sends new props to an attached client script, if they changed.
   * @param key The attachment key.
   * @param props The new props.
   */
  public updateScript(key: string, props: unknown): void {
    const attachment = this.scripts.get(key);
    if (!attachment) return;

    // Skip props that serialize the same
    const json = JSON.stringify(props);
    if (json === attachment.json) return;

    attachment.json = json;
    attachment.props = props;
    this.send([OperationCode.UpdateScript, this.id, key, props]);
  }

  /**
   * Detaches a client script, disposing it in the page.
   * @param key The attachment key.
   */
  public detachScript(key: string): void {
    if (!this.scripts.delete(key)) return;
    this.send([OperationCode.DetachScript, this.id, key]);
  }

  /**
   * Sends a client script attachment to the page, defining the script first.
   * @param key The attachment key.
   * @param attachment The attachment.
   */
  private sendAttach(key: string, attachment: ScriptAttachment): void {
    if (!this.mounted) return;
    this.container.defineScript(attachment.script);
    this.send([
      OperationCode.AttachScript,
      this.id,
      key,
      attachment.script.id,
      attachment.props
    ]);
  }

  /**
   * Focuses the element in the page.
   */
  public focus(): void {
    this.call("focus");
  }

  /**
   * Removes focus from the element in the page.
   */
  public blur(): void {
    this.call("blur");
  }

  /**
   * Clicks the element in the page.
   */
  public click(): void {
    this.call("click");
  }

  /**
   * Selects the text of an input element in the page.
   */
  public select(): void {
    this.call("select");
  }

  /**
   * Scrolls the element into view in the page.
   * @param options The scroll options.
   */
  public scrollIntoView(options?: boolean | ScrollIntoViewOptions): void {
    this.call("scrollIntoView", options);
  }

  /**
   * Calls a method of the element in the page.
   * @param method The name of the method.
   * @param args The arguments of the method.
   */
  public call(method: string, ...args: Array<unknown>): void {
    // Keep the call until the element is created in the page
    if (!this.mounted) {
      this.pendingCalls.push([method, args]);
      return;
    }
    this.send([OperationCode.Call, this.id, method, args]);
  }
}

export { HostElement, ScriptAttachment };
