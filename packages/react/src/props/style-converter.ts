import { UnitlessStyles } from "../constants";

/**
 * Converts React style objects to CSS property names and values.
 */
class StyleConverter {
  /**
   * Converts a React style key to a CSS property name.
   * @param key The style key, such as `backgroundColor` or `--accent`.
   * @returns The CSS property name, such as `background-color`.
   */
  public static property(key: string): string {
    // Custom properties are used as-is
    if (key.startsWith("--")) return key;

    // Convert camelCase to kebab-case, keeping vendor prefixes
    const kebab = key.replace(/[A-Z]/g, (char) => `-${char.toLowerCase()}`);
    return /^(webkit|moz|ms|o)-/.test(kebab) ? `-${kebab}` : kebab;
  }

  /**
   * Converts a React style value to a CSS value.
   * @param key The style key.
   * @param value The style value.
   * @returns The CSS value, an empty string removes the property.
   */
  public static value(key: string, value: unknown): string {
    // Empty values remove the property
    if (value === null || value === undefined || typeof value === "boolean") {
      return "";
    }

    // Numbers get a pixel unit, unless they are unitless
    if (typeof value === "number" && value !== 0) {
      const unitless = key.startsWith("--") || UnitlessStyles.has(key);
      return unitless ? String(value) : `${value}px`;
    }

    return String(value).trim();
  }
}

export { StyleConverter };
