import type { PediatricSummary } from "@/components/SummaryDisplay";
import { extractTextFromPDF } from "@/utils/pdfExtractor";
import { SYSTEM_PROMPT } from "./prompt";
import { traceSummary, type SummarySources } from "@/lib/trace";

// Get API key from environment variable
const GEMINI_API_KEY = import.meta.env.VITE_GEMINI_API_KEY;

if (!GEMINI_API_KEY) {
  throw new Error("VITE_GEMINI_API_KEY environment variable is not set. Please create a .env file with your API key.");
}
// Using Gemini 2.5 Flash - good balance of performance and cost
// Model is a setting so it can be changed in Vercel without a code change.
// Default: gemini-3.5-flash-lite. It answers in seconds and is rarely overloaded, but rewrites less thoroughly than
// the full flash models. Set VITE_GEMINI_MODEL=gemini-3.8-flash for better rewrites when it isn't busy (it often 503s).
const GEMINI_MODEL = import.meta.env.VITE_GEMINI_MODEL || "gemini-3.5-flash-lite";
const GEMINI_API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;



export interface GeminiSummaryResponse {
  simpleExplanation: string;
  whatToDo: string[];
  whatNotToDo: string[];
  redFlags: string[];
  medications: Array<{
    name: string;
    dose: string;
    timing: string;
    notes?: string;
  }>;
  followUp: string[];
  expectedCourse: string;
  quizQuestions?: Array<{
    id: string;
    question: string;
    options: string[];
    correctOptionIndexes: number[];
    category: "redFlag" | "medication" | "care" | "followUp";
    explanation?: string;
    weight?: number;
  }>;
  sources?: SummarySources;
}

/**
 * Extracts text from an image or PDF file
 * For PDFs: uses pdfjs-dist for reliable text extraction
 * For images: uses Gemini's vision API
 */
async function extractTextFromFile(file: File): Promise<string> {
  const isPDF = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

  // For PDFs, use pdfjs-dist for more reliable extraction
  if (isPDF) {
    try {
      return await extractTextFromPDF(file);
    } catch (error) {
      console.warn('PDF extraction with pdfjs failed, trying Gemini:', error);
      // Fall through to Gemini vision as fallback
    }
  }

  // For images (or PDF fallback), use Gemini vision
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    
    reader.onload = async (e) => {
      try {
        const arrayBuffer = e.target?.result as ArrayBuffer;
        const base64 = btoa(
          new Uint8Array(arrayBuffer).reduce(
            (data, byte) => data + String.fromCharCode(byte),
            ""
          )
        );

        // Determine MIME type
        let mimeType = file.type;
        if (!mimeType) {
          if (file.name.toLowerCase().endsWith('.png')) {
            mimeType = 'image/png';
          } else if (file.name.toLowerCase().endsWith('.jpg') || file.name.toLowerCase().endsWith('.jpeg')) {
            mimeType = 'image/jpeg';
          } else if (file.name.toLowerCase().endsWith('.webp')) {
            mimeType = 'image/webp';
          } else {
            mimeType = 'image/png'; // default
          }
        }

        const extractPrompt = `Extract all text from this document/image. Return ONLY the extracted text exactly as it appears, preserving line breaks and formatting. Do not summarize, interpret, or modify the text. If the document is a discharge summary or medical document, extract all medical information exactly as written.`;

        const response = await fetch(
          `${GEMINI_API_URL}?key=${GEMINI_API_KEY}`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              contents: [
                {
                  parts: [
                    {
                      text: extractPrompt,
                    },
                    {
                      inline_data: {
                        mime_type: mimeType,
                        data: base64,
                      },
                    },
                  ],
                },
              ],
              generationConfig: {
                temperature: 0.1,
                topK: 40,
                topP: 0.95,
                maxOutputTokens: 8192,
              },
            }),
          }
        );

        if (!response.ok) {
          const errorData = await response.text();
          throw new Error(`Gemini API error: ${response.status} - ${errorData}`);
        }

        const data = await response.json();

        if (data.error) {
          throw new Error(`Gemini API error: ${data.error.message || JSON.stringify(data.error)}`);
        }

        if (!data.candidates || data.candidates.length === 0) {
          throw new Error(`No candidates in response`);
        }

        const candidate = data.candidates[0];
        if (!candidate.content || !candidate.content.parts || candidate.content.parts.length === 0) {
          throw new Error(`No content in response`);
        }

        const extractedText = candidate.content.parts[0].text || "";
        resolve(extractedText.trim());
      } catch (error) {
        reject(error);
      }
    };

    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.readAsArrayBuffer(file);
  });
}

/** JSON.parse, then a second try after fixing the slips models make most: trailing commas and smart quotes around keys */
function parseLenientJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (first) {
    const repaired = text
      .replace(/,\s*([}\]])/g, "$1")
      .replace(/[“”](\w+)[“”]\s*:/g, "\"$1\":");
    try {
      return JSON.parse(repaired);
    } catch {
      throw first;
    }
  }
}

/** Summarises a note, retrying once if the model returns JSON that can't be read */
export async function processDischargeSummary(
  dischargeText: string,
  file?: File
): Promise<PediatricSummary & { extractedTranscript?: string }> {
  try {
    return await processDischargeSummaryOnce(dischargeText, file);
  } catch (error) {
    if (error instanceof Error && error.message.includes("Failed to parse JSON")) {
      console.warn("Model returned unreadable JSON; retrying once");
      return processDischargeSummaryOnce(dischargeText, file);
    }
    throw error;
  }
}

async function processDischargeSummaryOnce(
  dischargeText: string,
  file?: File
): Promise<PediatricSummary & { extractedTranscript?: string }> {
  let finalText = dischargeText;
  let extractedTranscript: string | undefined;

  // If a file is provided, extract text from it first
  if (file) {
    try {
      extractedTranscript = await extractTextFromFile(file);
      finalText = extractedTranscript;
    } catch (error) {
      console.error("Error extracting text from file:", error);
      throw new Error(
        `Failed to extract text from file: ${error instanceof Error ? error.message : "Unknown error"}`
      );
    }
  }

  const prompt = `${SYSTEM_PROMPT}

Input discharge summary:
${finalText}

Output the JSON object now:`;

  try {
    const response = await fetch(
      `${GEMINI_API_URL}?key=${GEMINI_API_KEY}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: prompt,
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.3,
            topK: 40,
            topP: 0.95,
            maxOutputTokens: 16384, // Room for the JSON plus a source quote per line
            // JSON mode: the lite models sometimes leave trailing commas without it
            responseMimeType: "application/json",
          },
        }),
      }
    );

    if (!response.ok) {
      const errorData = await response.text();
      throw new Error(`Gemini API error: ${response.status} - ${errorData}`);
    }

    const data = await response.json();

    // Log the full response structure for debugging
    console.log("Full API response:", JSON.stringify(data, null, 2));

    // Check for errors in the response
    if (data.error) {
      throw new Error(`Gemini API error: ${data.error.message || JSON.stringify(data.error)}`);
    }

    // Check if candidates exist
    if (!data.candidates || data.candidates.length === 0) {
      throw new Error(`No candidates in response. Full response: ${JSON.stringify(data)}`);
    }

    const candidate = data.candidates[0];

    // Check if the response was truncated
    if (candidate.finishReason === "MAX_TOKENS") {
      throw new Error(
        `Response was truncated due to token limit. ` +
        `The model used ${data.usageMetadata?.thoughtsTokenCount || 0} thinking tokens. ` +
        `Please try again with a shorter discharge summary or the system will retry with increased limits.`
      );
    }

    // Check if candidate has content
    if (!candidate.content) {
      throw new Error(`Candidate has no content. Candidate: ${JSON.stringify(candidate)}`);
    }

    // Handle different response formats
    // When responseMimeType is "application/json", the structure might be different
    let responseText: string;
    
    // Check if content has parts (standard format)
    if (candidate.content.parts && candidate.content.parts.length > 0) {
      if (candidate.content.parts[0].text) {
        responseText = candidate.content.parts[0].text.trim();
      } else if (candidate.content.parts[0].inlineData) {
        // Handle inline data if present
        responseText = candidate.content.parts[0].inlineData.data;
      } else {
        // Try to stringify the part itself
        responseText = JSON.stringify(candidate.content.parts[0]);
      }
    } else {
      // When responseMimeType is "application/json", content might not have parts
      // Try alternative locations for the JSON response
      console.warn("Content has no parts, checking alternative response formats");
      console.log("Full candidate:", JSON.stringify(candidate, null, 2));
      
      // Check if there's a text field directly on the candidate
      if (candidate.text) {
        responseText = candidate.text.trim();
      } 
      // Check if the entire data object contains the JSON we need
      // Sometimes with responseMimeType, the JSON is in a different location
      else if (data.text) {
        responseText = data.text.trim();
      }
      // Try to find JSON in the response structure
      else {
        // Look for JSON-like structure in the response
        const responseStr = JSON.stringify(data);
        // Try to extract JSON from the stringified response
        responseText = responseStr;
      }
    }
    
    if (!responseText || responseText.length === 0) {
      throw new Error(`Could not extract response text. Full response: ${JSON.stringify(data, null, 2)}`);
    }

    // Log the raw response for debugging
    console.log("Raw Gemini response (first 1000 chars):", responseText.substring(0, 1000));

    // Try to extract JSON from the response (in case it's wrapped in markdown or has extra text)
    let jsonText = responseText;
    
    // Remove markdown code blocks if present (handle multiline and case-insensitive)
    jsonText = jsonText.replace(/^```json\s*/i, "").replace(/\s*```$/m, "");
    jsonText = jsonText.replace(/^```\s*/i, "").replace(/\s*```$/m, "");
    
    // Find the JSON object by finding the first { and matching }
    const firstBrace = jsonText.indexOf('{');
    if (firstBrace === -1) {
      throw new Error(`No JSON object found in response. Response: ${responseText.substring(0, 300)}...`);
    }
    
    // Find the matching closing brace by counting braces
    let braceCount = 0;
    let lastBrace = -1;
    for (let i = firstBrace; i < jsonText.length; i++) {
      if (jsonText[i] === '{') braceCount++;
      if (jsonText[i] === '}') {
        braceCount--;
        if (braceCount === 0) {
          lastBrace = i;
          break;
        }
      }
    }
    
    if (lastBrace === -1 || lastBrace <= firstBrace) {
      throw new Error(`Incomplete JSON object in response. Response: ${responseText.substring(0, 300)}...`);
    }
    
    jsonText = jsonText.substring(firstBrace, lastBrace + 1);
    
    console.log("Extracted JSON text (first 500 chars):", jsonText.substring(0, 500));

    // Parse the JSON
    let parsed: GeminiSummaryResponse;
    try {
      parsed = parseLenientJson(jsonText) as GeminiSummaryResponse;
    } catch (parseError) {
      console.error("JSON parse error:", parseError);
      console.error("Full JSON text:", jsonText);
      throw new Error(
        `Failed to parse JSON response: ${parseError instanceof Error ? parseError.message : "Unknown error"}. ` +
        `Response preview: ${responseText.substring(0, 300)}...`
      );
    }

    // Validate and transform to PediatricSummary format
    const summary: PediatricSummary & { extractedTranscript?: string } = {
      simpleExplanation: parsed.simpleExplanation || "The discharge summary was processed, but no explanation could be extracted.",
      whatToDo: Array.isArray(parsed.whatToDo) ? parsed.whatToDo : [],
      whatNotToDo: Array.isArray(parsed.whatNotToDo) ? parsed.whatNotToDo : [],
      redFlags: Array.isArray(parsed.redFlags) ? parsed.redFlags : [],
      medications: Array.isArray(parsed.medications) ? parsed.medications : [],
      followUp: Array.isArray(parsed.followUp) ? parsed.followUp : [],
      expectedCourse: parsed.expectedCourse || "The discharge summary does not specify what to expect over the next few days.",
      extractedTranscript: extractedTranscript,
    };

    // Check every line against the original note so the app can show where it came from
    summary.traces = traceSummary(summary, parsed.sources, finalText);

    // Attach quiz questions if present, with basic validation and defaults
    if (Array.isArray(parsed.quizQuestions)) {
      summary.quizQuestions = parsed.quizQuestions
        .filter((q) => q && q.question && Array.isArray(q.options) && q.options.length >= 2)
        .map((q) => {
          // Clamp options to max 4 as per spec (LLM should not generate "all of the above" type options)
          const options = q.options.filter(opt => opt && opt.trim()).slice(0, 4);
          const maxIndex = options.length - 1;
          const uniqueCorrectIndexes = Array.from(
            new Set(
              (q.correctOptionIndexes || [])
                .filter((idx) => Number.isInteger(idx) && idx >= 0 && idx <= maxIndex)
            )
          );

          // Derive a default weight if not provided
          let weight = q.weight;
          if (typeof weight !== "number" || Number.isNaN(weight)) {
            switch (q.category) {
              case "redFlag":
                weight = 30;
                break;
              case "medication":
                weight = 25;
                break;
              case "followUp":
                weight = 20;
                break;
              case "care":
              default:
                weight = 15;
            }
          }

          return {
            id: q.id || q.question.slice(0, 32),
            question: q.question,
            options,
            correctOptionIndexes: uniqueCorrectIndexes.length > 0 ? uniqueCorrectIndexes : [0],
            category: q.category ?? "care",
            explanation: q.explanation,
            weight,
          };
        });
    }

    return summary;
  } catch (error) {
    console.error("Error processing discharge summary:", error);
    throw new Error(
      `Failed to process discharge summary: ${error instanceof Error ? error.message : "Unknown error"}`
    );
  }
}

export async function gradeQuizAnswer(
  question: string,
  correctAnswer: string,
  userAnswer: string,
  summaryContext: string
): Promise<{ isCorrect: boolean; feedback: string }> {
  const gradingPrompt = `You are grading a parent's answer to a quiz question about their child's discharge instructions.

Question: ${question}
Correct Answer (key points): ${correctAnswer}
User's Answer: ${userAnswer}

Context from discharge summary:
${summaryContext}

Evaluate if the user's answer demonstrates understanding of the key points. The answer does not need to match word-for-word, but should show comprehension of the essential safety-critical information.

Output a JSON object with this exact structure:
{
  "isCorrect": true or false,
  "feedback": "A brief, encouraging feedback message explaining what was correct or what key points were missed"
}

Be lenient with language differences but strict on safety-critical information. If the answer captures the essential meaning, mark it as correct.

Output ONLY the JSON object, nothing else.`;

  try {
    const response = await fetch(
      `${GEMINI_API_URL}?key=${GEMINI_API_KEY}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: gradingPrompt,
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.2,
            topK: 40,
            topP: 0.95,
            maxOutputTokens: 256,
          },
        }),
      }
    );

    if (!response.ok) {
      const errorData = await response.text();
      throw new Error(`Gemini API error: ${response.status} - ${errorData}`);
    }

    const data = await response.json();

    // Check for errors in the response
    if (data.error) {
      throw new Error(`Gemini API error: ${data.error.message || JSON.stringify(data.error)}`);
    }

    // Check if candidates exist
    if (!data.candidates || data.candidates.length === 0) {
      throw new Error(`No candidates in response. Full response: ${JSON.stringify(data)}`);
    }

    const candidate = data.candidates[0];

    // Check if candidate has content
    if (!candidate.content) {
      throw new Error(`Candidate has no content. Candidate: ${JSON.stringify(candidate)}`);
    }

    // Check if content has parts
    if (!candidate.content.parts || candidate.content.parts.length === 0) {
      throw new Error(`Content has no parts. Content: ${JSON.stringify(candidate.content)}`);
    }

    // Handle different response formats
    let responseText: string;
    
    if (candidate.content.parts[0].text) {
      responseText = candidate.content.parts[0].text.trim();
    } else if (candidate.content.parts[0].inlineData) {
      responseText = candidate.content.parts[0].inlineData.data;
    } else {
      console.warn("Unexpected response format, attempting to parse entire response as JSON");
      responseText = JSON.stringify(data);
    }

    // Try to extract JSON from the response
    let jsonText = responseText;
    
    // Remove markdown code blocks if present
    if (jsonText.startsWith("```json")) {
      jsonText = jsonText.replace(/^```json\s*/, "").replace(/\s*```$/, "");
    } else if (jsonText.startsWith("```")) {
      jsonText = jsonText.replace(/^```\s*/, "").replace(/\s*```$/, "");
    }

    // Parse the JSON
    const parsed = JSON.parse(jsonText) as { isCorrect: boolean; feedback: string };

    return {
      isCorrect: parsed.isCorrect ?? false,
      feedback: parsed.feedback || "Thank you for your answer.",
    };
  } catch (error) {
    console.error("Error grading quiz answer:", error);
    // Fallback to a simple check
    const keywords = correctAnswer.toLowerCase().split(/[;,\s]+/);
    const answerLower = userAnswer.toLowerCase();
    const matchedKeywords = keywords.filter(
      (kw) => kw.length > 3 && answerLower.includes(kw)
    );
    const isCorrect = matchedKeywords.length >= Math.min(3, keywords.length / 3);

    return {
      isCorrect,
      feedback: isCorrect
        ? "Great! You've correctly identified the key points."
        : `The key points to remember are: ${correctAnswer.split(";").slice(0, 2).join(", ")}. Try to include these in your answer.`,
    };
  }
}


export interface TranslatableSummary {
  simpleExplanation: string;
  whatToDo: string[];
  whatNotToDo: string[];
  redFlags: string[];
  medications: Array<{ name: string; dose: string; timing: string; notes?: string }>;
  followUp: string[];
  expectedCourse: string;
  /** The sheet's headings and fixed phrases, so the whole page reads in one language */
  labels?: Record<string, string>;
}

/**
 * Translates the plain-language care sheet for families who read another language better than English.
 * Translates the sheet only (never the original note), keeping the same structure so lines stay matched.
 */
export async function translateSummary(summary: TranslatableSummary, language: string): Promise<TranslatableSummary> {
  const source: TranslatableSummary = {
    simpleExplanation: summary.simpleExplanation,
    whatToDo: summary.whatToDo,
    whatNotToDo: summary.whatNotToDo,
    redFlags: summary.redFlags,
    medications: summary.medications.map(({ name, dose, timing, notes }) => ({ name, dose, timing, notes })),
    followUp: summary.followUp,
    expectedCourse: summary.expectedCourse,
    labels: summary.labels,
  };

  const prompt = `Translate this child's hospital care sheet from English into ${language} for a parent.

Rules:
- Translate every string value. Keep the JSON keys and structure exactly the same, with the same number of items in every array, in the same order.
- Use simple, everyday ${language} a parent would use at home, not formal or medical language.
- Keep medicine names exactly as written in English. Keep every number, dose, unit, and time exactly (e.g. "15 mg/kg", "every 6 hours" keeps the 6).
- Do not add, remove, soften, or explain anything. Translate only.
- Output ONLY the JSON object.

${JSON.stringify(source)}`;

  const response = await fetch(`${GEMINI_API_URL}?key=${GEMINI_API_KEY}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.1, maxOutputTokens: 16384, responseMimeType: "application/json" },
    }),
  });
  if (!response.ok) {
    throw new Error(`The translation service returned an error (${response.status}).`);
  }
  const data = await response.json();
  const text: string | undefined = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error("The translation came back empty.");
  const json = text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
  const parsed = JSON.parse(json) as TranslatableSummary;

  // Keep lines matched to the English: fall back to English for any section that came back the wrong length
  const same = <T,>(t: T[] | undefined, en: T[]) => (Array.isArray(t) && t.length === en.length ? t : en);
  return {
    simpleExplanation: parsed.simpleExplanation || source.simpleExplanation,
    whatToDo: same(parsed.whatToDo, source.whatToDo),
    whatNotToDo: same(parsed.whatNotToDo, source.whatNotToDo),
    redFlags: same(parsed.redFlags, source.redFlags),
    medications: same(parsed.medications, source.medications),
    followUp: same(parsed.followUp, source.followUp),
    expectedCourse: parsed.expectedCourse || source.expectedCourse,
    labels: { ...source.labels, ...(parsed.labels ?? {}) },
  };
}
