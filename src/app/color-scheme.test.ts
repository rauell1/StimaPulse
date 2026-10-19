import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";

const css = readFileSync(path.join(process.cwd(), "src/app/globals.css"), "utf-8");
const block = (selector: string) => {
  const start = css.indexOf(`${selector} {`);
  return css.slice(start, css.indexOf("}", start));
};
const tokens = (text: string) => Object.fromEntries([...text.matchAll(/--([\w-]+):([^;]+);/g)].map(m => [m[1], m[2].trim()]));

it("keeps .theme-light colour tokens identical to the light :root values", () => {
  const root = tokens(block(":root"));
  const light = tokens(block(".theme-light"));
  expect(Object.keys(light).length).toBeGreaterThan(30);
  for (const [name, value] of Object.entries(light)) expect([name, value]).toEqual([name, root[name]]);
});

it("gives every colour token that dark mode changes a light value", () => {
  const darkStart = css.indexOf("@media screen and (prefers-color-scheme:dark)");
  const dark = tokens(css.slice(darkStart, css.indexOf("}\n}", darkStart)));
  const light = tokens(block(".theme-light"));
  expect(Object.keys(dark).length).toBeGreaterThan(20);
  for (const name of Object.keys(dark)) expect(light, name).toHaveProperty(name);
});
