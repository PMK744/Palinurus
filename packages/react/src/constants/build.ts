import { AppBuildProperties } from "../types";

/**
 * The default build properties, apart from the entry and output.
 */
const DefaultAppBuildProperties: Omit<AppBuildProperties, "entry" | "outfile"> =
  {
    target: null,
    minify: false
  };

export { DefaultAppBuildProperties };
