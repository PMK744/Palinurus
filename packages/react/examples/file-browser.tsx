// Components run in Bun, so they can use Node APIs directly, no bindings.
import { readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

import { useMemo, useState } from "react";

import { ReactWebview } from "../src";

const css = `
  body { font-family: system-ui; margin: 0; }
  header { padding: 12px 16px; background: #222; color: #fff; display: flex; gap: 8px; }
  input { flex: 1; }
  li { padding: 4px 16px; cursor: pointer; list-style: none; }
  li:hover { background: #eef; }
  ul { margin: 0; padding: 8px 0; }
`;

function FileBrowser() {
  const [directory, setDirectory] = useState(resolve("."));
  const [filter, setFilter] = useState("");

  // Read the directory on the host
  const entries = useMemo(() => {
    try {
      return readdirSync(directory).map((name) => ({
        name,
        isDirectory: statSync(join(directory, name)).isDirectory()
      }));
    } catch {
      return [];
    }
  }, [directory]);

  const visible = entries.filter((entry) =>
    entry.name.toLowerCase().includes(filter.toLowerCase())
  );

  return (
    <>
      <header>
        <button onClick={() => setDirectory(dirname(directory))}>Up</button>
        <input
          placeholder="Filter"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
        />
      </header>
      <p style={{ padding: "0 16px", color: "#666" }}>{directory}</p>
      <ul>
        {visible.map((entry) => (
          <li
            key={entry.name}
            onDoubleClick={() => {
              if (!entry.isDirectory) return;
              setDirectory(join(directory, entry.name));
              setFilter("");
            }}
          >
            {entry.isDirectory ? "📁" : "📄"} {entry.name}
          </li>
        ))}
      </ul>
    </>
  );
}

const webview = new ReactWebview({
  title: "File browser",
  document: { css }
});
webview.render(<FileBrowser />);
await webview.run();
