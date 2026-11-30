import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { CalendarPlus, Info } from "lucide-react";
import type { PediatricSummary } from "./SummaryDisplay";
import { buildIcs, doseTimes, planDoses } from "@/lib/schedule";

const DEFAULT_DAYS = 3;

/** Reminders for regular medicines, as a calendar file the parent adds to their phone. Made on the device. */
export function MedicineReminders({ medications }: { medications: PediatricSummary["medications"] }) {
  const now = new Date();
  const roundedNow = new Date(Math.ceil(now.getTime() / (15 * 60 * 1000)) * 15 * 60 * 1000);
  const [firstDose, setFirstDose] = useState(
    `${String(roundedNow.getHours()).padStart(2, "0")}:${String(roundedNow.getMinutes()).padStart(2, "0")}`
  );
  const [included, setIncluded] = useState<Set<number>>(() => new Set(medications.map((_, i) => i)));

  const plans = useMemo(() => medications.map((m) => planDoses(m.timing, m.notes)), [medications]);

  const schedule = useMemo(() => {
    const [h, m] = firstDose.split(":").map(Number);
    const start = new Date();
    start.setHours(h || 0, m || 0, 0, 0);
    if (start.getTime() < Date.now() - 60 * 60 * 1000) start.setDate(start.getDate() + 1);
    return medications.map((_, i) => (included.has(i) ? doseTimes(plans[i], start, DEFAULT_DAYS) : []));
  }, [firstDose, included, medications, plans]);

  const schedulable = plans.some((p) => p.everyHours && !p.asNeeded);
  if (medications.length === 0) return null;

  const download = () => {
    const events = medications.flatMap((med, i) =>
      schedule[i].map((when) => ({
        when,
        title: `${med.name}: ${med.dose}`,
        detail: `${med.timing}${med.notes ? `\n${med.notes}` : ""}\nFrom your child's PediBrief care sheet. Check the label and the hospital's instructions.`,
      }))
    );
    const blob = new Blob([buildIcs(events)], { type: "text/calendar" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "pedibrief-medicine-reminders.ics";
    a.click();
    URL.revokeObjectURL(url);
  };

  const fmt = (d: Date) =>
    d.toLocaleString("en-AU", { weekday: "short", hour: "numeric", minute: "2-digit" }).replace(",", "");
  const total = schedule.reduce((n, s) => n + s.length, 0);

  return (
    <section aria-labelledby="reminders-heading" className="mt-12 pt-8 border-t border-border">
      <h3 id="reminders-heading" className="text-xl font-bold text-foreground mb-2">
        Medicine reminders
      </h3>
      <p className="text-muted-foreground mb-5">
        Add the doses to your phone's calendar so an alarm goes off when each one is due. Made on this device; nothing is
        sent anywhere.
      </p>

      {schedulable && (
        <div className="mb-5">
          <Label htmlFor="first-dose" className="font-semibold">
            When is the next dose?
          </Label>
          <input
            id="first-dose"
            type="time"
            value={firstDose}
            onChange={(e) => setFirstDose(e.target.value)}
            className="mt-2 block h-12 rounded-md border-2 border-input bg-background px-3 text-base text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring tabular-nums"
          />
        </div>
      )}

      <ul className="divide-y divide-border border-y border-border mb-5">
        {medications.map((med, i) => {
          const plan = plans[i];
          const times = schedule[i];
          const canSchedule = !!plan.everyHours && !plan.asNeeded;
          return (
            <li key={`${med.name}-${i}`} className="py-4 flex items-start gap-3">
              {canSchedule ? (
                <input
                  id={`remind-${i}`}
                  type="checkbox"
                  checked={included.has(i)}
                  onChange={() =>
                    setIncluded((prev) => {
                      const next = new Set(prev);
                      if (next.has(i)) next.delete(i);
                      else next.add(i);
                      return next;
                    })
                  }
                  className="mt-1.5 w-5 h-5 shrink-0"
                />
              ) : (
                <Info className="mt-1 w-5 h-5 shrink-0 text-muted-foreground" aria-hidden="true" />
              )}
              <div className="min-w-0">
                <label htmlFor={canSchedule ? `remind-${i}` : undefined} className="font-semibold text-foreground">
                  {med.name}
                  <span className="font-normal text-muted-foreground"> · {med.timing}</span>
                </label>
                {canSchedule ? (
                  included.has(i) && (
                    <p className="text-sm text-foreground mt-1 tabular-nums">
                      Every {plan.everyHours} hours for {plan.days ?? DEFAULT_DAYS} days ({times.length} doses):{" "}
                      {times.slice(0, 4).map(fmt).join(", ")}
                      {times.length > 4 ? ", …" : ""}
                      {!plan.days && (
                        <span className="block text-muted-foreground">
                          The note doesn't say how many days, so this covers {DEFAULT_DAYS}. Stop when the doctor says to.
                        </span>
                      )}
                    </p>
                  )
                ) : (
                  <p className="text-sm text-muted-foreground mt-1">{plan.reason}</p>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {schedulable ? (
        <Button variant="outline" size="lg" onClick={download} disabled={total === 0}>
          <CalendarPlus aria-hidden="true" />
          Add {total} reminders to my calendar
        </Button>
      ) : (
        <p className="text-foreground">None of these medicines are on a fixed schedule, so there's nothing to remind you about.</p>
      )}
    </section>
  );
}
