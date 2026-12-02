/**
 * React event names that map to a different native event type.
 * Every other `onXxx` prop maps to the lower-cased name (`onKeyDown` to
 * `keydown`).
 */
const EventAliases: Record<string, string> = {
  // React's onChange fires on every keystroke, like the native input event
  Change: "input",
  DoubleClick: "dblclick",
  // React's onFocus/onBlur bubble, like the native focusin/focusout events
  Focus: "focusin",
  Blur: "focusout"
};

/**
 * Native events that only reach their target, React does not bubble them.
 */
const NonBubblingEvents = [
  "mouseenter",
  "mouseleave",
  "pointerenter",
  "pointerleave",
  "scroll",
  "scrollend",
  "load",
  "error",
  "toggle",
  "play",
  "pause",
  "ended",
  "timeupdate",
  "volumechange"
];

/**
 * Native events dispatched at discrete (synchronous) priority.
 * All other events use continuous priority.
 */
const DiscreteEvents = new Set([
  "beforeinput",
  "change",
  "click",
  "contextmenu",
  "copy",
  "cut",
  "dblclick",
  "focusin",
  "focusout",
  "input",
  "keydown",
  "keypress",
  "keyup",
  "mousedown",
  "mouseup",
  "paste",
  "pointerdown",
  "pointerup",
  "reset",
  "submit",
  "touchend",
  "touchstart"
]);

export { EventAliases, NonBubblingEvents, DiscreteEvents };
