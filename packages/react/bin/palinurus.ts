#!/usr/bin/env bun
// palinurus build <entry> --outfile <file> [--target <bun target>] [--minify]
//
// Compiles an app into a single executable, like `bun build --compile`, and
// bundles its client modules at build time so they work in the executable.
import { parseArgs } from "node:util";

import { AppBuilder } from "../src/build";

const usage =
  "Usage: palinurus build <entry> --outfile <file> [--target <bun target>] [--minify]";

const { values, positionals } = parseArgs({
  args: Bun.argv.slice(2),
  allowPositionals: true,
  options: {
    outfile: { type: "string", short: "o" },
    target: { type: "string" },
    minify: { type: "boolean", default: false }
  }
});

const [command, entry] = positionals;
if (command !== "build" || !entry || !values.outfile) {
  console.error(usage);
  process.exit(1);
}

try {
  await AppBuilder.build({
    entry,
    outfile: values.outfile,
    target: values.target ?? null,
    minify: values.minify
  });
  console.log(`Built ${values.outfile}`);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
