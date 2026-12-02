/**
 * The exports of the compiled Rust addon, typed by the declarations napi
 * generates into `native/index.d.ts` (committed, so no build is needed to
 * type check).
 */
type NativeBinding = typeof import("../../native/index.js");

export { NativeBinding };
