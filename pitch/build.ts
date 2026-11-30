// Fills the deck's numbers from the latest eval run, so the slides never drift from the evidence.
// Usage: node pitch/build.ts   (after node eval/run-eval.ts)
// Reads pitch/deck.template.html + eval/results.json, writes pitch/index.html.
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const template = readFileSync(new URL("./deck.template.html", import.meta.url), "utf8");
const { summary, results } = JSON.parse(readFileSync(new URL("../eval/results.json", import.meta.url), "utf8"));
const sample = results.find((r: { file: string }) => r.file.startsWith("01-"));
// Headline numbers come from Gemini-written outputs only. Notes Claude wrote by hand (when the free quota ran out)
// exercise the app but would flatter the model, so they are mentioned in the fine print and not counted.
type Row = { file: string; model?: string; gradeBefore: number; gradeAfter: number; jargonBefore: number; jargonAfter: number; lines: number; traced: number; close: number; untraced: number };
const gem: Row[] = results.filter((r: Row) => r.model !== "claude");
const handWritten = results.length - gem.length;
const avg = (k: keyof Row) => Math.round((gem.reduce((n, r) => n + (r[k] as number), 0) / gem.length) * 10) / 10;
const sum = (k: keyof Row) => gem.reduce((n, r) => n + (r[k] as number), 0);
const gemLines = sum("lines");
const gemTraced = sum("traced") + sum("close");

const NAMES: Record<string, string> = {
  "01-gastroenteritis-sample": "gastroenteritis",
  "02-bronchiolitis": "bronchiolitis",
  "03-croup": "croup",
  "04-asthma": "asthma",
  "05-febrile-seizure": "febrile seizure",
  "06-uti": "UTI",
  "07-forearm-fracture": "wrist fracture",
  "08-appendicectomy": "appendicectomy",
  "09-head-injury": "head injury",
  "10-cellulitis": "cellulitis",
};
const names = gem.map((r: { file: string }) => NAMES[r.file.replace(".txt", "")] ?? r.file);
const list = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0];
const words = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const count = (n: number) => (n <= 10 ? words[n][0].toUpperCase() + words[n].slice(1) : String(n));

const values: Record<string, string> = {
  __S_GRADE__: String(sample?.gradeBefore ?? "?"),
  __S_JARGON__: String(sample?.jargonBefore ?? "?"),
  __NOTES__: count(gem.length),
  __NOTES_NUM__: String(gem.length),
  __LINES__: String(gemLines),
  __TRACED_PCT__: String(Math.round((gemTraced / gemLines) * 100)),
  __GRADE_BEFORE__: String(avg("gradeBefore")),
  __GRADE_AFTER__: String(avg("gradeAfter")),
  __JARGON_BEFORE__: String(sum("jargonBefore")),
  __JARGON_AFTER__: String(sum("jargonAfter")),
  __UNTRACED__: String(sum("untraced")),
  __UNTRACED_LABEL__:
    sum("untraced") === 1
      ? "line PediBrief couldn't trace, flagged for the nurse instead of shown as fact"
      : "lines PediBrief couldn't trace, flagged for the nurse instead of shown as fact",
  __NOTE_LIST__: handWritten
    ? `${list}, run through Gemini. ${count(handWritten)} more notes (${results.length} in all) were written by hand with the same prompt to test the rest of the app and are not counted here`
    : `${list}, run through Gemini`,
  // Slide 6 uses the translated sheet once it exists (node shoot.mjs ... translate), otherwise the phone view of the language picker
  __LANG_SHOT__: existsSync(new URL("./assets/05-vietnamese.png", import.meta.url))
    ? `<div class="right"><img class="shot reveal d2 tilt-r" src="assets/05-vietnamese.png" alt="The care sheet in Vietnamese with English underneath each line"></div>`
    : `<div class="right phone"><img class="shot reveal d2 tilt-r" src="assets/15-mobile-sheet.png" alt="The care sheet on a phone with the language picker and Read aloud"></div>`,
};

let html = template;
for (const [token, value] of Object.entries(values)) html = html.split(token).join(value);
const left = html.match(/__[A-Z_]+__/g);
if (left) throw new Error(`Unfilled tokens: ${[...new Set(left)].join(", ")}`);
writeFileSync(new URL("./index.html", import.meta.url), html);
console.log(`pitch/index.html built from ${gem.length} Gemini notes (${handWritten} hand-written not counted)`);
