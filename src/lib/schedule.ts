// Turns a medicine's "timing" text into reminder times, and reminders into a calendar (.ics) file.
// Everything runs on the device; nothing is sent anywhere.

export interface DosePlan {
  /** Hours between doses, when the timing is regular */
  everyHours?: number;
  /** "as needed" medicines get no automatic reminders: scheduling them could lead to extra doses */
  asNeeded: boolean;
  /** How many days, if the timing or notes say so */
  days?: number;
  /** Why no schedule could be made, in plain words */
  reason?: string;
}

const NUMBER_WORDS: Record<string, number> = { once: 1, one: 1, twice: 2, two: 2, three: 3, four: 4, five: 5, six: 6 };

export function planDoses(timing: string, notes = ""): DosePlan {
  const t = `${timing} ${notes}`.toLowerCase();
  const asNeeded = /as needed|if needed|when needed|prn|as required/.test(t);
  const daysMatch = t.match(/for (\d+|one|two|three|four|five|six|seven|ten) (?:more )?days?/);
  const days = daysMatch ? Number(daysMatch[1]) || NUMBER_WORDS[daysMatch[1]] || undefined : undefined;

  const every = t.match(/every (\d+(?:\.\d+)?)(?:\s*(?:-|to)\s*(\d+))?\s*(?:hours?|hrs?|h\b)/);
  const perDay = t.match(/(once|twice|one|two|three|four|five|six|\d+)(?: times?)? (?:a|per|each) day|(once|twice) daily|(\d+|one|two|three|four) times daily/);

  let everyHours: number | undefined;
  if (every) {
    // "every 4-6 hours": use the longer gap so reminders never come too early
    everyHours = Number(every[2] ?? every[1]);
  } else if (perDay) {
    const word = perDay[1] ?? perDay[2] ?? perDay[3];
    const n = Number(word) || NUMBER_WORDS[word];
    if (n) everyHours = 24 / n;
  } else if (/once (?:a )?day|daily|every morning|in the morning|at night|at bedtime/.test(t)) {
    everyHours = 24;
  }

  if (asNeeded) return { asNeeded, days, reason: "Only give this when your child needs it, so there are no automatic reminders." };
  if (!everyHours) return { asNeeded, days, reason: "The timing isn't regular enough to make reminders. Follow the label." };
  return { asNeeded, everyHours, days };
}

export function doseTimes(plan: DosePlan, firstDose: Date, defaultDays = 3): Date[] {
  if (!plan.everyHours || plan.asNeeded) return [];
  const days = plan.days ?? defaultDays;
  const end = firstDose.getTime() + days * 24 * 3600 * 1000;
  const times: Date[] = [];
  for (let t = firstDose.getTime(); t < end && times.length < 60; t += plan.everyHours * 3600 * 1000) {
    times.push(new Date(t));
  }
  return times;
}

const icsDate = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const icsText = (s: string) => s.replace(/\\/g, "\\\\").replace(/[,;]/g, (m) => `\\${m}`).replace(/\n/g, "\\n");

export function buildIcs(events: Array<{ when: Date; title: string; detail: string }>): string {
  const now = icsDate(new Date());
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//PediBrief//Medicine reminders//EN",
    "CALSCALE:GREGORIAN",
    ...events.flatMap((e, i) => [
      "BEGIN:VEVENT",
      `UID:pedibrief-${now}-${i}@pedibrief.app`,
      `DTSTAMP:${now}`,
      `DTSTART:${icsDate(e.when)}`,
      `DTEND:${icsDate(new Date(e.when.getTime() + 10 * 60 * 1000))}`,
      `SUMMARY:${icsText(e.title)}`,
      `DESCRIPTION:${icsText(e.detail)}`,
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${icsText(e.title)}`,
      "TRIGGER:PT0M",
      "END:VALARM",
      "END:VEVENT",
    ]),
    "END:VCALENDAR",
  ];
  return lines.join("\r\n");
}
