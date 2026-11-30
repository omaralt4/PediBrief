import { useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { AlertCircle, FileText, Upload, X, Loader2 } from "lucide-react";

interface SummaryInputProps {
  onSubmit: (text: string, file?: File) => void;
  isLoading: boolean;
  error?: string | null;
  role: "parent" | "clinician";
  onRoleChange: (role: "parent" | "clinician") => void;
}

// Sample discharge note used by "Try a sample note"
const SAMPLE_DISCHARGE_NOTE = `Summary

This 5-year-old girl was admitted for evaluation of vomiting and frequent loose stools that began the day prior to presentation. Her mother reported reduced oral intake and fewer wet diapers. On arrival she appeared mildly dehydrated but alert, with normal temperature and no abdominal tenderness. There was no history of recent antibiotic use, travel, or sick contacts with bloody diarrhea.

She was started on IV fluids for rehydration and monitored for urine output and clinical improvement. No laboratory abnormalities requiring intervention were noted. Her vomiting resolved within several hours, and she began tolerating small amounts of oral fluids by the next morning. No signs developed to suggest bacterial gastroenteritis or a surgical cause for symptoms. By the time of discharge she was active, drinking adequately, and maintaining hydration without IV support.

Discharge Plan

She may continue oral rehydration solution at home as needed, especially if stool output increases again. Paracetamol can be given for discomfort or fever at a dose of 15 mg/kg every 6 hours as needed.

Families should avoid offering fruit juices, sodas, or sweetened drinks for the next couple of days, as these may worsen diarrhea. Heavy or greasy meals should also be avoided early on; smaller, more frequent portions are better tolerated. Anti-diarrheal medications should not be used unless specifically directed by a clinician.

Expected Course

Some loose stools may continue for the next 2-3 days, which is typical as the gastrointestinal tract recovers. Her appetite may return gradually, and she may have periods of mild cramping or lower energy, but overall hydration and activity should steadily improve. Caregivers should seek medical reassessment if vomiting returns and prevents oral intake, stools become bloody, urine output decreases, or if she appears unusually sleepy or weak.

Follow-Up

Follow up with her primary care provider in 2-3 days, or sooner if symptoms worsen or new concerns arise.`;

const MIN_LENGTH = 50;

export function SummaryInput({ onSubmit, isLoading, error, role, onRoleChange }: SummaryInputProps) {
  const [inputText, setInputText] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [inputMode, setInputMode] = useState<"text" | "file">("text");
  const [fileError, setFileError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const tooShort = inputMode === "text" && inputText.length > 0 && inputText.trim().length < MIN_LENGTH;

  const handleSubmit = () => {
    if (inputMode === "file" && selectedFile) {
      onSubmit("", selectedFile);
    } else if (inputMode === "text" && inputText.trim().length >= MIN_LENGTH) {
      onSubmit(inputText);
    }
  };

  const handleUseSample = () => {
    setInputText(SAMPLE_DISCHARGE_NOTE);
    setInputMode("text");
    setSelectedFile(null);
    setFileError(null);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const validTypes = ["application/pdf", "image/png", "image/jpeg", "image/jpg", "image/webp"];
    const validExtensions = [".pdf", ".png", ".jpg", ".jpeg", ".webp"];

    if (
      !validTypes.includes(file.type) &&
      !validExtensions.some((ext) => file.name.toLowerCase().endsWith(ext))
    ) {
      setFileError(`${file.name} isn't a PDF or image. Choose a PDF, PNG, JPG, or WEBP file.`);
      e.target.value = "";
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setFileError(`${file.name} is larger than 10 MB. Try a smaller scan, or paste the text instead.`);
      e.target.value = "";
      return;
    }

    setFileError(null);
    setSelectedFile(file);
    setInputMode("file");
    setInputText("");
  };

  const handleRemoveFile = () => {
    setSelectedFile(null);
    setInputMode("text");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const canSubmit =
    !isLoading &&
    ((inputMode === "text" && inputText.trim().length >= MIN_LENGTH) ||
      (inputMode === "file" && !!selectedFile));

  return (
    <section id="tool" aria-labelledby="tool-heading" className="py-12 md:py-16 bg-desk">
      <div className="container px-4">
        <div className="max-w-3xl mx-auto paper px-5 py-6 sm:px-8 md:px-12 md:py-10">
          <fieldset className="mb-6">
            <legend className="text-sm font-semibold text-muted-foreground mb-2">I'm a</legend>
            <div className="inline-flex rounded-lg border-2 border-input p-1 gap-1">
              {(["parent", "clinician"] as const).map((r) => (
                <label
                  key={r}
                  className={`cursor-pointer rounded-md px-4 py-2 text-sm font-semibold transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring ${
                    role === r ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-secondary"
                  }`}
                >
                  <input
                    type="radio"
                    name="role"
                    value={r}
                    checked={role === r}
                    onChange={() => onRoleChange(r)}
                    className="sr-only"
                  />
                  {r === "parent" ? "Parent or carer" : "Nurse or doctor"}
                </label>
              ))}
            </div>
          </fieldset>

          <h2 id="tool-heading" className="text-2xl md:text-3xl font-bold text-foreground mb-2">
            {role === "parent" ? "Paste the discharge note" : "Make a family care sheet"}
          </h2>
          <p className="text-muted-foreground mb-6">
            {role === "parent"
              ? "Copy the text from the hospital's discharge papers or patient portal, or upload a PDF or photo."
              : "Paste the discharge summary. You'll review every line PediBrief couldn't trace to the note, then send the family a link."}
          </p>

          <div className="flex flex-col sm:flex-row gap-3 mb-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => fileInputRef.current?.click()}
              disabled={isLoading}
            >
              <Upload aria-hidden="true" />
              Upload PDF or photo
            </Button>
            <Button type="button" variant="ghost" onClick={handleUseSample} disabled={isLoading}>
              <FileText aria-hidden="true" />
              Try a sample note
            </Button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp"
            onChange={handleFileSelect}
            className="hidden"
            tabIndex={-1}
            aria-hidden="true"
          />

          {fileError && (
            <p role="alert" className="flex items-start gap-2 text-destructive mb-4">
              <AlertCircle className="w-5 h-5 mt-0.5 shrink-0" aria-hidden="true" />
              {fileError}
            </p>
          )}

          {inputMode === "file" && selectedFile && (
            <div className="mb-4 p-4 rounded-lg bg-secondary border border-border flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <FileText className="w-5 h-5 text-primary shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="font-semibold text-foreground truncate">{selectedFile.name}</p>
                  <p className="text-sm text-muted-foreground tabular-nums">
                    {(selectedFile.size / 1024).toFixed(1)} KB
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={handleRemoveFile}
                disabled={isLoading}
                aria-label={`Remove ${selectedFile.name}`}
              >
                <X aria-hidden="true" />
              </Button>
            </div>
          )}

          {inputMode === "text" && (
            <div className="mb-4">
              <Label htmlFor="discharge-textarea" className="sr-only">
                Discharge note text
              </Label>
              <Textarea
                id="discharge-textarea"
                placeholder="Paste the discharge note here…"
                className="min-h-[260px] text-base leading-relaxed resize-y border-2 focus-visible:border-primary"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                aria-invalid={tooShort || undefined}
                aria-describedby={tooShort ? "discharge-too-short privacy-note" : "privacy-note"}
                disabled={isLoading}
              />
              {tooShort && (
                <p id="discharge-too-short" className="flex items-center gap-2 text-warning text-sm mt-2">
                  <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  This looks too short to be a full discharge note. Paste the whole thing (at least {MIN_LENGTH} characters).
                </p>
              )}
            </div>
          )}

          <p id="privacy-note" className="text-sm text-muted-foreground mb-6 border-l-4 border-primary/40 pl-4">
            <span className="font-semibold text-foreground">Before you paste:</span> take out your child's name,
            date of birth, and record number. To write the summary, the note is sent to Google's Gemini AI.
            PediBrief doesn't save it, so once you leave the page it's gone.
          </p>

          {error && !isLoading && (
            <div role="alert" className="mb-4 p-4 rounded-lg border-2 border-destructive/40 bg-coral-light flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-destructive mt-0.5 shrink-0" aria-hidden="true" />
              <div>
                <p className="font-semibold text-destructive">The summary couldn't be created</p>
                <p className="text-foreground text-sm">{error}</p>
              </div>
            </div>
          )}

          <Button variant="hero" size="xl" className="w-full" onClick={handleSubmit} disabled={!canSubmit}>
            {isLoading ? (
              <>
                <Loader2 className="animate-spin" aria-hidden="true" />
                Writing the plain-language version…
              </>
            ) : (
              "Make it plain"
            )}
          </Button>
          <p aria-live="polite" className="text-sm text-muted-foreground mt-3 text-center min-h-[1.25rem]">
            {isLoading ? "Keep this page open. Longer notes can take a little while." : ""}
          </p>
        </div>
      </div>
    </section>
  );
}
