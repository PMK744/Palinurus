/**
 * Sets the version of every publishable package, for CI publishing.
 *
 *   bun scripts/version.ts dev <run>      0.1.0 -> 0.1.0-dev.<run>  (npm tag "dev")
 *   bun scripts/version.ts release <tag>  v0.1.0 -> 0.1.0          (npm tag "latest")
 *   bun scripts/version.ts ci             picks one of the above from the
 *                                         GitHub Actions environment
 *
 * The base version is the `version` of packages/webview/package.json, which
 * is the next version to be released. Every package is published with the
 * same version, and `workspace:*` dependencies are pinned to it.
 *
 * When the per-platform packages exist (packages/webview/npm/*, created by
 * `napi create-npm-dirs`), they are versioned too and added to the
 * `optionalDependencies` of @palinurus/webview, so installs pull the binary
 * for the current platform.
 *
 * Prints the resolved version and npm tag as `key=value` lines, so the
 * output can be appended to `$GITHUB_OUTPUT`.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/**
 * The packages to version, in publishing order.
 */
const Packages = ["packages/webview", "packages/react"];

/**
 * The package that ships the native addon, and its per-platform packages.
 */
const NativePackage = "packages/webview";
const NativePlatformsDirectory = join(NativePackage, "npm");

/**
 * Matches a full release version, such as `1.2.3`.
 */
const ReleasePattern = /^\d+\.\d+\.\d+$/;

/**
 * A package.json file, limited to the fields this script touches.
 */
interface PackageJson {
  name: string;
  version: string;
  repository?: { url?: string } | string;
  dependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
}

/**
 * Reads a package.json file.
 * @param directory The package directory.
 * @returns The parsed package.json.
 */
function readPackage(directory: string): PackageJson {
  return JSON.parse(readFileSync(join(directory, "package.json"), "utf8"));
}

/**
 * Writes a package.json file.
 * @param directory The package directory.
 * @param pkg The package.json contents.
 */
function writePackage(directory: string, pkg: PackageJson): void {
  writeFileSync(
    join(directory, "package.json"),
    `${JSON.stringify(pkg, null, 2)}\n`
  );
}

/**
 * Resolves the version and npm tag to publish.
 * @param mode Either `dev` or `release`.
 * @param value The run number for `dev`, the git tag for `release`.
 * @returns The version and npm dist-tag.
 */
function resolveVersion(
  mode: string,
  value: string
): { version: string; tag: string } {
  // Check if the version is a development build
  if (mode === "dev") {
    if (!/^\d+$/.test(value)) throw new Error(`Invalid run number "${value}".`);

    const base = readPackage(Packages[0] as string).version;
    if (!ReleasePattern.test(base)) {
      throw new Error(`Base version "${base}" must be a full semver (x.y.z).`);
    }

    return { version: `${base}-dev.${value}`, tag: "dev" };
  }

  // Check if the version is a release
  if (mode === "release") {
    const version = value.replace(/^refs\/tags\//, "").replace(/^v/, "");
    if (!ReleasePattern.test(version)) {
      throw new Error(`Release tag "${value}" must look like v1.2.3.`);
    }

    return { version, tag: "latest" };
  }

  throw new Error(`Unknown mode "${mode}", expected "dev" or "release".`);
}

/**
 * Checks that a package names its repository. npm provenance rejects
 * packages whose `repository.url` does not match the publishing repository.
 * @param pkg The package.json contents.
 */
function assertRepository(pkg: PackageJson): void {
  const url =
    typeof pkg.repository === "string" ? pkg.repository : pkg.repository?.url;
  if (!url) throw new Error(`${pkg.name} has no "repository.url".`);
}

/**
 * Lists the per-platform package directories, if they were created.
 * @returns The directories, empty when `napi create-npm-dirs` has not run.
 */
function platformPackages(): Array<string> {
  if (!existsSync(NativePlatformsDirectory)) return [];

  return readdirSync(NativePlatformsDirectory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => join(NativePlatformsDirectory, entry.name));
}

/**
 * Resolves the mode and value from the GitHub Actions environment: releases
 * use the release tag, every other event uses the run number.
 * @returns The mode and value.
 */
function fromGitHubActions(): [string, string] {
  const event = process.env.GITHUB_EVENT_NAME;
  if (!event) throw new Error("The ci mode only runs in GitHub Actions.");

  return event === "release"
    ? ["release", process.env.GITHUB_REF_NAME ?? ""]
    : ["dev", process.env.GITHUB_RUN_NUMBER ?? ""];
}

// Resolve the version from the arguments
const args = process.argv.slice(2);
const [mode = "", value = ""] = args[0] === "ci" ? fromGitHubActions() : args;
const { version, tag } = resolveVersion(mode, value);
const names = new Set(Packages.map((directory) => readPackage(directory).name));

// Version the per-platform packages
const platforms = platformPackages().map((directory) => {
  const pkg = readPackage(directory);
  assertRepository(pkg);
  pkg.version = version;
  writePackage(directory, pkg);
  return pkg.name;
});

for (const directory of Packages) {
  const pkg = readPackage(directory);

  // Set the version of the package
  assertRepository(pkg);
  pkg.version = version;

  // Depend on the per-platform packages of the native addon
  if (directory === NativePackage && platforms.length > 0) {
    pkg.optionalDependencies = Object.fromEntries(
      platforms.sort().map((name) => [name, version])
    );
  }

  // Pin dependencies on the other packages to the same version
  for (const field of [
    "dependencies",
    "peerDependencies",
    "optionalDependencies"
  ] as const) {
    for (const name of Object.keys(pkg[field] ?? {})) {
      if (names.has(name))
        (pkg[field] as Record<string, string>)[name] = version;
    }
  }

  writePackage(directory, pkg);
}

console.log(`version=${version}`);
console.log(`tag=${tag}`);
