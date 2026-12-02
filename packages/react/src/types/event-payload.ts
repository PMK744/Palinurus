/**
 * A snapshot of the element an event was dispatched to.
 */
interface EventTargetSnapshot {
  /**
   * The renderer identifier of the element, if it was rendered by React.
   */
  id: number | null;

  /**
   * The upper-case tag name of the element.
   */
  tagName: string;

  /**
   * The `value` of form elements.
   */
  value?: string;

  /**
   * The `checked` state of checkboxes and radio buttons.
   */
  checked?: boolean;

  /**
   * The `name` attribute of the element.
   */
  name?: string | null;

  /**
   * The `type` of input elements.
   */
  type?: string;

  /**
   * The selected index of select elements.
   */
  selectedIndex?: number;

  /**
   * The vertical scroll position of the element.
   */
  scrollTop?: number;

  /**
   * The horizontal scroll position of the element.
   */
  scrollLeft?: number;
}

/**
 * An event sent from the page runtime to the host renderer.
 * Only fields defined on the native event are present.
 */
interface EventPayload {
  /**
   * The native event type, such as `click` or `input`.
   */
  type: string;

  /**
   * The identifiers of the listening elements, from the target outwards.
   */
  path: Array<number>;

  /**
   * The element the event was dispatched to.
   */
  target: EventTargetSnapshot | null;

  /**
   * The time the event was created, in milliseconds.
   */
  timeStamp: number;

  key?: string;
  code?: string;
  repeat?: boolean;
  altKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  button?: number;
  buttons?: number;
  clientX?: number;
  clientY?: number;
  pageX?: number;
  pageY?: number;
  offsetX?: number;
  offsetY?: number;
  deltaX?: number;
  deltaY?: number;
  deltaZ?: number;
  deltaMode?: number;
  data?: string | null;
  inputType?: string;
}

export { EventPayload, EventTargetSnapshot };
