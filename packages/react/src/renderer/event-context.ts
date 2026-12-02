import {
  DefaultEventPriority,
  NoEventPriority
} from "react-reconciler/constants";

/**
 * Tracks the update priority and the event being dispatched, which React
 * reads to decide how urgently state updates are rendered.
 */
class EventContext {
  /**
   * The priority React set explicitly, such as inside `flushSync`.
   */
  private static currentPriority: number = NoEventPriority;

  /**
   * The priority of the event being dispatched.
   */
  private static eventPriority: number = DefaultEventPriority;

  /**
   * The type of the event being dispatched, if any.
   */
  public static eventType: string | null = null;

  /**
   * Sets the explicit update priority.
   * @param priority The priority.
   */
  public static setPriority(priority: number): void {
    this.currentPriority = priority;
  }

  /**
   * Gets the explicit update priority.
   * @returns The priority.
   */
  public static getPriority(): number {
    return this.currentPriority;
  }

  /**
   * Resolves the priority of an update scheduled right now.
   * @returns The explicit priority, or the priority of the current event.
   */
  public static resolvePriority(): number {
    return this.currentPriority !== NoEventPriority
      ? this.currentPriority
      : this.eventPriority;
  }

  /**
   * Runs a function while dispatching an event.
   * @param type The native event type.
   * @param priority The priority of the event.
   * @param callback The function to run.
   */
  public static run(
    type: string,
    priority: number,
    callback: () => void
  ): void {
    // Save the previous context, events can be nested
    const previousType = this.eventType;
    const previousPriority = this.eventPriority;

    try {
      // Set the context for the event
      this.eventType = type;
      this.eventPriority = priority;
      callback();
    } finally {
      // Restore the previous context
      this.eventType = previousType;
      this.eventPriority = previousPriority;
    }
  }
}

export { EventContext };
