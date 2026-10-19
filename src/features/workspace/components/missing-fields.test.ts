import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

describe("MissingFields", () => {
  it("reads validity without firing invalid events while the user types", () => {
    // checkValidity() dispatches `invalid`, which FormWithState handles with a state
    // update and a focus move. Run from the form's input listener, that update flushed
    // before React's onChange and reverted every keystroke in controlled fields.
    const source = fs.readFileSync(path.join(process.cwd(), "src/features/workspace/components/missing-fields.tsx"), "utf-8");
    expect(source).not.toContain("checkValidity(");
    expect(source).not.toContain("reportValidity(");
    expect(source).toContain("validity.valid");
  });
});
