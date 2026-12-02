/**
 * The XML namespace an element is created in.
 */
enum Namespace {
  /**
   * A regular HTML element.
   */
  Html,

  /**
   * An SVG element, inside of an `<svg>`.
   */
  Svg,

  /**
   * A MathML element, inside of a `<math>`.
   */
  MathMl
}

export { Namespace };
