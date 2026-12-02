/**
 * The properties of `AppBuilder.build` and `palinurus build`.
 */
interface AppBuildProperties {
  /**
   * The entry file of the app.
   */
  entry: string;

  /**
   * The path of the executable to write.
   */
  outfile: string;

  /**
   * The Bun compile target, such as `bun-linux-x64`. The current platform
   * when null.
   */
  target: string | null;

  /**
   * Whether to minify the app.
   */
  minify: boolean;
}

export { AppBuildProperties };
