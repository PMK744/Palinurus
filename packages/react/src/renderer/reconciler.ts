import createReconciler from "react-reconciler";

import { WebviewHostConfig, WebviewHostConfigType } from "./host-config";

/**
 * The React reconciler of the webview renderer.
 *
 * The host config only implements the mutation-mode hooks, the hooks of
 * disabled features (hydration, persistence ...) are never called.
 */
const Reconciler = createReconciler(
  WebviewHostConfig as unknown as WebviewHostConfigType
);

export { Reconciler };
