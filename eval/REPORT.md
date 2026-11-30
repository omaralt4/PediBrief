# PediBrief eval

Run 2026-11-30 17:39 UTC, 10 synthetic discharge notes (eval/notes, none are real patients).

**Who wrote the outputs:** 3 by Gemini (gemini-2.5-flash) through the app's prompt; 7 written by Claude by hand with the same prompt and schema after the Gemini free-tier quota (20 requests/day) ran out. Tracing results for Claude-written notes are not evidence of the model's grounding, because the quotes were written to match. The tracing headline below uses Gemini notes only.

| Tracing (Gemini-written notes only) | |
|---|---|
| Lines | 36 |
| Traced exact or near-exact | 97.2% |
| Flagged as not in the note | 1 |

All notes:

| | |
|---|---|
| Reading level, hospital note (avg Flesch–Kincaid grade) | 7.2 |
| Reading level, PediBrief care sheet | 5 |
| Medical jargon words, hospital notes (total) | 89 |
| Medical jargon words, care sheets (total) | 7 |
| Parent-facing lines | 124 |
| Traced to an exact quote in the note | 123 (99.2%) |
| Traced exact or near-exact | 123 (99.2%) |
| Not traced (shown to parents as "not found in your note") | 1 |
| Outputs using "ER" | 0 |
| Average time per note | not timed in this run |

| Note | Written by | Grade before | Grade after | Jargon before | Jargon after | Lines | Exact | Close | Not traced | Red flags | Meds | Quiz Qs | Time |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 01-gastroenteritis-sample | gemini-2.5-flash | 9.7 | 7.2 | 24 | 3 | 13 | 13 | 0 | 0 | 4 | 1 | 5 | (saved) |
| 02-bronchiolitis | gemini-2.5-flash | 6.7 | 5.5 | 8 | 1 | 11 | 11 | 0 | 0 | 6 | 1 | 4 | (saved) |
| 03-croup | gemini-2.5-flash | 7.2 | 5.9 | 9 | 1 | 12 | 11 | 0 | 1 | 5 | 2 | 4 | (saved) |
| 04-asthma | claude | 7.6 | 6.3 | 6 | 0 | 13 | 13 | 0 | 0 | 4 | 3 | 3 | (saved) |
| 05-febrile-seizure | claude | 7.8 | 4.8 | 8 | 1 | 11 | 11 | 0 | 0 | 6 | 0 | 3 | (saved) |
| 06-uti | claude | 7.1 | 5.3 | 10 | 0 | 13 | 13 | 0 | 0 | 4 | 2 | 3 | (saved) |
| 07-forearm-fracture | claude | 5.8 | 4.8 | 3 | 0 | 10 | 10 | 0 | 0 | 2 | 1 | 3 | (saved) |
| 08-appendicectomy | claude | 8.3 | 3.2 | 10 | 0 | 14 | 14 | 0 | 0 | 5 | 2 | 3 | (saved) |
| 09-head-injury | claude | 6.5 | 3.6 | 3 | 0 | 14 | 14 | 0 | 0 | 7 | 0 | 3 | (saved) |
| 10-cellulitis | claude | 5.3 | 3.8 | 8 | 1 | 13 | 13 | 0 | 0 | 5 | 2 | 3 | (saved) |

Limits: Flesch–Kincaid is a rough proxy for readability. Tracing checks that a line is supported by text in the note; it does not prove the rewrite is clinically equivalent. No clinician has reviewed these outputs.
