import {
  ContinuousEventPriority,
  DiscreteEventPriority
} from "react-reconciler/constants";

import { DiscreteEvents } from "../constants";
import { EventProps } from "../props";
import { EventContext, Reconciler } from "../renderer";

import { SyntheticEvent } from "./synthetic-event";

import type { HostContainer, HostElement } from "../nodes";
import type { EventPayload } from "../types";

/**
 * Dispatches events from the page to React handlers, with React's capture
 * and bubble phases.
 */
class EventDispatcher {
  /**
   * The container whose elements receive the events.
   */
  private readonly container: HostContainer;

  /**
   * Creates a new event dispatcher.
   * @param container The container whose elements receive the events.
   */
  public constructor(container: HostContainer) {
    this.container = container;
  }

  /**
   * Dispatches an event sent from the page.
   * @param payload The native event sent from the page.
   */
  public dispatch(payload: EventPayload): void {
    // Resolve the listening elements, from the target outwards
    const path = payload.path
      .map((id) => this.container.elements.get(id))
      .filter((element): element is HostElement => element !== undefined);
    if (path.length === 0) return;

    // Create the event and resolve its priority
    const event = new SyntheticEvent(payload);
    const priority = DiscreteEvents.has(payload.type)
      ? DiscreteEventPriority
      : ContinuousEventPriority;

    EventContext.run(payload.type, priority, () => {
      // Capture phase, from the outermost element inwards
      for (const element of [...path].reverse()) {
        this.invoke(element, event, true);
        if (event.isPropagationStopped()) return;
      }

      // Bubble phase, from the target outwards
      for (const element of path) {
        this.invoke(element, event, false);
        if (event.isPropagationStopped()) return;
      }
    });

    // Render discrete updates right away, like react-dom
    if (priority === DiscreteEventPriority) Reconciler.flushSyncWork();
  }

  /**
   * Calls the handlers of an element for an event.
   * @param element The element.
   * @param event The event.
   * @param capture Whether to call capture phase handlers.
   */
  private invoke(
    element: HostElement,
    event: SyntheticEvent,
    capture: boolean
  ): void {
    const handlers = EventProps.handlers(element.props, event.type, capture);

    for (const handler of handlers) {
      try {
        // Call the handler with the element as the current target
        event.currentTarget = element;
        handler(event);
      } catch (reason) {
        // Report the error without breaking other handlers
        console.error(reason);
      }
    }
  }
}

export { EventDispatcher };
