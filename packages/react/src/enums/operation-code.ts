/**
 * The operations sent from the host renderer to the page runtime.
 * Each operation is encoded as an array, starting with its code.
 */
enum OperationCode {
  /**
   * Removes every node from the root container.
   */
  Clear,

  /**
   * Creates an element.
   */
  Create,

  /**
   * Creates a text node.
   */
  CreateText,

  /**
   * Appends a node to a parent.
   */
  Append,

  /**
   * Inserts a node into a parent, before a sibling.
   */
  Insert,

  /**
   * Removes a node from a parent.
   */
  Remove,

  /**
   * Sets an attribute of an element.
   */
  SetAttribute,

  /**
   * Removes an attribute of an element.
   */
  RemoveAttribute,

  /**
   * Sets a property of an element, such as `value` or `checked`.
   */
  SetProperty,

  /**
   * Sets a style property of an element, an empty value removes it.
   */
  SetStyle,

  /**
   * Sets the content of a text node.
   */
  SetText,

  /**
   * Marks an element as listening to an event type.
   */
  Listen,

  /**
   * Marks an element as no longer listening to an event type.
   */
  Unlisten,

  /**
   * Calls a method of an element, such as `focus`.
   */
  Call,

  /**
   * Defines a client script, so elements can attach it.
   */
  DefineScript,

  /**
   * Runs a client script against an element.
   */
  AttachScript,

  /**
   * Sends new props to a client script attached to an element.
   */
  UpdateScript,

  /**
   * Disposes a client script attached to an element.
   */
  DetachScript
}

export { OperationCode };
