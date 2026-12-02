import type { IpcCall } from "../types";

/**
 * Encodes and decodes the messages exchanged with the page bridge.
 */
class IpcCodec {
  /**
   * Parses a raw message sent from the page.
   * @param raw The raw JSON message.
   * @returns The parsed call, or null if the message is malformed.
   */
  public static decode(raw: string): IpcCall | null {
    try {
      // Parse the raw message
      const message = JSON.parse(raw);

      // Validate the required fields
      if (typeof message?.id !== "string") return null;
      if (typeof message?.name !== "string") return null;

      // Return the call, defaulting to no arguments
      return {
        id: message.id,
        name: message.name,
        args: Array.isArray(message.args) ? message.args : []
      };
    } catch {
      // The message was not valid JSON
      return null;
    }
  }

  /**
   * Serializes a value to be returned to the page.
   * Errors are encoded as `{ name, message }`, since `JSON.stringify` of an
   * error is `{}`.
   * @param value The value to serialize.
   * @returns The JSON string, or an empty string for `undefined`.
   */
  public static encode(value: unknown): string {
    // Check if the value is an error
    if (value instanceof Error) {
      return JSON.stringify({ name: value.name, message: value.message });
    }

    // Serialize the value, the native side maps "" to undefined
    return JSON.stringify(value) ?? "";
  }
}

export { IpcCodec };
