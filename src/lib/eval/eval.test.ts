/**
 * @jest-environment node
 */
import { precisionAtK, recallAtK, reciprocalRankAtK, ndcgAtK, scoreIR } from "./metrics";
import { evaluateGate } from "./gate";
import { freeze, verify } from "./queryset";

const R = new Set(["a", "b"]);

describe("metrik IR (hitung tangan)", () => {
  // ranked: x a y b z
  const ranked = ["x", "a", "y", "b", "z"];
  it("Precision@5 = 2/5", () => expect(precisionAtK(ranked, R, 5)).toBeCloseTo(0.4));
  it("Recall@5 = 2/2", () => expect(recallAtK(ranked, R, 5)).toBe(1));
  it("Recall@2 = 1/2", () => expect(recallAtK(ranked, R, 2)).toBe(0.5));
  it("MRR@3 = 1/2 (a di peringkat 2)", () => expect(reciprocalRankAtK(ranked, R, 3)).toBe(0.5));
  it("MRR@1 = 0 (relevan pertama di luar k)", () => expect(reciprocalRankAtK(ranked, R, 1)).toBe(0));
  it("nDCG@10 sesuai hitungan tangan", () => {
    const dcg = 1 / Math.log2(3) + 1 / Math.log2(5);
    const idcg = 1 / Math.log2(2) + 1 / Math.log2(3);
    expect(ndcgAtK(ranked, R, 10)).toBeCloseTo(dcg / idcg, 10);
  });
  it("nDCG bernilai 1 untuk urutan sempurna walau |R| < k", () => {
    expect(ndcgAtK(["a", "b", "x"], R, 10)).toBeCloseTo(1, 10);
  });
  it("scoreIR merata-ratakan kueri", () => {
    const s = scoreIR([
      { ranked: ["a", "b"], relevant: R },
      { ranked: ["x", "y"], relevant: R },
    ]);
    expect(s["Recall@5"]).toBe(0.5);
    expect(s["MRR@3"]).toBe(0.5);
  });
});

describe("evaluateGate", () => {
  const base = { "Precision@5": 0.5, "Recall@5": 0.8 };
  it("PASSED bila tidak ada perubahan", () => {
    expect(evaluateGate(base, base).status).toBe("PASSED");
  });
  it("PASSED bila turun 3 persen", () => {
    expect(evaluateGate(base, { "Precision@5": 0.485, "Recall@5": 0.776 }).status).toBe("PASSED");
  });
  it("BLOCKED bila satu metrik turun 8 persen walau lain naik", () => {
    const r = evaluateGate(base, { "Precision@5": 0.46, "Recall@5": 0.9 });
    expect(r.status).toBe("BLOCKED");
    expect(r.metrics.find((m) => m.name === "Precision@5")?.passed).toBe(false);
  });
  it("BLOCKED bila metrik hilang", () => {
    expect(evaluateGate(base, { "Precision@5": 0.5 }).status).toBe("BLOCKED");
  });
  it("tanpa metrik acuan tidak pernah PASSED", () => {
    expect(evaluateGate({}, {}).status).toBe("BLOCKED");
  });
});

describe("queryset beku", () => {
  const qs = [{ id: "1", role: "admin", type: "grounded" as const, query: "q", relevantSources: ["b", "a"] }];
  it("hash stabil dan tidak tergantung urutan sumber relevan", () => {
    const a = freeze(qs, { version: 1, seed: 1, generator: "t" });
    const b = freeze([{ ...qs[0], relevantSources: ["a", "b"] }], { version: 1, seed: 1, generator: "t" });
    expect(a.sha256).toBe(b.sha256);
  });
  it("verify gagal bila isi diubah", () => {
    const a = freeze(qs, { version: 1, seed: 1, generator: "t" });
    a.queries[0].query = "diubah";
    expect(verify(a)).toBe(false);
  });
});

import { isAbstention, scoreAbstention } from "./metrics";
describe("abstain", () => {
  it("mengenali penolakan", () => {
    expect(isAbstention("Maaf, informasi tersebut tidak ditemukan di basis data kami.")).toBe(true);
    expect(isAbstention("Inovasi LisajaNet berada di Jawa Tengah.")).toBe(false);
  });
  it("menghitung Abstain dan AnswerRate", () => {
    const s = scoreAbstention(["Jawaban A", "Maaf, tidak ditemukan"], ["Maaf", "Jawaban palsu", "tidak tersedia", "Maaf"]);
    expect(s.AnswerRate).toBe(0.5);
    expect(s.Abstain).toBe(0.75);
  });
});
