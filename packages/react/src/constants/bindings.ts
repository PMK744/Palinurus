/**
 * The names of the functions the page runtime calls on the host.
 */
const Bindings = {
  /**
   * Called when the page runtime is ready to receive the tree.
   */
  Ready: "__rwr_ready",

  /**
   * Called for every event with a React listener.
   */
  Event: "__rwr_event"
} as const;

export { Bindings };
