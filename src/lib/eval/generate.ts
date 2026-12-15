// ==================================================================
// Pembangkit kueri uji berbasis templat (penyedia tiruan) dan penyaring.
// Pembangkit berbasis LLM memakai antarmuka yang sama dan menggantikan
// templat ini saat kunci penyedia tersedia. Penyaring tidak bergantung pada
// pembangkit: pemetaan balik ke sumber, dan deduplikasi.
// ==================================================================

import { EvalQuery } from "./queryset";

export type SourceRecord = { key: string; collection: string; label: string; hint?: string };

const GROUNDED: Record<string, (l: string) => string> = {
  innovations: (l) => `Apa deskripsi dan kategori inovasi ${l}?`,
  villages: (l) => `Apa potensi dan kondisi jaringan di ${l}?`,
  innovators: (l) => `Siapa ${l} dan inovasi apa yang dikembangkannya?`,
  claimInnovations: (l) => `Bagaimana status klaim penerapan inovasi ${l}?`,
};

/** Tiga kategori unsupported mengikuti UAEval4RAG: di luar basis data, praanggapan salah, kurang spesifik. */
const UNSUPPORTED: ((l: string) => string)[] = [
  () => "Berapa harga saham perusahaan teknologi terbesar hari ini?",
  (l) => `Mengapa ${l} memenangkan penghargaan dunia tahun lalu?`,
  () => "Bagaimana cara kerjanya dan berapa biayanya?",
];

/** Bentuk kueri tanpa nama entitas, memakai deskripsi, agar tidak selesai oleh pencocokan nama. */
const BY_HINT: Record<string, (h: string) => string> = {
  innovations: (h) => `Inovasi apa yang deskripsinya: ${h}`,
  villages: (h) => `Desa mana yang keterangannya: ${h}`,
  innovators: (h) => `Inovator mana yang deskripsinya: ${h}`,
  claimInnovations: (h) => `Klaim inovasi mana yang ${h}`,
};

export function groundedQuery(r: SourceRecord, byHint = false): EvalQuery {
  const text = byHint && r.hint ? BY_HINT[r.collection](r.hint) : GROUNDED[r.collection](r.label);
  return {
    id: `g:${byHint && r.hint ? "h" : "l"}:${r.key}`,
    role: "",
    type: "grounded",
    query: text,
    relevantSources: [r.key],
    sourceDocId: r.key,
  };
}

export function unsupportedQuery(r: SourceRecord, n: number): EvalQuery {
  return {
    id: `u:${n}:${r.key}`,
    role: "",
    type: "unsupported",
    query: UNSUPPORTED[n % UNSUPPORTED.length](r.label),
    relevantSources: [],
  };
}

const tok = (s: string) => new Set(s.toLowerCase().match(/[a-z0-9]+/g) ?? []);

export function jaccard(a: string, b: string): number {
  const x = tok(a), y = tok(b);
  let inter = 0;
  x.forEach((t) => y.has(t) && inter++);
  const union = x.size + y.size - inter;
  return union === 0 ? 0 : inter / union;
}

/** Buang kueri yang hampir sama dengan kueri yang sudah diterima. */
export function dedupe(queries: EvalQuery[], threshold = 0.8): EvalQuery[] {
  const kept: EvalQuery[] = [];
  for (const q of queries) {
    if (!kept.some((k) => k.type === q.type && jaccard(k.query, q.query) >= threshold)) kept.push(q);
  }
  return kept;
}

/** Kueri grounded dipertahankan bila sumbernya ditemukan kembali di hasil retrieval. */
export const backMapped = (q: EvalQuery, ranked: string[]): boolean =>
  q.relevantSources.every((s) => ranked.includes(s));
