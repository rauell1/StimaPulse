import { describe, expect, it } from "vitest";
import { chunkMarkdown } from "./chunker";

describe("chunkMarkdown", () => {
  it("keeps Markdown table rows whole and repeats headers when a table spans chunks", () => {
    const rows = Array.from({ length: 8 }, (_, index) => `| Item ${index} | ${"specification ".repeat(3)} |`);
    const chunks = chunkMarkdown(["| Product | Specification |", "| --- | --- |", ...rows].join("\n"), 200);

    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      const lines = chunk.content.split("\n");
      expect(lines.slice(0, 2)).toEqual(["| Product | Specification |", "| --- | --- |"]);
      expect(lines.slice(2).every((line) => rows.includes(line))).toBe(true);
    }
    expect(chunks.flatMap((chunk) => chunk.content.split("\n").slice(2))).toEqual(rows);
  });

  it("retains section context and splits oversized prose", () => {
    const chunks = chunkMarkdown(`# Scope\n\n${"grounded engineering content ".repeat(20)}`, 200);

    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((chunk) => chunk.section === "Scope")).toBe(true);
  });
});
