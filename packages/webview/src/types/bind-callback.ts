/**
 * A host function exposed to the page as `await window[name](...args)`.
 * The arguments and the (awaited) return value are passed as JSON.
 */
type BindCallback = (...args: Array<any>) => unknown;

/**
 * A low-level binding handler.
 * Each call must be settled with `Webview.return(id, status, json)`.
 */
type RawBindCallback = (id: string, args: Array<unknown>) => void;

export { BindCallback, RawBindCallback };
