/**
 * Strips prohibited em and en dashes from AI-generated text.
 *
 * Language models emit em dashes constantly, so a model instruction alone will
 * not satisfy the project's no-dash rule. Any AI text that gets persisted or
 * displayed as product copy (for example drafted marketing email) must pass
 * through here first. Streaming assistant chat is exempt because it is not
 * persisted as source or brand copy.
 *
 * The dash characters are derived from their code points (0x2013 en, 0x2014 em)
 * so this source file never contains the prohibited literals.
 */
const EN_DASH = String.fromCharCode(0x2013);
const EM_DASH = String.fromCharCode(0x2014);

export function stripProhibitedDashes(text: string): string {
  let out = "";
  for (const character of text) {
    out += character === EN_DASH || character === EM_DASH ? "-" : character;
  }
  return out;
}
