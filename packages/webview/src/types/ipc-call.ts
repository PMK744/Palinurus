/**
 * A call to a bound function, sent from the page by the injected bridge.
 */
interface IpcCall {
  /**
   * The opaque identifier used to settle the call.
   */
  id: string;

  /**
   * The name of the bound function.
   */
  name: string;

  /**
   * The JSON-decoded arguments of the call.
   */
  args: Array<unknown>;
}

export { IpcCall };
