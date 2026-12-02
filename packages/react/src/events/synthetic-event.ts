import type { HostElement } from "../nodes";
import type { EventPayload, EventTargetSnapshot } from "../types";

/**
 * The event object passed to React event handlers.
 *
 * It mirrors the common fields of React's synthetic events. The native event
 * already happened in the page, so `preventDefault` can not cancel it; the
 * page runtime cancels form submits and link clicks that have a handler.
 */
class SyntheticEvent {
  /**
   * The native event sent from the page.
   */
  public readonly nativeEvent: EventPayload;

  /**
   * The native event type, such as `click` or `input`.
   */
  public readonly type: string;

  /**
   * A snapshot of the element the event was dispatched to.
   */
  public readonly target: EventTargetSnapshot | null;

  /**
   * The element whose handler is running.
   */
  public currentTarget: HostElement | null = null;

  /**
   * Whether `preventDefault` was called.
   */
  public defaultPrevented = false;

  /**
   * Whether `stopPropagation` was called.
   */
  private propagationStopped = false;

  /**
   * The time the event was created, in milliseconds.
   */
  public readonly timeStamp: number;

  public readonly key?: string;
  public readonly code?: string;
  public readonly repeat?: boolean;
  public readonly altKey?: boolean;
  public readonly ctrlKey?: boolean;
  public readonly metaKey?: boolean;
  public readonly shiftKey?: boolean;
  public readonly button?: number;
  public readonly buttons?: number;
  public readonly clientX?: number;
  public readonly clientY?: number;
  public readonly pageX?: number;
  public readonly pageY?: number;
  public readonly offsetX?: number;
  public readonly offsetY?: number;
  public readonly deltaX?: number;
  public readonly deltaY?: number;
  public readonly deltaZ?: number;
  public readonly deltaMode?: number;
  public readonly data?: string | null;
  public readonly inputType?: string;

  /**
   * Creates a new synthetic event.
   * @param payload The native event sent from the page.
   */
  public constructor(payload: EventPayload) {
    // Copy the native event fields
    const { path: _path, ...fields } = payload;
    Object.assign(this, fields);

    // Assign the properties
    this.nativeEvent = payload;
    this.type = payload.type;
    this.target = payload.target;
    this.timeStamp = payload.timeStamp;
  }

  /**
   * Marks the event as default prevented.
   */
  public preventDefault(): void {
    this.defaultPrevented = true;
  }

  /**
   * Stops the event from reaching further handlers.
   */
  public stopPropagation(): void {
    this.propagationStopped = true;
  }

  /**
   * Whether `preventDefault` was called.
   * @returns Whether the event is default prevented.
   */
  public isDefaultPrevented(): boolean {
    return this.defaultPrevented;
  }

  /**
   * Whether `stopPropagation` was called.
   * @returns Whether propagation is stopped.
   */
  public isPropagationStopped(): boolean {
    return this.propagationStopped;
  }

  /**
   * Does nothing, events are never pooled.
   */
  public persist(): void {}
}

export { SyntheticEvent };
