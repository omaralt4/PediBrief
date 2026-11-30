import { Check } from "lucide-react";

export const STEPS = ["Paste", "Read", "Check", "Keep"] as const;

/**
 * Where the parent is in the four steps. Matches the numbered list on the landing page.
 * A status indicator, not navigation: nothing here is clickable.
 */
export function StepRail({ current }: { current: number }) {
  return (
    <nav aria-label="Your progress" className="no-print">
      <ol className="flex items-center gap-2 sm:gap-3 text-sm">
        {STEPS.map((label, index) => {
          const done = index < current;
          const active = index === current;
          return (
            <li key={label} className="flex items-center gap-2 sm:gap-3 min-w-0" aria-current={active ? "step" : undefined}>
              <span
                className={`flex items-center gap-1.5 ${
                  active ? "text-foreground font-bold" : done ? "text-foreground" : "text-muted-foreground"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`w-6 h-6 shrink-0 rounded-full flex items-center justify-center text-xs font-bold tabular-nums ${
                    active
                      ? "bg-primary text-primary-foreground"
                      : done
                      ? "bg-teal-light text-primary"
                      : "border-2 border-border text-muted-foreground"
                  }`}
                >
                  {done ? <Check className="w-3.5 h-3.5" strokeWidth={3} /> : index + 1}
                </span>
                <span className={active ? "" : "hidden sm:inline"}>
                  {label}
                  {done && <span className="sr-only"> (done)</span>}
                </span>
              </span>
              {index < STEPS.length - 1 && (
                <span aria-hidden="true" className={`h-0.5 w-4 sm:w-8 rounded-full ${done ? "bg-primary" : "bg-border"}`} />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
