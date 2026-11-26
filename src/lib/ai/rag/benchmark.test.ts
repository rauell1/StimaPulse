import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { chunkMarkdown } from "./chunker";

interface BenchmarkCase {
  id: string;
  category: "standard" | "regulation" | "pvsyst";
  question: string;
  expectedKeywords: string[];
}

const benchmark = JSON.parse(
  readFileSync(path.join(process.cwd(), "tests/evals/rag-benchmark.json"), "utf-8"),
) as BenchmarkCase[];

describe("engineering RAG benchmark", () => {
  it("contains 20 domain-specific Kenya and IEC engineering Q&A pairs across all 3 categories", () => {
    expect(benchmark).toHaveLength(20);
    const categories = new Set(benchmark.map((item) => item.category));
    expect(categories).toEqual(new Set(["standard", "regulation", "pvsyst"]));
    for (const item of benchmark) {
      expect(item.question.length).toBeGreaterThan(15);
      expect(item.expectedKeywords.length).toBeGreaterThanOrEqual(2);
    }
  });

  it("preserves benchmark table data intact during Markdown chunking", () => {
    const markdown = [
      "# IEC 60364-5-52 Cable Derating",
      "| Condition | Factor | Notes |",
      "| --- | --- | --- |",
      ...benchmark.map((item) => `| ${item.id} | ${item.category} | ${item.expectedKeywords.join(", ")} |`),
    ].join("\n");

    const chunks = chunkMarkdown(markdown, 500);
    expect(chunks.length).toBeGreaterThan(1);
    const combined = chunks.map((chunk) => chunk.content).join("\n");
    for (const item of benchmark) {
      for (const keyword of item.expectedKeywords) {
        expect(combined).toContain(keyword);
      }
    }
  });
});
