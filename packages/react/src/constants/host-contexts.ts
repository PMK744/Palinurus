import { Namespace } from "../enums";
import { HostContext } from "../types";

/**
 * The shared host contexts, one per namespace.
 * React compares contexts by reference, so these are never recreated.
 */
const HostContexts: Record<Namespace, HostContext> = {
  [Namespace.Html]: { namespace: Namespace.Html },
  [Namespace.Svg]: { namespace: Namespace.Svg },
  [Namespace.MathMl]: { namespace: Namespace.MathMl }
};

export { HostContexts };
