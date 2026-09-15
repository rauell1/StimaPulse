import { describe, expect, it } from "vitest";
import type { TextStreamPart, ToolSet } from "ai";
import { sanitizeDashesTransform, stripProhibitedDashes } from "./sanitize";

const EN_DASH = String.fromCharCode(0x2013);
const EM_DASH = String.fromCharCode(0x2014);

describe("stripProhibitedDashes", () => {
  it("replaces an em dash with a spaced hyphen", () => {
    expect(stripProhibitedDashes(`solar ${EM_DASH} storage`)).toBe(
      "solar - storage",
    );
  });

  it("replaces an en dash with a hyphen", () => {
    expect(stripProhibitedDashes(`7${EN_DASH}30 days`)).toBe("7-30 days");
  });

  it("leaves ordinary hyphens untouched", () => {
    expect(stripProhibitedDashes("well-known off-grid")).toBe(
      "well-known off-grid",
    );
  });

  it("leaves text without any dash unchanged", () => {
    expect(stripProhibitedDashes("no dashes here")).toBe("no dashes here");
  });

  it("produces output that passes a prohibited-dash scan", () => {
    const cleaned = stripProhibitedDashes(
      `a ${EM_DASH} b ${EN_DASH} c${EM_DASH}d`,
    );
    expect(new RegExp(`[${EN_DASH}${EM_DASH}]`).test(cleaned)).toBe(false);
  });
});

describe("sanitizeDashesTransform", () => {
  async function runTransform(chunks: TextStreamPart<ToolSet>[]) {
    const transformer = sanitizeDashesTransform<ToolSet>()({
      tools: {},
      stopStream: () => {},
    });
    const source = new ReadableStream<TextStreamPart<ToolSet>>({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(chunk);
        controller.close();
      },
    });
    const output: TextStreamPart<ToolSet>[] = [];
    const reader = source.pipeThrough(transformer).getReader();
    for (let result = await reader.read(); !result.done; result = await reader.read()) {
      output.push(result.value);
    }
    return output;
  }

  it("strips dashes from text-delta chunks", async () => {
    const output = await runTransform([
      { type: "text-delta", id: "1", text: `solar ${EM_DASH} storage` },
    ]);
    expect(output).toEqual([{ type: "text-delta", id: "1", text: "solar - storage" }]);
  });

  it("passes through non text-delta chunks unchanged", async () => {
    const finishChunk = { type: "finish", finishReason: "stop" };
    const output = await runTransform([finishChunk as unknown as TextStreamPart<ToolSet>]);
    expect(output).toEqual([finishChunk]);
  });
});
