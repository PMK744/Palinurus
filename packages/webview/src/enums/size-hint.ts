/**
 * How a window size is interpreted.
 * Values match the native `SizeHint` enum in the Rust crate.
 */
enum SizeHint {
  /**
   * Width and height are the default size.
   */
  None,

  /**
   * Width and height are the minimum bounds.
   */
  Min,

  /**
   * Width and height are the maximum bounds.
   */
  Max,

  /**
   * The window size can not be changed by the user.
   */
  Fixed
}

export { SizeHint };
