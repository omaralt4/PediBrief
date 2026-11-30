export function Footer() {
  return (
    <footer className="no-print py-10 bg-foreground text-background">
      <div className="container px-4">
        <div className="max-w-3xl mx-auto space-y-4">
          <div className="flex items-center gap-2.5">
            {/* The teal mark needs a light chip to stay visible on the dark footer */}
            <span className="rounded-lg bg-background p-1.5" aria-hidden="true">
              <img src="/logo-mark.svg" alt="" width={40} height={31} className="h-7 w-auto" />
            </span>
            <span className="text-xl font-bold">PediBrief</span>
          </div>

          <p className="text-sm opacity-90 leading-relaxed">
            PediBrief helps parents understand discharge instructions. It doesn't replace your child's doctor.
            If something in the summary doesn't match what the hospital told you, follow the hospital and call
            your doctor. In an emergency, call 000.
          </p>
          <p className="text-sm opacity-90 leading-relaxed">
            Notes are sent to Google's Gemini AI to write the summary. PediBrief doesn't save them.
          </p>
          <p className="text-sm opacity-75">© {new Date().getFullYear()} PediBrief</p>
        </div>
      </div>
    </footer>
  );
}
