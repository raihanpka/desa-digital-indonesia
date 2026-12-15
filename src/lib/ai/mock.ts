// ==================================================================
// Penyedia tiruan untuk embedding dan reranker. Deterministik dan tanpa
// jaringan. Hanya membuktikan alur dan kontrak data, bukan kualitas retrieval.
// Aktif lewat EMBEDDING_PROVIDER=mock dan RERANKER_PROVIDER=mock.
// ==================================================================

import { RerankItem } from "./openrouter";

export const MOCK_EMBEDDING_DIM = 1024;

function tokenize(text: string): string[] {
  return text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
}

// FNV-1a 32 bit
function hash(token: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < token.length; i++) {
    h ^= token.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

/** Vektor kantong kata berhash, dinormalisasi L2. Teks sama menghasilkan vektor sama. */
export function embedMock(text: string, dim: number = MOCK_EMBEDDING_DIM): number[] {
  const v = new Array<number>(dim).fill(0);
  for (const t of tokenize(text)) {
    const h = hash(t);
    v[h % dim] += (h >>> 31) === 0 ? 1 : -1;
  }
  const norm = Math.sqrt(v.reduce((a, x) => a + x * x, 0));
  if (norm === 0) v[0] = 1;
  else for (let i = 0; i < dim; i++) v[i] /= norm;
  return v;
}

/** Skor = proporsi token kueri yang muncul di dokumen. Seri diselesaikan oleh urutan asli. */
export function rerankMock(query: string, documents: string[], topN: number): RerankItem[] {
  const q = new Set(tokenize(query));
  return documents
    .map((d, index) => {
      const dt = new Set(tokenize(d));
      let hit = 0;
      q.forEach((t) => dt.has(t) && hit++);
      return { index, score: q.size === 0 ? 0 : hit / q.size };
    })
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, topN);
}
