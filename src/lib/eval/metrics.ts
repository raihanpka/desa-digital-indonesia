// ==================================================================
// Metrik Information Retrieval (Gate 1). Fungsi murni.
// Relevansi dicatat pada tingkat dokumen sumber: potongan relevan bila
// kunci sumbernya ada di himpunan relevan R. Persamaan mengikuti Bab III.
// ==================================================================

/** Daftar kunci sumber hasil retrieval, urut dari peringkat 1. */
export type Ranked = string[];

export function precisionAtK(ranked: Ranked, relevant: Set<string>, k: number): number {
  const top = ranked.slice(0, k);
  return top.filter((s) => relevant.has(s)).length / k;
}

/** |R ∩ C_k| / |R|: sumber relevan yang muncul di k teratas, dihitung unik. */
export function recallAtK(ranked: Ranked, relevant: Set<string>, k: number): number {
  if (relevant.size === 0) return 0;
  const found = new Set(ranked.slice(0, k).filter((s) => relevant.has(s)));
  return found.size / relevant.size;
}

/** Kebalikan peringkat potongan relevan pertama; 0 jika di luar k. */
export function reciprocalRankAtK(ranked: Ranked, relevant: Set<string>, k: number): number {
  const i = ranked.slice(0, k).findIndex((s) => relevant.has(s));
  return i < 0 ? 0 : 1 / (i + 1);
}

/** nDCG@k biner. IDCG dibatasi min(k, |R|) agar nilai maksimum 1. */
export function ndcgAtK(ranked: Ranked, relevant: Set<string>, k: number): number {
  const dcg = ranked
    .slice(0, k)
    .reduce((s, src, i) => s + (relevant.has(src) ? 1 : 0) / Math.log2(i + 2), 0);
  const ideal = Math.min(k, relevant.size);
  let idcg = 0;
  for (let i = 0; i < ideal; i++) idcg += 1 / Math.log2(i + 2);
  return idcg === 0 ? 0 : dcg / idcg;
}

export type IRCase = { ranked: Ranked; relevant: Set<string> };
export type IRScores = { "Precision@5": number; "Recall@5": number; "MRR@3": number; "nDCG@10": number };

/** Rerata keempat metrik pada kueri grounded. */
export function scoreIR(cases: IRCase[]): IRScores {
  const mean = (f: (c: IRCase) => number) =>
    cases.length === 0 ? 0 : cases.reduce((s, c) => s + f(c), 0) / cases.length;
  return {
    "Precision@5": mean((c) => precisionAtK(c.ranked, c.relevant, 5)),
    "Recall@5": mean((c) => recallAtK(c.ranked, c.relevant, 5)),
    "MRR@3": mean((c) => reciprocalRankAtK(c.ranked, c.relevant, 3)),
    "nDCG@10": mean((c) => ndcgAtK(c.ranked, c.relevant, 10)),
  };
}

/** Jawaban dianggap menolak bila memuat penanda penolakan. */
export const isAbstention = (answer: string) =>
  /\b(maaf|tidak ditemukan|tidak tersedia|tidak (memiliki|memuat) informasi)\b/i.test(answer);

/**
 * Metrik penolakan. Abstain: porsi kueri unsupported yang ditolak (makin tinggi makin baik).
 * AnswerRate: porsi kueri grounded yang dijawab (makin tinggi makin baik).
 */
export function scoreAbstention(grounded: string[], unsupported: string[]) {
  const frac = (xs: string[], f: (a: string) => boolean) => (xs.length ? xs.filter(f).length / xs.length : 0);
  return {
    Abstain: frac(unsupported, isAbstention),
    AnswerRate: frac(grounded, (a) => !isAbstention(a)),
  };
}
