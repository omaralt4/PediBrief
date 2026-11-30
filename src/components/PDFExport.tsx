import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Download, RefreshCw, CheckCircle, Mail, AlertCircle, Loader2 } from "lucide-react";
import { jsPDF } from "jspdf";
import type { PediatricSummary } from "./SummaryDisplay";
import { sendQuizResultsToDoctor } from "@/services/email";
import { MedicineReminders } from "./MedicineReminders";

interface QuizAnswer {
  questionId: string;
  selectedOptionIndexes: number[];
  scoreFraction: number;
}

interface PDFExportProps {
  summary: PediatricSummary;
  quizScore: number;
  quizAnswers: QuizAnswer[];
  onStartOver: () => void;
}

export function PDFExport({ summary, quizScore, quizAnswers, onStartOver }: PDFExportProps) {
  const [doctorEmail, setDoctorEmail] = useState("");
  const [consentGiven, setConsentGiven] = useState(false);
  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const [emailSent, setEmailSent] = useState(false);
  const [patientId, setPatientId] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const tookQuiz = quizAnswers.length > 0;

  const handleSendEmail = async () => {
    if (!doctorEmail || !doctorEmail.includes("@")) {
      setEmailError("That doesn't look like an email address. Check it and try again.");
      return;
    }

    if (!consentGiven) {
      setEmailError("Tick the box to agree before sending.");
      return;
    }

    setEmailError(null);
    setIsSendingEmail(true);

    const result = await sendQuizResultsToDoctor(
      doctorEmail,
      quizScore,
      quizAnswers,
      summary
    );

    setIsSendingEmail(false);

    if (result.success) {
      setEmailSent(true);
      setPatientId(result.patientId || null);
    } else {
      setEmailError(`The email wasn't sent: ${result.message}`);
    }
  };

  const generatePDF = () => {
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();
    const margin = 20;
    const contentWidth = pageWidth - margin * 2;
    let yPos = 20;

    // Helper function for text wrapping
    const addWrappedText = (text: string, x: number, y: number, maxWidth: number, fontSize: number = 11) => {
      doc.setFontSize(fontSize);
      const lines = doc.splitTextToSize(text, maxWidth);
      // Start a new page before running into the footer
      if (y + lines.length * fontSize * 0.4 > 280) {
        doc.addPage();
        y = 20;
      }
      doc.text(lines, x, y);
      return y + (lines.length * fontSize * 0.4);
    };

    // Title
    doc.setFontSize(24);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(45, 127, 120); // Primary teal color
    doc.text("PediBrief", margin, yPos);
    yPos += 10;
    
    doc.setFontSize(14);
    doc.setTextColor(100, 100, 100);
    doc.setFont("helvetica", "normal");
    doc.text(`Care sheet  ·  ${new Date().toLocaleDateString()}`, margin, yPos);
    yPos += 12;

    // Write-in lines: PediBrief never collects these, so the parent fills them in by hand
    doc.setFontSize(10);
    doc.setTextColor(90, 90, 90);
    doc.setDrawColor(160, 160, 160);
    doc.setLineWidth(0.3);
    const half = contentWidth / 2;
    doc.text("Child", margin, yPos);
    doc.line(margin + 12, yPos + 1, margin + half - 6, yPos + 1);
    doc.text("Doctor's phone", margin + half, yPos);
    doc.line(margin + half + 27, yPos + 1, margin + contentWidth, yPos + 1);
    yPos += 10;

    // Quiz score, only when a quiz was actually taken
    if (tookQuiz) {
      doc.setFontSize(11);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(90, 90, 90);
      doc.text(`Teach-back score: ${quizScore}/100`, margin, yPos);
      yPos += 10;
    }

    // Red Flags first, as on screen: a tear-off box with a cut line above and below
    doc.setFontSize(11);
    const flagLines = summary.redFlags.length
      ? summary.redFlags.map((flag) => doc.splitTextToSize(`[  ]  ${flag}`, contentWidth - 16) as string[])
      : [doc.splitTextToSize("The note didn't list them. Ask your child's doctor which signs mean going back to emergency.", contentWidth - 16) as string[]];
    const flagsHeight = flagLines.reduce((h, lines) => h + lines.length * 4.4 + 3, 0);
    const boxTop = yPos;
    const boxHeight = 8 + 9 + flagsHeight + 4;

    doc.setFillColor(253, 240, 236);
    doc.rect(margin - 4, boxTop, contentWidth + 8, boxHeight, "F");
    doc.setFillColor(182, 32, 32);
    doc.rect(margin - 4, boxTop, 1.8, boxHeight, "F");

    doc.setDrawColor(182, 32, 32);
    doc.setLineWidth(0.4);
    doc.setLineDashPattern([2, 1.5], 0);
    doc.line(0, boxTop, pageWidth, boxTop);
    doc.line(0, boxTop + boxHeight, pageWidth, boxTop + boxHeight);
    doc.setLineDashPattern([], 0);
    doc.setFontSize(8);
    doc.setTextColor(182, 32, 32);
    doc.text("cut along the line and keep by the phone", pageWidth - margin, boxTop - 1.5, { align: "right" });

    yPos = boxTop + 9;
    doc.setFontSize(14);
    doc.setFont("helvetica", "bold");
    doc.text("Go back to emergency right away if your child has:", margin, yPos);
    yPos += 8;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(40, 40, 40);
    flagLines.forEach((lines) => {
      doc.text(lines, margin + 2, yPos);
      yPos += lines.length * 4.4 + 3;
    });
    yPos = boxTop + boxHeight + 12;
    doc.setTextColor(50, 50, 50);

    // Simple Explanation
    doc.setFontSize(14);
    doc.setFont("helvetica", "bold");
    doc.text("What happened", margin, yPos);
    yPos += 8;
    doc.setFont("helvetica", "normal");
    yPos = addWrappedText(summary.simpleExplanation, margin, yPos, contentWidth);
    yPos += 10;

    // What To Do
    doc.setFontSize(14);
    doc.setFont("helvetica", "bold");
    doc.text("Caring for your child at home", margin, yPos);
    yPos += 8;
    doc.setFont("helvetica", "normal");
    summary.whatToDo.forEach((item) => {
      yPos = addWrappedText(`• ${item}`, margin + 5, yPos, contentWidth - 10);
      yPos += 3;
    });
    yPos += 7;

    // What Not To Do
    doc.setFontSize(14);
    doc.setFont("helvetica", "bold");
    doc.text("What to avoid", margin, yPos);
    yPos += 8;
    doc.setFont("helvetica", "normal");
    summary.whatNotToDo.forEach((item) => {
      yPos = addWrappedText(`• ${item}`, margin + 5, yPos, contentWidth - 10);
      yPos += 3;
    });
    yPos += 7;

    // Check if we need a new page
    if (yPos > 240) {
      doc.addPage();
      yPos = 20;
    }

    // Medications
    if (summary.medications.length > 0) {
      doc.setFontSize(14);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(45, 127, 120);
      doc.text("Medicines", margin, yPos);
      yPos += 8;
      doc.setTextColor(50, 50, 50);
      summary.medications.forEach((med) => {
        doc.setFont("helvetica", "bold");
        yPos = addWrappedText(`${med.name} - ${med.dose}`, margin + 5, yPos, contentWidth - 10);
        doc.setFont("helvetica", "normal");
        yPos = addWrappedText(`Timing: ${med.timing}`, margin + 5, yPos, contentWidth - 10);
        if (med.notes) {
          yPos = addWrappedText(`Note: ${med.notes}`, margin + 5, yPos, contentWidth - 10, 10);
        }
        yPos += 5;
      });
      yPos += 5;
    }

    // Follow-up
    doc.setFontSize(14);
    doc.setFont("helvetica", "bold");
    doc.text("Appointments and follow-up", margin, yPos);
    yPos += 8;
    doc.setFont("helvetica", "normal");
    summary.followUp.forEach((item) => {
      yPos = addWrappedText(`• ${item}`, margin + 5, yPos, contentWidth - 10);
      yPos += 3;
    });
    yPos += 7;

    // Expected Course
    doc.setFontSize(14);
    doc.setFont("helvetica", "bold");
    doc.text("What's normal over the next few days", margin, yPos);
    yPos += 8;
    doc.setFont("helvetica", "normal");
    yPos = addWrappedText(summary.expectedCourse, margin, yPos, contentWidth);

    // Footer
    const today = new Date().toLocaleDateString();
    doc.setFontSize(9);
    doc.setTextColor(150, 150, 150);
    doc.text(`Generated by PediBrief on ${today} • For reference only - always consult your healthcare provider`, margin, 290);

    // Save the PDF
    doc.save("pedibrief-summary.pdf");
  };

  return (
    <section className="py-6 md:py-8">
      <div className="container px-4">
        <div className="max-w-3xl mx-auto paper px-5 py-6 sm:px-8 md:px-12 md:py-10">
          <h2 className="text-3xl md:text-4xl font-bold text-foreground mb-3">
            Keep a <mark className="marker">copy</mark>
          </h2>
          {tookQuiz && (
            <p className="text-lg text-foreground mb-2 tabular-nums">
              Teach-back score: <span className="font-bold">{quizScore}/100</span>
            </p>
          )}
          <p className="text-muted-foreground mb-6">
            PediBrief doesn't save anything, so if you leave or refresh this page the instructions are gone.
            Download the PDF to keep them, and stick it on the fridge. The emergency signs sit in a strip you can cut off and keep by
            the phone, and there are blank lines to write in your child's name and the doctor's number.
          </p>

          <div className="flex flex-col sm:flex-row gap-3">
            <Button variant="hero" size="xl" onClick={generatePDF}>
              <Download aria-hidden="true" />
              Download PDF
            </Button>
            <Button variant="outline" size="xl" onClick={onStartOver}>
              <RefreshCw aria-hidden="true" />
              Start with a new note
            </Button>
          </div>

          <MedicineReminders medications={summary.medications} />

          {tookQuiz && (
            <section aria-labelledby="share-heading" className="mt-12 pt-8 border-t border-border">
              <h3 id="share-heading" className="text-xl font-bold text-foreground mb-2">
                Send your teach-back results to your child's doctor
              </h3>
              <p className="text-muted-foreground mb-5">
                Optional. Your doctor gets an email with your score, each question with what you chose and the
                explanation, and a random reference ID instead of your child's name.
              </p>

              {!emailSent ? (
                <div className="space-y-5">
                  <div>
                    <Label htmlFor="doctor-email" className="font-semibold">
                      Doctor's email address
                    </Label>
                    <Input
                      id="doctor-email"
                      type="email"
                      inputMode="email"
                      autoComplete="off"
                      placeholder="name@clinic.org"
                      value={doctorEmail}
                      onChange={(e) => {
                        setDoctorEmail(e.target.value);
                        if (emailError) setEmailError(null);
                      }}
                      className="mt-2 h-12 text-base max-w-md"
                      disabled={isSendingEmail}
                      aria-invalid={!!emailError || undefined}
                      aria-describedby={emailError ? "email-error" : undefined}
                    />
                  </div>

                  <div className="flex items-start gap-3">
                    <Checkbox
                      id="consent"
                      checked={consentGiven}
                      onCheckedChange={(checked) => setConsentGiven(checked === true)}
                      disabled={isSendingEmail}
                      className="mt-0.5 h-5 w-5"
                    />
                    <Label htmlFor="consent" className="text-foreground font-normal leading-relaxed cursor-pointer">
                      I agree to send these teach-back results to the email address above. I understand the questions and
                      explanations describe my child's condition, medicines, and warning signs, but don't include
                      their name.
                    </Label>
                  </div>

                  {emailError && (
                    <p id="email-error" role="alert" className="flex items-start gap-2 text-destructive">
                      <AlertCircle className="w-5 h-5 mt-0.5 shrink-0" aria-hidden="true" />
                      {emailError}
                    </p>
                  )}

                  <Button
                    variant="outline"
                    size="lg"
                    onClick={handleSendEmail}
                    disabled={!doctorEmail || !consentGiven || isSendingEmail}
                    className="w-full sm:w-auto"
                  >
                    {isSendingEmail ? (
                      <>
                        <Loader2 className="animate-spin" aria-hidden="true" />
                        Sending…
                      </>
                    ) : (
                      <>
                        <Mail aria-hidden="true" />
                        Send to doctor
                      </>
                    )}
                  </Button>
                </div>
              ) : (
                <div role="status" className="p-4 rounded-lg border-l-4 border-success bg-secondary flex items-start gap-3">
                  <CheckCircle className="w-5 h-5 text-success mt-0.5 shrink-0" aria-hidden="true" />
                  <div>
                    <p className="font-semibold text-foreground mb-1">Sent to {doctorEmail}</p>
                    {patientId && (
                      <p className="text-foreground">
                        Reference ID: <span className="font-mono font-semibold">{patientId}</span>. Give this to your
                        doctor if they ask which results are yours.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </section>
  );
}
