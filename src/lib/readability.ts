// Flesch–Kincaid grade level: roughly the school year needed to read the text comfortably.
// No imports, so the eval script can use it under plain Node.

function syllables(word: string): number {
  const w = word.toLowerCase().replace(/[^a-z]/g, "");
  if (w.length <= 3) return 1;
  const trimmed = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "");
  const groups = trimmed.match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups ? groups.length : 1);
}

export function fleschKincaidGrade(text: string): number {
  const sentenceCount = Math.max(1, (text.match(/[.!?]+(\s|$)|\n+/g) || []).length);
  const wordList: string[] = text.match(/[A-Za-z][A-Za-z'-]*/g) ?? [];
  if (wordList.length === 0) return 0;
  const syllableCount = wordList.reduce((n, w) => n + syllables(w), 0);
  const grade = 0.39 * (wordList.length / sentenceCount) + 11.8 * (syllableCount / wordList.length) - 15.59;
  return Math.round(grade * 10) / 10;
}
