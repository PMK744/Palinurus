import { Bindings, NonBubblingEvents } from "../constants";
import { Namespace, OperationCode, ScriptKind } from "../enums";

import { clientRuntime } from "./client-runtime";

import type { Operation } from "../types";

/**
 * Builds the scripts the renderer evaluates in the page.
 */
class PageScript {
  /**
   * Builds the script that installs the page runtime.
   * @param selector The CSS selector of the root element.
   * @returns The script source.
   */
  public static runtime(selector: string): string {
    // Pass every value the runtime needs as a JSON argument
    const args = [
      OperationCode,
      Namespace,
      ScriptKind,
      selector,
      NonBubblingEvents,
      Bindings
    ]
      .map((value) => JSON.stringify(value))
      .join(", ");

    return `(${clientRuntime.toString()})(${args});`;
  }

  /**
   * Builds the script that applies a batch of operations.
   * @param operations The operations.
   * @returns The script source.
   */
  public static apply(operations: Array<Operation>): string {
    return `window.__rwr && window.__rwr.apply(${JSON.stringify(operations)});`;
  }
}

export { PageScript };
