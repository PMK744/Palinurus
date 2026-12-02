/**
 * The compiled Rust addon. This is the only module that loads it.
 */
import { loadNativeBinding } from "./load-native-binding";

const binding = loadNativeBinding();

/**
 * A native window hosting a web view.
 */
const NativeWebview = binding.NativeWebview;
type NativeWebview = InstanceType<typeof NativeWebview>;

/**
 * Processes pending window events for every webview on this thread.
 */
const pumpEvents = binding.pumpEvents;

export { NativeWebview, pumpEvents };
export * from "./native-binding";
