import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * The source directory of this package (`src`).
 */
const PackageSourceDirectory = dirname(dirname(fileURLToPath(import.meta.url)));

export { PackageSourceDirectory };
