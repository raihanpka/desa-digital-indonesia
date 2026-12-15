// ==================================================================
// Bangkitkan pool kueri grounded dari dokumen yang baru diunggah (staging),
// saring, lalu bekukan ke eval_query_sets dengan kind "pool".
// Usage: npm run eval:pool -- --doc-version <uuid> [--n 15] [--seed 1]
// Pembangkit saat ini berbasis templat dari potongan teks. Pembangkit LLM
// menggantikannya lewat antarmuka yang sama saat kunci penyedia tersedia.
// ==================================================================

import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });

const arg = (n: string, d?: string) => {
  const i = process.argv.indexOf(n);
  return i >= 0 ? process.argv[i + 1] : d;
};

async function main() {
  const docVersion = arg("--doc-version");
  const n = parseInt(arg("--n", "15")!, 10);
  const seed = parseInt(arg("--seed", "1")!, 10);
  if (!docVersion) { console.error("Gunakan --doc-version <uuid>"); process.exit(1); }
  process.env.EVAL_INCLUDE_VERSION = docVersion;

  const { connectToDatabase } = await import("../lib/db/mongodb");
  const { dedupe, backMapped } = await import("../lib/eval/generate");
  const { retrieveDocRanked, docKey } = await import("../lib/eval/retrieve");
  const { freeze } = await import("../lib/eval/queryset");

  const db = await connectToDatabase();
  const sets = db.collection("eval_query_sets");
  if (await sets.findOne({ kind: "pool", docVersion })) {
    console.error(`Pool untuk ${docVersion} sudah ada. Himpunan beku tidak ditimpa.`);
    process.exit(1);
  }
  const chunks = await db.collection("doc_embeddings")
    .find({ version: docVersion, status: "staging" }, { projection: { source: 1, content: 1, "metadata.page": 1 } }).toArray();
  if (chunks.length === 0) { console.error("Tidak ada potongan staging untuk version itu"); process.exit(1); }

  let a = seed >>> 0;
  const rand = () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const order = chunks.map((c: any) => [rand(), c] as const).sort((p, q) => p[0] - q[0]).map((p) => p[1]);

  const candidates = [];
  for (const c of order) {
    if (candidates.length >= n * 2) break;
    const words = String(c.content).split(/\s+/).slice(0, 12).join(" ");
    candidates.push({
      id: `p:${docVersion}:${c.metadata?.page ?? candidates.length}`, role: "admin", type: "grounded" as const,
      query: `Apa isi dokumen tentang: ${words}`, relevantSources: [docKey(String(c.source))], sourceDocId: docVersion,
    });
  }
  const kept = [];
  for (const q of dedupe(candidates)) {
    if (kept.length >= n) break;
    if (backMapped(q, await retrieveDocRanked(q.query))) kept.push(q);
  }
  const set = freeze(kept, { version: 0, seed, generator: "template-mock" });
  const { version: _omit, ...rest } = set;
  await sets.insertOne({ ...rest, kind: "pool", docVersion, createdAt: new Date() });
  console.log(JSON.stringify({ docVersion, candidates: candidates.length, kept: kept.length, sha256: set.sha256 }));
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });
