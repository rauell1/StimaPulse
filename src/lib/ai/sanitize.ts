import type { StreamTextTransform, TextStreamPart, ToolSet } from "ai";

/**
 * Strips prohibited em and en dashes from AI-generated text.
 *
 * Language models emit em dashes constantly, so a model instruction alone will
 * not satisfy the project's no-dash rule. Any AI text that gets persisted,
 * displayed as product copy, or streamed to a user (chat included) must pass
 * through here first.
 *
 * The dash characters are derived from their code points (0x2013 en, 0x2014 em, 0x00AD soft hyphen)
 * so this source file never contains the prohibited literals.
 */
const EN_DASH = String.fromCharCode(0x2013);
const EM_DASH = String.fromCharCode(0x2014);
const SOFT_HYPHEN = String.fromCharCode(0x00AD);

export function stripProhibitedDashes(text: string): string {
  let out = "";
  for (const character of text) {
    if (character === SOFT_HYPHEN) continue;
    out += character === EN_DASH || character === EM_DASH ? "-" : character;
  }
  return out;
}

/**
 * Stream transform (for `streamText`'s `experimental_transform`) that runs
 * every text delta through `stripProhibitedDashes` before it reaches the
 * client. A dash is a single code point, so per-chunk replacement is safe
 * even though chunk boundaries are arbitrary.
 */
export function sanitizeDashesTransform<TOOLS extends ToolSet>(): StreamTextTransform<TOOLS> {
  return () =>
    new TransformStream<TextStreamPart<TOOLS>, TextStreamPart<TOOLS>>({
      transform(chunk, controller) {
        if (chunk.type === "text-delta") {
          controller.enqueue({ ...chunk, text: stripProhibitedDashes(chunk.text) });
        } else {
          controller.enqueue(chunk);
        }
      },
    });
}
