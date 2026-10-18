import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";

const boundaries = (readdirSync(path.join(process.cwd(), "src/app"), { recursive: true }) as string[])
  .filter(file => /(^|[\\/])(global-)?error\.tsx$/.test(file));

it("finds the workspace error boundaries", () => {
  expect(boundaries.length).toBeGreaterThanOrEqual(7);
});

it.each(boundaries)("%s retries with a re-fetch", file => {
  // reset() re-renders with the same server data, so "Try again" after a failed query would fail again.
  const source = readFileSync(path.join(process.cwd(), "src/app", file), "utf-8");
  expect(source).toMatch(/\bretry\b/);
  expect(source).not.toMatch(/\breset\b/);
});
