/**
 * @jest-environment node
 */
import { embedMock, rerankMock, MOCK_EMBEDDING_DIM } from "./mock";
import { loadAIConfig } from "./config";

const cos = (a: number[], b: number[]) => a.reduce((s, x, i) => s + x * b[i], 0);

describe("embedMock", () => {
  it("deterministik dan berdimensi tetap", () => {
    const a = embedMock("inovasi desa digital");
    expect(a).toHaveLength(MOCK_EMBEDDING_DIM);
    expect(embedMock("inovasi desa digital")).toEqual(a);
  });

  it("teks yang berbagi kata lebih mirip daripada teks tidak terkait", () => {
    const q = embedMock("inovasi perikanan desa");
    expect(cos(q, embedMock("inovasi perikanan budidaya"))).toBeGreaterThan(
      cos(q, embedMock("peraturan dana anggaran"))
    );
  });

  it("vektor berpanjang satu", () => {
    const v = embedMock("a b c");
    expect(Math.sqrt(v.reduce((s, x) => s + x * x, 0))).toBeCloseTo(1, 6);
  });
});

describe("rerankMock", () => {
  const docs = ["peraturan dana desa", "inovasi perikanan desa", "profil inovator"];

  it("mengurutkan dokumen dengan kata kueri terbanyak ke atas", () => {
    const r = rerankMock("inovasi perikanan", docs, 3);
    expect(r[0].index).toBe(1);
  });

  it("memotong ke topN dan mempertahankan urutan asli saat seri", () => {
    const r = rerankMock("tidak ada kata cocok", docs, 2);
    expect(r.map((x) => x.index)).toEqual([0, 1]);
  });
});

describe("loadAIConfig untuk penyedia tiruan", () => {
  it("menerima mock pada embedding dan reranker", () => {
    const c = loadAIConfig({ EMBEDDING_PROVIDER: "mock", RERANKER_PROVIDER: "mock" } as any);
    expect(c.embeddingProvider).toBe("mock");
    expect(c.rerankerProvider).toBe("mock");
  });

  it("menolak reranker provider yang tidak dikenal", () => {
    expect(() => loadAIConfig({ RERANKER_PROVIDER: "foo" } as any)).toThrow(
      "RERANKER_PROVIDER tidak dikenal"
    );
  });
});

import { stripThink } from "./generate";
describe("stripThink", () => {
  it("membuang blok penalaran", () => {
    expect(stripThink("<think>mikir\nlama</think>\nJawaban akhir")).toBe("Jawaban akhir");
    expect(stripThink("Tanpa blok")).toBe("Tanpa blok");
  });
});
