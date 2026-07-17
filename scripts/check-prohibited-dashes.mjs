import { readdir, readFile } from "node:fs/promises";
import { extname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../src/", import.meta.url));
const extensions = new Set([".ts", ".tsx", ".css"]);
const failures = [];
async function scan(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) await scan(path);
    else if (extensions.has(extname(entry.name))) {
      const lines = (await readFile(path, "utf8")).split(/\r?\n/u);
      lines.forEach((line, index) => { if (/[\u2013\u2014]/u.test(line)) failures.push(`${relative(root, path)}:${index + 1}`); });
    }
  }
}
await scan(root);
if (failures.length) { console.error("Em and en dashes are prohibited. Use plain punctuation instead:\n" + failures.join("\n")); process.exitCode = 1; }
