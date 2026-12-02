import { Namespace } from "../enums";

/**
 * The context React passes down while creating host elements.
 */
interface HostContext {
  /**
   * The namespace new elements are created in.
   */
  namespace: Namespace;
}

export { HostContext };
