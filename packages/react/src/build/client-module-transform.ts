import { dirname, resolve } from "node:path";

/**
 * A call to rewrite in a source file.
 */
interface Rewrite {
  /**
   * The start offset of the replaced text.
   */
  start: number;

  /**
   * The end offset of the replaced text.
   */
  end: number;

  /**
   * The absolute path of the client module to bundle.
   */
  path: string;
}

/**
 * Rewrites client module references in a source file so they carry their
 * browser bundle, for executables that can not bundle at runtime:
 *
 * - `defineClientScript(import.meta, ...)` → `defineClientScript({ path, code }, ...)`
 * - `clientModule(new URL("./x.ts", import.meta.url))` → `clientModule({ path, code })`
 *
 * Type arguments (`defineClientScript<Props>(...)`) are supported. Other
 * forms, such as a variable holding the URL, are left unchanged.
 */
class ClientModuleTransform {
  /**
   * Matches the start of a call.
   */
  private static readonly callee = /\b(defineClientScript|clientModule)\b/g;

  /**
   * Matches `new URL("<relative path>", import.meta.url)` at a position.
   */
  private static readonly url =
    /new\s+URL\(\s*(["'`])([^"'`]+)\1\s*,\s*import\.meta\.url\s*\)/y;

  /**
   * Rewrites the client module references of a source file.
   * @param source The source code.
   * @param file The absolute path of the file.
   * @param bundles The browser bundles of the client modules, by path.
   * @returns The rewritten source, or null if nothing was rewritten.
   */
  public static transform(
    source: string,
    file: string,
    bundles: ReadonlyMap<string, string>
  ): string | null {
    const rewrites = this.find(source, file);
    if (rewrites.length === 0) return null;

    // Replace from the end, so earlier offsets stay valid
    let result = source;
    for (const rewrite of [...rewrites].reverse()) {
      const code = bundles.get(rewrite.path);
      if (code === undefined) {
        throw new Error(`The client module ${rewrite.path} was not bundled.`);
      }
      const prebundled = JSON.stringify({ path: rewrite.path, code });
      result =
        result.slice(0, rewrite.start) + prebundled + result.slice(rewrite.end);
    }

    return result;
  }

  /**
   * Finds the calls to rewrite.
   * @param source The source code.
   * @param file The absolute path of the file.
   * @returns The rewrites, in source order.
   */
  public static find(source: string, file: string): Array<Rewrite> {
    const rewrites: Array<Rewrite> = [];
    const comments = this.commentRanges(source);
    const inComment = (index: number) =>
      comments.some(([start, end]) => index >= start && index < end);

    for (const match of source.matchAll(this.callee)) {
      // Mentions in comments are not calls
      if (inComment(match.index)) continue;

      // Find the first argument of the call
      const start = this.firstArgument(source, match.index + match[0].length);
      if (start === null) continue;

      // defineClientScript(import.meta, ...) refers to the file itself
      if (match[1] === "defineClientScript") {
        const end = start + "import.meta".length;
        const isMeta = source.startsWith("import.meta", start);
        const next = source[end] ?? "";
        if (isMeta && !/[\w$.]/.test(next)) {
          rewrites.push({ start, end, path: file });
        }
        continue;
      }

      // clientModule(new URL("./x.ts", import.meta.url)) refers to a file
      this.url.lastIndex = start;
      const url = this.url.exec(source);
      if (url && url[2]?.startsWith(".")) {
        rewrites.push({
          start,
          end: start + url[0].length,
          path: resolve(dirname(file), url[2])
        });
      }
    }

    return rewrites;
  }

  /**
   * Finds the comments of a source file, skipping string literals so that
   * `"https://..."` is not taken for a comment.
   * @param source The source code.
   * @returns The [start, end) offsets of each comment.
   */
  private static commentRanges(source: string): Array<[number, number]> {
    const ranges: Array<[number, number]> = [];

    for (let i = 0; i < source.length; i++) {
      const char = source[i];

      // Skip string literals, with their escapes
      if (char === '"' || char === "'" || char === "`") {
        for (i++; i < source.length && source[i] !== char; i++) {
          if (source[i] === "\\") i++;
        }
        continue;
      }

      // Line comments run to the end of the line
      if (char === "/" && source[i + 1] === "/") {
        const end = source.indexOf("\n", i);
        ranges.push([i, end === -1 ? source.length : end]);
        i = end === -1 ? source.length : end;
        continue;
      }

      // Block comments run to the closing */
      if (char === "/" && source[i + 1] === "*") {
        const end = source.indexOf("*/", i + 2);
        ranges.push([i, end === -1 ? source.length : end + 2]);
        i = end === -1 ? source.length : end + 1;
      }
    }

    return ranges;
  }

  /**
   * Skips optional type arguments and the opening parenthesis of a call.
   * @param source The source code.
   * @param index The offset just after the callee name.
   * @returns The offset of the first argument, or null if this is no call.
   */
  private static firstArgument(source: string, index: number): number | null {
    let i = this.skipSpace(source, index);

    // Skip type arguments, which may nest and contain arrow types
    if (source[i] === "<") {
      let depth = 0;
      for (; i < source.length; i++) {
        const char = source[i];
        if (char === "<") depth++;
        else if (char === ">" && source[i - 1] !== "=") depth--;
        if (depth === 0) break;
      }
      i = this.skipSpace(source, i + 1);
    }

    if (source[i] !== "(") return null;
    return this.skipSpace(source, i + 1);
  }

  /**
   * Skips whitespace.
   * @param source The source code.
   * @param index The offset to start at.
   * @returns The offset of the next non-whitespace character.
   */
  private static skipSpace(source: string, index: number): number {
    let i = index;
    while (i < source.length && /\s/.test(source[i] as string)) i++;
    return i;
  }
}

export { ClientModuleTransform };
