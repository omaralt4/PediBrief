import { useEffect, useState } from "react";
import { Header } from "@/components/Header";
import { Hero } from "@/components/Hero";
import { HowItWorks } from "@/components/HowItWorks";
import { StepRail } from "@/components/StepRail";
import { SummaryInput } from "@/components/SummaryInput";
import { SummaryDisplay, type PediatricSummary, type SheetMode } from "@/components/SummaryDisplay";
import { Quiz } from "@/components/Quiz";
import { PDFExport } from "@/components/PDFExport";
import { Footer } from "@/components/Footer";
import { processDischargeSummary } from "@/services/gemini";
import { decodeSheetFromHash } from "@/lib/share";

type AppState = "landing" | "input" | "summary" | "quiz" | "export";

interface QuizAnswer {
  questionId: string;
  // For MCQ, we store which options were selected and how correct they were
  selectedOptionIndexes: number[];
  scoreFraction: number;
}

// Saved output for the sample note (written by eval/run-eval.ts). With ?demo in the address,
// submitting any note shows this instantly, so a live pitch doesn't depend on the network.
const demoResult = import.meta.glob("../demo/sample-result.json", { import: "default" });
const isDemo = () => new URLSearchParams(window.location.search).has("demo");

const Index = () => {
  const [appState, setAppState] = useState<AppState>("landing");
  const [summary, setSummary] = useState<PediatricSummary | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [quizScore, setQuizScore] = useState(0);
  const [quizAnswers, setQuizAnswers] = useState<QuizAnswer[]>([]);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [role, setRole] = useState<"parent" | "clinician">("parent");
  const [fromLink, setFromLink] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);

  // A family opening the clinician's hand-off link lands straight on their checked care sheet
  useEffect(() => {
    if (!window.location.hash.startsWith("#sheet=")) return;
    decodeSheetFromHash(window.location.hash)
      .then((sheet) => {
        if (!sheet) return;
        setSummary(sheet);
        setFromLink(true);
        setAppState("summary");
      })
      .catch(() => setLinkError("This care sheet link is incomplete or damaged. Ask the hospital to send it again."));
  }, []);

  const handleGetStarted = () => {
    setAppState("input");
    setTimeout(() => {
      document.getElementById("tool")?.scrollIntoView({ behavior: "smooth" });
    }, 100);
  };

  const handleSubmitSummary = async (text: string, file?: File) => {
    setIsProcessing(true);
    setSubmitError(null);
    try {
      let result: PediatricSummary;
      const loadDemo = demoResult["../demo/sample-result.json"];
      if (isDemo() && loadDemo) {
        await new Promise((r) => setTimeout(r, 1200));
        result = (await loadDemo()) as PediatricSummary;
      } else {
        result = await processDischargeSummary(text, file);
      }
      setSummary(result);
      setAppState("summary");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      console.error("Error processing summary:", error);
      setSubmitError(
        error instanceof Error && error.message
          ? error.message
          : "The summary couldn't be created. Check that you pasted the whole discharge note or uploaded a readable file, then try again."
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const handleStartQuiz = () => {
    setAppState("quiz");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleQuizComplete = (score: number, answers: QuizAnswer[]) => {
    setQuizScore(score);
    setQuizAnswers(answers);
    setAppState("export");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleStartOver = () => {
    setSummary(null);
    setQuizScore(0);
    setQuizAnswers([]);
    setFromLink(false);
    if (window.location.hash) history.replaceState(null, "", window.location.pathname + window.location.search);
    setAppState("landing");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const sheetMode: SheetMode = fromLink ? "family-link" : role;

  return (
    <div className="min-h-screen bg-background">
      <Header />

      <main className="pt-16">
        {linkError && (
          <div role="alert" className="container px-4 pt-6">
            <p className="max-w-3xl mx-auto rounded-lg border-2 border-destructive/40 bg-coral-light p-4 text-foreground">{linkError}</p>
          </div>
        )}

        {/* Landing State */}
        {(appState === "landing" || appState === "input") && (
          <>
            <Hero onGetStarted={handleGetStarted} />
            <HowItWorks />
            <SummaryInput
              onSubmit={handleSubmitSummary}
              isLoading={isProcessing}
              error={submitError}
              role={role}
              onRoleChange={setRole}
            />
          </>
        )}

        {/* After pasting: the desk, with the step rail on top */}
        {appState !== "landing" && appState !== "input" && summary && (
          <div className="bg-desk min-h-[calc(100vh-4rem)]">
            {sheetMode !== "clinician" && (
              <div className="container px-4 pt-6 md:pt-8">
                <div className="max-w-3xl mx-auto">
                  <StepRail current={appState === "summary" ? 1 : appState === "quiz" ? 2 : 3} />
                </div>
              </div>
            )}

            {appState === "summary" && (
              <SummaryDisplay summary={summary} mode={sheetMode} onStartQuiz={handleStartQuiz} onSummaryChange={setSummary} />
            )}

            {appState === "quiz" && <Quiz summary={summary} onComplete={handleQuizComplete} />}

            {appState === "export" && (
              <PDFExport
                summary={summary}
                quizScore={quizScore}
                quizAnswers={quizAnswers}
                onStartOver={handleStartOver}
              />
            )}
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
};

export default Index;
