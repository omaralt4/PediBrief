// Rebuilds src/demo/sample-result.json (the offline ?demo data) from the saved raw model output,
// re-running the tracer so changes to src/lib/trace.ts don't need new API calls.
// Usage: node eval/make-demo.ts
import { readFileSync, writeFileSync } from "node:fs";
import { traceSummary } from "../src/lib/trace.ts";

const note = readFileSync(new URL("./notes/01-gastroenteritis-sample.txt", import.meta.url), "utf8");
const raw = JSON.parse(readFileSync(new URL("./raw/01-gastroenteritis-sample.json", import.meta.url), "utf8"));
const summary = {
  simpleExplanation: raw.simpleExplanation ?? "",
  whatToDo: raw.whatToDo ?? [],
  whatNotToDo: raw.whatNotToDo ?? [],
  redFlags: raw.redFlags ?? [],
  medications: raw.medications ?? [],
  followUp: raw.followUp ?? [],
  expectedCourse: raw.expectedCourse ?? "",
  quizQuestions: raw.quizQuestions ?? [],
};
const traces = traceSummary(summary, raw.sources, note);
writeFileSync(new URL("../src/demo/sample-result.json", import.meta.url), JSON.stringify({ ...summary, traces }, null, 2));
console.log("wrote src/demo/sample-result.json");
