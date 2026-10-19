import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";
import { SERIES_PALETTE } from "./chart-palette";

const read = (file: string) => readFileSync(path.join(process.cwd(), file), "utf-8");
const globals = read("src/app/globals.css");
const workspace = read("src/app/(dashboard)/workspace/workspace.css");
const darkTokens = globals.slice(globals.indexOf("@media screen and (prefers-color-scheme:dark)"));

it.each(Object.entries(SERIES_PALETTE))("keeps the %s series colour the same in TypeScript and CSS", (name, { light, dark }) => {
  expect(globals).toContain(`--series-${name}:${light};`);
  expect(darkTokens).toContain(`--series-${name}:${dark};`);
  for (const attribute of ["fill", "stroke", "stop-color"]) {
    expect(workspace).toContain(`main [${attribute}="${light}" i]{${attribute}:light-dark(${light},${dark})}`);
  }
});
