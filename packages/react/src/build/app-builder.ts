import { DefaultAppBuildProperties } from "../constants";

import { ClientModulePrebundle } from "./client-module-prebundle";

import type { AppBuildProperties } from "../types";

/**
 * Compiles an app into a single executable, like `bun build --compile`, and
 * bundles its client modules at build time so they work in the executable.
 * The native webview addon is embedded as well.
 */
class AppBuilder {
  /**
   * Compiles an app.
   * @param properties The entry, output and build options.
   */
  public static async build(
    properties: Pick<AppBuildProperties, "entry" | "outfile"> &
      Partial<AppBuildProperties>
  ): Promise<void> {
    // Assign the properties with the default properties
    const { entry, outfile, target, minify } = {
      ...DefaultAppBuildProperties,
      ...properties
    };

    // Bundle the client modules first, bundling can not nest
    const paths = await ClientModulePrebundle.collect(entry);
    const bundles = await ClientModulePrebundle.bundle(paths);

    // Compile the app with the bundles swapped in
    const result = await Bun.build({
      entrypoints: [entry],
      minify,
      plugins: [ClientModulePrebundle.rewrite(bundles)],
      compile: {
        outfile,
        ...(target ? { target: target as Bun.Build.CompileTarget } : {})
      }
    });

    // Report the bundler errors
    if (!result.success) {
      const logs = result.logs.map((log) => String(log)).join("\n");
      throw new Error(`Failed to build ${entry}:\n${logs}`);
    }
  }
}

export { AppBuilder };
