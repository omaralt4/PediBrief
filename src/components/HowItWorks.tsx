import { STEPS } from "@/components/StepRail";

const descriptions: Record<(typeof STEPS)[number], string> = {
  Paste: "The discharge note, or a PDF or photo of it. Take out your child's name and record number first.",
  Read: "Emergency warning signs first, then medicines, care at home, and follow-up, in everyday words.",
  Check: "A few questions on what matters most. Anything you miss gets explained.",
  Keep: "A PDF for the fridge, with the emergency signs on a strip you can cut off and keep by the phone.",
};

export function HowItWorks() {
  return (
    <section id="how-it-works" aria-labelledby="how-it-works-heading" className="bg-background border-y border-border">
      <div className="container px-4 py-10 md:py-12">
        <div className="max-w-6xl mx-auto">
          <h2 id="how-it-works-heading" className="sr-only">
            How it works
          </h2>
          <ol className="grid gap-8 md:grid-cols-4 md:gap-6">
            {STEPS.map((step, index) => (
              <li key={step} className="relative">
                {/* Connector to the next step, desktop only */}
                {index < STEPS.length - 1 && (
                  <span aria-hidden="true" className="hidden md:block absolute top-4 left-11 right-[-1rem] h-0.5 bg-border" />
                )}
                <span
                  aria-hidden="true"
                  className="relative z-10 w-8 h-8 mb-3 rounded-full bg-background border-2 border-primary text-primary font-bold flex items-center justify-center text-sm tabular-nums"
                >
                  {index + 1}
                </span>
                <h3 className="font-bold text-foreground text-lg mb-1">{step}</h3>
                <p className="text-muted-foreground leading-relaxed">{descriptions[step]}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
