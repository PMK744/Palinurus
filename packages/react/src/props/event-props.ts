import { EventAliases } from "../constants";

import type { HostProps } from "../types";

/**
 * A parsed React event prop, such as `onClickCapture`.
 */
interface EventProp {
  /**
   * The native event type.
   */
  type: string;

  /**
   * Whether the handler runs in the capture phase.
   */
  capture: boolean;
}

/**
 * Maps React event props (`onClick`) to native event types (`click`).
 */
class EventProps {
  /**
   * Matches `on` followed by an upper-case letter, and an optional `Capture`.
   */
  private static readonly pattern = /^on([A-Z][A-Za-z]*?)(Capture)?$/;

  /**
   * Parses a prop name as an event prop.
   * @param key The prop name.
   * @returns The parsed event prop, or null if it is not an event prop.
   */
  public static parse(key: string): EventProp | null {
    // Check if the prop is an event prop
    const match = this.pattern.exec(key);
    if (!match) return null;

    // Resolve the native event type
    const name = match[1] as string;
    const type = EventAliases[name] ?? name.toLowerCase();

    return { type, capture: match[2] !== undefined };
  }

  /**
   * Gets the native event types an element listens to.
   * @param props The props of the element.
   * @returns The set of native event types.
   */
  public static types(props: HostProps): Set<string> {
    const types = new Set<string>();

    for (const [key, value] of Object.entries(props)) {
      // Only functions are listeners
      if (typeof value !== "function") continue;

      // Add the native event type of the prop
      const event = this.parse(key);
      if (event) types.add(event.type);
    }

    return types;
  }

  /**
   * Gets the handlers of an element for an event type and phase.
   * @param props The props of the element.
   * @param type The native event type.
   * @param capture Whether to get capture phase handlers.
   * @returns The matching handlers.
   */
  public static handlers(
    props: HostProps,
    type: string,
    capture: boolean
  ): Array<(event: unknown) => unknown> {
    const handlers: Array<(event: unknown) => unknown> = [];

    for (const [key, value] of Object.entries(props)) {
      // Only functions are listeners
      if (typeof value !== "function") continue;

      // Check if the prop matches the type and phase
      const event = this.parse(key);
      if (event?.type === type && event.capture === capture) {
        handlers.push(value as (event: unknown) => unknown);
      }
    }

    return handlers;
  }
}

export { EventProps, EventProp };
