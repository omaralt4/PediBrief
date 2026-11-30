// Runs every synthetic note in eval/notes through the same prompt the app uses, then measures:
//  - reading level of the hospital note vs PediBrief's version (Flesch–Kincaid grade)
//  - how many parent-facing lines trace back to an exact or near-exact quote in the note
//  - whether any output says "ER" (Australian wording check)
// Usage: node eval/run-eval.ts   (Node 23.6+; reads VITE_GEMINI_API_KEY from .env)
// Writes eval/results.json, eval/REPORT.md, and src/demo/sample-result.json (offline demo data).

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { SYSTEM_PROMPT } from "../src/services/prompt.ts";
import { traceSummary, traceStats } from "../src/lib/trace.ts";
import { fleschKincaidGrade } from "../src/lib/readability.ts";

const env = readFileSync(new URL("../.env", import.meta.url), "utf8").replace(/^﻿/, "");
const KEY = env.match(/^VITE_GEMINI_API_KEY=(.*)$/m)?.[1]?.trim().replace(/^["']|["']$/g, "");
if (!KEY) throw new Error("VITE_GEMINI_API_KEY not found in .env");
const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite"; // same default as src/services/gemini.ts
const URL_ = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

const notesDir = new URL("./notes/", import.meta.url);
const files = readdirSync(notesDir).filter((f) => f.endsWith(".txt")).sort();

async function summarise(note: string) {
  const prompt = `${SYSTEM_PROMPT}\n\nInput discharge summary:\n${note}\n\nOutput the JSON object now:`;
  for (let attempt = 1; attempt <= 6; attempt++) {
    const res = await fetch(`${URL_}?key=${KEY}`, {
      signal: AbortSignal.timeout(90_000),
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.3, topK: 40, topP: 0.95, maxOutputTokens: 16384 },
      }),
    }).catch((e) => {
      console.warn(`  attempt ${attempt}: ${e.name === "TimeoutError" ? "timed out" : e.message}`);
      return null;
    });
    if (!res) continue;
    if (!res.ok) {
      console.warn(`  attempt ${attempt}: HTTP ${res.status}`);
      // 503 = busy; 429 = the free tier's per-minute limit, which needs a longer wait
      await new Promise((r) => setTimeout(r, (res.status === 429 ? 60000 : 5000) * attempt));
      continue;
    }
    const data = await res.json();
    const text: string = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    try {
      return JSON.parse(text.slice(start, end + 1));
    } catch {
      console.warn(`  attempt ${attempt}: could not parse JSON`);
    }
  }
  throw new Error("Gave up after 6 attempts");
}

const parentText = (s: any) =>
  [
    s.simpleExplanation,
    ...(s.redFlags ?? []),
    ...(s.whatToDo ?? []),
    ...(s.whatNotToDo ?? []),
    ...(s.followUp ?? []),
    s.expectedCourse,
  ]
    .filter(Boolean)
    .map((t: string) => (/[.!?]$/.test(t.trim()) ? t : `${t}.`))
    .join(" ");

// Medical words a parent is unlikely to use; counted before and after
const JARGON = ["oral","orally","intake","reassessment","presentation","presented","rehydration","gastroenteritis","gastrointestinal","clinician","clinical","intervention","saturations","spo2","coryza","cannula","exacerbation","urti","inspiratory","stridor","afebrile","febrile","tonic-clonic","generalised","baseline","meningitis","dysuria","pyuria","microscopy","culture","distal","radius","neurovascularly","laparoscopic","appendicectomy","perforated","post-operative","analgesia","mobilising","sutures","gcs","neurological","erythema","cellulitis","iv","mg/kg","mg/kg/dose","prn","output","tolerating","indicated","recurrence","secretions","evaluation","admitted"];
const jargonCount = (t: string) => (t.toLowerCase().match(/[a-z0-9/-]+/g) ?? []).filter((w) => JARGON.includes(w)).length;
mkdirSync(new URL("./raw/", import.meta.url), { recursive: true });

const results: any[] = [];
for (const file of files) {
  const note = readFileSync(new URL(file, notesDir), "utf8");
  const body = note.replace(/^SYNTHETIC TEST NOTE.*\n/m, "");
  process.stdout.write(`${file} ... `);
  const t0 = Date.now();
  let s: any;
  const rawPath = new URL(`./raw/${file.replace(".txt", ".json")}`, import.meta.url);
  try {
    // --resume reuses outputs already saved in eval/raw instead of calling the API again
    const haveRaw = existsSync(rawPath);
    // --offline scores only notes already saved in eval/raw (no API calls)
    if (process.argv.includes("--offline") && !haveRaw) {
      console.log("not run yet");
      continue;
    }
    s = (process.argv.includes("--resume") || process.argv.includes("--offline")) && haveRaw ? JSON.parse(readFileSync(rawPath, "utf8")) : await summarise(note);
  } catch (e) {
    console.log(`skipped (${(e as Error).message})`);
    continue;
  }
  const ms = Date.now() - t0;
  // Stay under the free tier's per-minute request limit
  if (!(process.argv.includes("--resume") || process.argv.includes("--offline")) || !existsSync(rawPath)) await new Promise((r) => setTimeout(r, 30000));
  if (!existsSync(rawPath) || !(process.argv.includes("--resume") || process.argv.includes("--offline"))) writeFileSync(rawPath, JSON.stringify({ _model: MODEL, ...s }, null, 2));
  const summary = {
    simpleExplanation: s.simpleExplanation ?? "",
    whatToDo: s.whatToDo ?? [],
    whatNotToDo: s.whatNotToDo ?? [],
    redFlags: s.redFlags ?? [],
    medications: s.medications ?? [],
    followUp: s.followUp ?? [],
    expectedCourse: s.expectedCourse ?? "",
    quizQuestions: s.quizQuestions ?? [],
  };
  const traces = traceSummary(summary, s.sources, note);
  const stats = traceStats(traces);
  const row = {
    file,
    seconds: Math.round(ms / 100) / 10,
    gradeBefore: fleschKincaidGrade(body),
    gradeAfter: fleschKincaidGrade(parentText(summary)),
    jargonBefore: jargonCount(body),
    jargonAfter: jargonCount(parentText(summary)),
    hadSources: !!s.sources,
    // Who wrote this output: Gemini via the API, or Claude by hand (marked in the raw file) when the quota ran out
    // Older raw files came from gemini-2.5-flash; new ones record the model that wrote them
    model: s._generatedBy ? "claude" : s._model ?? "gemini-2.5-flash",
    lines: stats.total,
    traced: stats.found,
    close: stats.close,
    untraced: stats.missing,
    redFlags: summary.redFlags.length,
    medications: summary.medications.length,
    quizQuestions: summary.quizQuestions.length,
    saysER: /\bER\b/.test(JSON.stringify(summary)),
  };
  results.push(row);
  console.log(`grade ${row.gradeBefore} -> ${row.gradeAfter}, jargon ${row.jargonBefore} -> ${row.jargonAfter}, sources ${row.hadSources}, traced ${row.traced + row.close}/${row.lines}, ${row.seconds}s`);

  if (file.startsWith("01-")) {
    writeFileSync(
      new URL("../src/demo/sample-result.json", import.meta.url),
      JSON.stringify({ ...summary, traces }, null, 2)
    );
  }
}

const avg = (k: string) => Math.round((results.reduce((n, r) => n + r[k], 0) / results.length) * 10) / 10;
const totalLines = results.reduce((n, r) => n + r.lines, 0);
const exact = results.reduce((n, r) => n + r.traced, 0);
const close = results.reduce((n, r) => n + r.close, 0);
const untraced = results.reduce((n, r) => n + r.untraced, 0);
const gem = results.filter((r) => r.model !== "claude");
const gemLines = gem.reduce((n, r) => n + r.lines, 0);
const gemTraced = gem.reduce((n, r) => n + r.traced + r.close, 0);
const summaryRow = {
  geminiNotes: gem.length,
  claudeNotes: results.length - gem.length,
  // Tracing only means something for model output we didn't write ourselves, so the headline uses Gemini notes only
  geminiLines: gemLines,
  geminiTracedPct: gemLines ? Math.round((gemTraced / gemLines) * 1000) / 10 : null,
  geminiUntraced: gem.reduce((n, r) => n + r.untraced, 0),
  notes: results.length,
  avgGradeBefore: avg("gradeBefore"),
  avgGradeAfter: avg("gradeAfter"),
  // Notes loaded from eval/raw have no timing, so average only the ones timed in this run
  avgSeconds: (() => { const t = results.filter((r) => r.seconds > 1); return t.length ? Math.round((t.reduce((n, r) => n + r.seconds, 0) / t.length) * 10) / 10 : null; })(),
  jargonBefore: results.reduce((n, r) => n + r.jargonBefore, 0),
  jargonAfter: results.reduce((n, r) => n + r.jargonAfter, 0),
  totalLines,
  exactPct: Math.round((exact / totalLines) * 1000) / 10,
  tracedPct: Math.round(((exact + close) / totalLines) * 1000) / 10,
  untraced,
  notesSayingER: results.filter((r) => r.saysER).length,
};

writeFileSync(new URL("./results.json", import.meta.url), JSON.stringify({ runAt: new Date().toISOString(), summary: summaryRow, results }, null, 2));

const report = `# PediBrief eval

Run ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC, ${results.length} synthetic discharge notes (eval/notes, none are real patients).

**Who wrote the outputs:** ${summaryRow.geminiNotes} by Gemini (${[...new Set(gem.map((r) => r.model))].join(", ")}) through the app's prompt; ${summaryRow.claudeNotes} written by Claude by hand with the same prompt and schema after the Gemini free-tier quota (20 requests/day) ran out. Tracing results for Claude-written notes are not evidence of the model's grounding, because the quotes were written to match. The tracing headline below uses Gemini notes only.

| Tracing (Gemini-written notes only) | |
|---|---|
| Lines | ${summaryRow.geminiLines} |
| Traced exact or near-exact | ${summaryRow.geminiTracedPct}% |
| Flagged as not in the note | ${summaryRow.geminiUntraced} |

All notes:

| | |
|---|---|
| Reading level, hospital note (avg Flesch–Kincaid grade) | ${summaryRow.avgGradeBefore} |
| Reading level, PediBrief care sheet | ${summaryRow.avgGradeAfter} |
| Medical jargon words, hospital notes (total) | ${summaryRow.jargonBefore} |
| Medical jargon words, care sheets (total) | ${summaryRow.jargonAfter} |
| Parent-facing lines | ${totalLines} |
| Traced to an exact quote in the note | ${exact} (${summaryRow.exactPct}%) |
| Traced exact or near-exact | ${exact + close} (${summaryRow.tracedPct}%) |
| Not traced (shown to parents as "not found in your note") | ${untraced} |
| Outputs using "ER" | ${summaryRow.notesSayingER} |
| Average time per note | ${summaryRow.avgSeconds === null ? "not timed in this run" : `${summaryRow.avgSeconds}s`} |

| Note | Written by | Grade before | Grade after | Jargon before | Jargon after | Lines | Exact | Close | Not traced | Red flags | Meds | Quiz Qs | Time |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
${results.map((r) => `| ${r.file.replace(".txt", "")} | ${r.model} | ${r.gradeBefore} | ${r.gradeAfter} | ${r.jargonBefore} | ${r.jargonAfter} | ${r.lines} | ${r.traced} | ${r.close} | ${r.untraced} | ${r.redFlags} | ${r.medications} | ${r.quizQuestions} | ${r.seconds > 1 ? `${r.seconds}s` : "(saved)"} |`).join("\n")}

Limits: Flesch–Kincaid is a rough proxy for readability. Tracing checks that a line is supported by text in the note; it does not prove the rewrite is clinically equivalent. No clinician has reviewed these outputs.
`;
writeFileSync(new URL("./REPORT.md", import.meta.url), report);
console.log("\n", summaryRow);
