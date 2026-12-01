/**
 * Prompt registry. To change a prompt, copy e.g. cards.v1.ts → cards.v2.ts,
 * edit it, and point the import below at the new file. Every deck stores the
 * versions that produced it (decks.prompt_versions), so outputs can be
 * compared across prompt versions later.
 */
import * as concepts from "./concepts.v2";
import * as cards from "./cards.v2";
import * as regenerate from "./regenerate.v1";
import * as vision from "./vision.v1";

export const prompts = { concepts, cards, regenerate, vision };

export const promptVersions = {
  concepts: concepts.version,
  cards: cards.version,
  regenerate: regenerate.version,
  vision: vision.version,
};

/** Fill {{placeholders}}. Unknown placeholders throw so typos fail loudly. */
export function render(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
    if (!(key in vars)) throw new Error(`Missing prompt variable: ${key}`);
    return String(vars[key]);
  });
}
