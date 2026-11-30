import { Button } from "@/components/ui/button";
import { ArrowDown, CornerDownRight } from "lucide-react";

interface HeroProps {
  onGetStarted: () => void;
}

/** A before/after taken from the sample note in SummaryInput, so the hero shows the product instead of describing it. */
function TranslationExample() {
  return (
    <figure className="relative" aria-labelledby="example-caption">
      {/* The hospital's version: a photocopied page, slightly askew, jargon marked up */}
      <div className="paper bg-card p-5 md:p-6 -rotate-1 origin-bottom-left">
        <p className="text-sm font-bold text-muted-foreground mb-3">From the hospital</p>
        <p className="font-mono text-[0.8125rem] leading-relaxed text-muted-foreground">
          Paracetamol can be given for discomfort or fever at a dose of{" "}
          <mark className="marker text-foreground">15&nbsp;mg/kg every 6&nbsp;hours as needed</mark>. Caregivers should seek{" "}
          <mark className="marker text-foreground">medical reassessment</mark> if vomiting returns and{" "}
          <mark className="marker text-foreground">prevents oral intake</mark>, stools become bloody, or{" "}
          <mark className="marker text-foreground">urine output decreases</mark>.
        </p>
      </div>

      {/* PediBrief's version */}
      <div className="relative mt-[-0.5rem] ml-6 md:ml-10 rotate-[0.6deg] origin-top-left">
        <div className="paper p-5 md:p-6 border-l-4 border-primary">
          <p className="flex items-center gap-1.5 text-sm font-bold text-primary mb-3">
            <CornerDownRight className="w-4 h-4" aria-hidden="true" />
            PediBrief
          </p>
          <p className="text-foreground text-lg leading-snug mb-3">
            <span className="font-bold">Fever or pain:</span> paracetamol every 6 hours if needed. The dose depends on her weight.
          </p>
          <p className="text-destructive font-semibold leading-snug">
            Back to emergency if she can't keep drinks down, there's blood in her poo, or she's weeing much less than usual.
          </p>
        </div>
      </div>

      <figcaption id="example-caption" className="mt-4 ml-6 md:ml-10 text-sm text-muted-foreground">
        Example from the sample note
      </figcaption>
    </figure>
  );
}

export function Hero({ onGetStarted }: HeroProps) {
  return (
    <section className="bg-desk">
      <div className="container px-4 py-12 md:py-20">
        <div className="max-w-6xl mx-auto grid gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-16 items-center">
          <div>
            <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold text-foreground leading-[1.08] text-balance mb-6">
              Your child's discharge papers, in <mark className="marker marker-draw text-foreground">plain words</mark>
            </h1>

            <p className="text-lg md:text-xl text-muted-foreground mb-8 max-w-xl leading-relaxed">
              Paste the note the hospital gave you. Get back which signs mean going back to emergency, which medicines to give and when,
              and what's normal while your child gets better.
            </p>

            <Button variant="hero" size="xl" onClick={onGetStarted}>
              Paste the discharge note
              <ArrowDown aria-hidden="true" />
            </Button>
          </div>

          <TranslationExample />
        </div>
      </div>
    </section>
  );
}
