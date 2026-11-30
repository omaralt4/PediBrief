// The clinician hand-off link. The checked care sheet is compressed into the part of the link after "#".
// Browsers never send that part to a server, so the sheet goes from the clinician's screen to the
// family's phone without PediBrief storing it. The original note is never included.

import type { PediatricSummary } from "@/components/SummaryDisplay";

const toBase64Url = (bytes: Uint8Array) =>
  btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(""))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

const fromBase64Url = (s: string) =>
  Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

async function pipe(bytes: Uint8Array<ArrayBuffer>, stream: CompressionStream | DecompressionStream) {
  const out = new Response(new Blob([bytes]).stream().pipeThrough(stream));
  return new Uint8Array(await out.arrayBuffer()) as Uint8Array<ArrayBuffer>;
}

export async function encodeSheet(summary: PediatricSummary): Promise<string> {
  // Leave out the uploaded document's text: it can contain names and record numbers
  const { extractedTranscript, ...sheet } = summary;
  const json = new TextEncoder().encode(JSON.stringify({ v: 1, sheet }));
  const packed = await pipe(json, new CompressionStream("deflate-raw"));
  return `${window.location.origin}${window.location.pathname}#sheet=${toBase64Url(packed)}`;
}

export async function decodeSheetFromHash(hash: string): Promise<PediatricSummary | null> {
  const match = hash.match(/#sheet=([A-Za-z0-9_-]+)/);
  if (!match) return null;
  const json = await pipe(fromBase64Url(match[1]), new DecompressionStream("deflate-raw"));
  const parsed = JSON.parse(new TextDecoder().decode(json));
  if (parsed?.v !== 1 || !parsed.sheet) throw new Error("This link is from a different version of PediBrief.");
  return parsed.sheet as PediatricSummary;
}
