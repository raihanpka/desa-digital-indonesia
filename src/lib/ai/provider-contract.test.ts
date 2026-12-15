/**
 * @jest-environment node
 */
// Kontrak penyedia: assertion yang sama dijalankan pada penyedia tiruan dan penyedia asli.
// Penyedia tiruan sah dipakai hanya bila lolos kontrak yang sama dengan penyedia asli.
// Penyedia asli dijalankan dengan CONTRACT_REAL=1 dan OPENROUTER_API_KEY terisi.
import { embedMock, rerankMock, MOCK_EMBEDDING_DIM } from "./mock";
import { generateMock, REFUSAL } from "./generate";
import { embedWithOpenRouter, rerankWithOpenRouter } from "./openrouter";
import { generateAnswer } from "./generate";
import { loadAIConfig } from "./config";

const cos = (a: number[], b: number[]) => {
  const d = a.reduce((s, x, i) => s + x * b[i], 0);
  return d / (Math.hypot(...a) * Math.hypot(...b));
};

type Providers = {
  embed: (t: string) => Promise<number[]>;
  rerank: (q: string, docs: string[], n: number) => Promise<{ index: number; score: number }[]>;
  answer: (q: string, ctx: string[]) => Promise<string>;
};

const mock: Providers = {
  embed: async (t) => embedMock(t),
  rerank: async (q, d, n) => rerankMock(q, d, n),
  answer: async (_q, c) => generateMock(c),
};
const real: Providers = {
  embed: async (t) => (await embedWithOpenRouter(t, loadAIConfig())).vector,
  rerank: async (q, d, n) => (await rerankWithOpenRouter(q, d, n, loadAIConfig())).results,
  answer: (q, c) => generateAnswer(q, c, { ...process.env, GENERATOR_PROVIDER: "openrouter" }),
};

const cases: [string, Providers, boolean][] = [["mock", mock, true], ["real", real, process.env.CONTRACT_REAL === "1"]];

describe.each(cases)("kontrak penyedia %s", (name, p, enabled) => {
  const t = enabled ? it : it.skip;
  const timeout = 60000;

  t("embedding: vektor angka hingga, panjang tetap, kueri mirip lebih dekat", async () => {
    const a = await p.embed("inovasi pertanian padi untuk desa");
    const b = await p.embed("aplikasi pertanian padi desa");
    const c = await p.embed("peraturan daerah hak ulayat masyarakat adat");
    expect(a.length).toBe(b.length);
    expect(a.every(Number.isFinite)).toBe(true);
    expect(cos(a, b)).toBeGreaterThan(cos(a, c));
    if (name === "real") console.log(`[kontrak] dimensi embedding asli = ${a.length}, tiruan = ${MOCK_EMBEDDING_DIM}`);
  }, timeout);

  t("rerank: indeks valid dan unik, skor hingga, urut menurun, maksimal topN", async () => {
    const docs = ["padi dan irigasi desa", "hak ulayat adat Baduy", "aplikasi pencatatan produksi padi", "dana desa 2026"];
    const r = await p.rerank("aplikasi padi", docs, 3);
    expect(r.length).toBeGreaterThan(0);
    expect(r.length).toBeLessThanOrEqual(3);
    expect(new Set(r.map((x) => x.index)).size).toBe(r.length);
    expect(r.every((x) => Number.isInteger(x.index) && x.index >= 0 && x.index < docs.length && Number.isFinite(x.score))).toBe(true);
    const sorted = [...r].sort((a, b) => b.score - a.score);
    expect(r.map((x) => x.index)).toEqual(sorted.map((x) => x.index));
    // dokumen yang jelas relevan harus di atas dokumen yang jelas tidak relevan
    expect([0, 2]).toContain(r[0].index);
  }, timeout);

  t("generator: menjawab dari konteks, menolak bila konteks kosong", async () => {
    const ans = await p.answer("Apa fungsi LisajaNet?", ["Inovasi: LisajaNet. Deskripsi: Aplikasi pencatatan hasil produksi padi."]);
    expect(typeof ans).toBe("string");
    expect(ans.length).toBeGreaterThan(0);
    const none = await p.answer("Berapa harga bitcoin hari ini?", []);
    expect(none).toMatch(/maaf|tidak ditemukan|tidak (memiliki|tersedia)/i);
    if (name === "mock") expect(none).toBe(REFUSAL);
  }, timeout);
});
