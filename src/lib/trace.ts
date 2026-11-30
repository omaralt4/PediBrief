// Source tracing: checks that every line PediBrief writes can be found in the hospital's note.
// No imports, so the eval script (eval/run-eval.ts) can run it under plain Node.

export type TraceStatus = "found" | "close" | "missing";

export interface Trace {
  status: TraceStatus;
  /** The sentence from the original note that supports this line, when one was found */
  excerpt?: string;
  /** The exact words the model quoted, for highlighting inside the excerpt */
  quote?: string;
}

export interface SummaryTraces {
  simpleExplanation: Trace;
  expectedCourse: Trace;
  whatToDo: Trace[];
  whatNotToDo: Trace[];
  redFlags: Trace[];
  medications: Trace[];
  followUp: Trace[];
}

export interface SummarySources {
  simpleExplanation?: string[];
  expectedCourse?: string[];
  whatToDo?: string[][];
  whatNotToDo?: string[][];
  redFlags?: string[][];
  medications?: string[][];
  followUp?: string[][];
}

const normalize = (s: string) =>
  s
    .toLowerCase()
    .replace(/[‘’“”]/g, "'")
    .replace(/[^a-z0-9/.%' ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const words = (s: string) => normalize(s).split(" ").filter((w) => w.length > 2);

/** Splits the note into sentences, keeping the original text of each for display */
function sentences(source: string): string[] {
  return source
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 3);
}

function bestSentence(quote: string, source: string): { text: string; overlap: number } | null {
  const qWords = words(quote);
  if (qWords.length === 0) return null;
  let best: { text: string; overlap: number } | null = null;
  for (const sentence of sentences(source)) {
    const sWords = new Set(words(sentence));
    const hits = qWords.filter((w) => sWords.has(w)).length;
    const overlap = hits / qWords.length;
    if (!best || overlap > best.overlap) best = { text: sentence, overlap };
  }
  return best;
}

/** Checks one quote against the note */
export function traceQuote(quote: string, source: string): Trace {
  const q = normalize(quote);
  if (q.length < 4 || !source) return { status: "missing" };
  const exact = normalize(source).includes(q);
  const sentence = bestSentence(quote, source);
  if (exact) return { status: "found", excerpt: sentence?.text, quote };
  // The model sometimes tidies punctuation or joins clauses; most words present counts as "close"
  if (sentence && sentence.overlap >= 0.8) return { status: "close", excerpt: sentence.text, quote };
  return { status: "missing" };
}

/** An item is as well supported as its best quote */
export function traceItem(quotes: string[] | undefined, source: string): Trace {
  if (!quotes || quotes.length === 0) return { status: "missing" };
  const results = quotes.filter((q) => typeof q === "string").map((q) => traceQuote(q, source));
  return (
    results.find((r) => r.status === "found") ??
    results.find((r) => r.status === "close") ?? { status: "missing" }
  );
}

export function traceSummary(
  summary: { whatToDo: string[]; whatNotToDo: string[]; redFlags: string[]; medications: unknown[]; followUp: string[] },
  sources: SummarySources | undefined,
  sourceText: string
): SummaryTraces {
  // The model sometimes gives one quote per item as a plain string instead of a list; accept both
  const quotesFor = (quotes: unknown, i: number): string[] | undefined => {
    const q = Array.isArray(quotes) ? quotes[i] : undefined;
    if (typeof q === "string") return [q];
    if (Array.isArray(q)) return q.filter((x): x is string => typeof x === "string");
    return undefined;
  };
  const list = (items: unknown[], quotes: unknown) => items.map((_, i) => traceItem(quotesFor(quotes, i), sourceText));
  const single = (q: unknown) => (typeof q === "string" ? [q] : Array.isArray(q) ? q.flat().filter((x) => typeof x === "string") : undefined);
  return {
    simpleExplanation: traceItem(single(sources?.simpleExplanation), sourceText),
    expectedCourse: traceItem(single(sources?.expectedCourse), sourceText),
    whatToDo: list(summary.whatToDo, sources?.whatToDo),
    whatNotToDo: list(summary.whatNotToDo, sources?.whatNotToDo),
    redFlags: list(summary.redFlags, sources?.redFlags),
    medications: list(summary.medications, sources?.medications),
    followUp: list(summary.followUp, sources?.followUp),
  };
}

/** Counts traced lines across the list sections (the ones a parent acts on) */
export function traceStats(traces: SummaryTraces) {
  const all = [...traces.redFlags, ...traces.medications, ...traces.whatToDo, ...traces.whatNotToDo, ...traces.followUp];
  return {
    total: all.length,
    found: all.filter((t) => t.status === "found").length,
    close: all.filter((t) => t.status === "close").length,
    missing: all.filter((t) => t.status === "missing").length,
  };
}
