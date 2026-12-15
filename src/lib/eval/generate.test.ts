/**
 * @jest-environment node
 */
import { groundedQuery, unsupportedQuery, dedupe, jaccard, backMapped } from "./generate";

const rec = { key: "db:innovations:1", collection: "innovations", label: "BaKaNet" };

describe("pembangkit kueri", () => {
  it("kueri grounded menunjuk sumbernya", () => {
    const q = groundedQuery(rec);
    expect(q.type).toBe("grounded");
    expect(q.relevantSources).toEqual(["db:innovations:1"]);
    expect(q.query).toContain("BaKaNet");
  });
  it("kueri berbasis deskripsi tidak memuat nama entitas", () => {
    const q = groundedQuery({ ...rec, hint: "Aplikasi untuk perikanan" }, true);
    expect(q.query).toContain("Aplikasi untuk perikanan");
    expect(q.query).not.toContain("BaKaNet");
    expect(q.relevantSources).toEqual(["db:innovations:1"]);
  });
  it("kueri unsupported tidak punya sumber relevan", () => {
    expect(unsupportedQuery(rec, 0).relevantSources).toEqual([]);
  });
});

describe("penyaring", () => {
  it("dedupe membuang kueri yang hampir sama", () => {
    const a = { ...groundedQuery(rec), query: "apa deskripsi inovasi BaKaNet" };
    const b = { ...a, id: "x", query: "apa deskripsi inovasi BaKaNet ya" };
    expect(dedupe([a, b], 0.8)).toHaveLength(1);
  });
  it("dedupe mempertahankan kueri yang berbeda", () => {
    const a = { ...groundedQuery(rec), query: "apa deskripsi inovasi BaKaNet" };
    const b = { ...a, id: "x", query: "siapa inovator desa Sumiko" };
    expect(dedupe([a, b])).toHaveLength(2);
  });
  it("pemetaan balik menolak sumber yang tidak ditemukan", () => {
    const q = groundedQuery(rec);
    expect(backMapped(q, ["db:innovations:1", "x"])).toBe(true);
    expect(backMapped(q, ["x"])).toBe(false);
  });
  it("jaccard dua teks sama bernilai 1", () => expect(jaccard("a b", "b a")).toBe(1));
});
