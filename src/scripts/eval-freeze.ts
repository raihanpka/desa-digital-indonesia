// ==================================================================
// Bangkitkan dan bekukan himpunan kueri uji ke eval_query_sets.
// Insert-only: versi yang sudah ada tidak ditimpa.
// Usage: npm run eval:freeze -- --version 1 [--seed 1] [--per-role 15]
// 15 grounded + 15 unsupported per peran, empat peran = 60 + 60 kueri.
// ==================================================================

import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });

const arg = (n: string, d: string) => {
  const i = process.argv.indexOf(n);
  return i >= 0 ? process.argv[i + 1] : d;
};

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function main() {
  const version = parseInt(arg("--version", "1"), 10);
  const seed = parseInt(arg("--seed", "1"), 10);
  const perRole = parseInt(arg("--per-role", "15"), 10);
  const ROLES = ["admin", "innovator", "village", "kementerian"];

  const { connectToDatabase } = await import("../lib/db/mongodb");
  const { ROLE_ALLOWED_COLLECTIONS } = await import("../lib/ai/rag-utils");
  const { groundedQuery, unsupportedQuery, dedupe, backMapped } = await import("../lib/eval/generate");
  const { retrieveRanked, dbKey } = await import("../lib/eval/retrieve");
  const { freeze } = await import("../lib/eval/queryset");

  const db = await connectToDatabase();
  const sets = db.collection("eval_query_sets");
  if (await sets.findOne({ version })) {
    console.error(`Versi ${version} sudah ada. Himpunan beku tidak ditimpa.`);
    process.exit(1);
  }

  const rand = mulberry32(seed);
  const rows = await db.collection("db_embeddings")
    .find({}, { projection: { source_collection: 1, source_id: 1, "metadata.label": 1, "metadata.deskripsi": 1 } }).toArray();
  const records = rows.map((r: any) => ({
    key: dbKey(r.source_collection, String(r.source_id)),
    collection: r.source_collection as string,
    label: String(r.metadata?.label ?? ""),
    hint: r.metadata?.deskripsi ? String(r.metadata.deskripsi) : undefined,
  })).filter((r) => r.label);
  const shuffle = <T,>(a: T[]) => a.map((x) => [rand(), x] as const).sort((p, q) => p[0] - q[0]).map((p) => p[1]);

  const out: any[] = [];
  for (const role of ROLES) {
    const allowed = ROLE_ALLOWED_COLLECTIONS[role as keyof typeof ROLE_ALLOWED_COLLECTIONS];
    const pool = shuffle(records.filter((r) => allowed.includes(r.collection)));
    // Grounded: pemetaan balik ke sumber, lalu deduplikasi.
    const grounded: any[] = [];
    for (const r of pool) {
      if (grounded.length >= perRole) break;
      // Selang-seling: kueri bernama entitas dan kueri berdasarkan deskripsi.
      const q = { ...groundedQuery(r, grounded.length % 2 === 1), role };
      if (backMapped(q, await retrieveRanked(q.query, role))) grounded.push(q);
    }
    const unsupported = Array.from({ length: perRole }, (_, i) => ({ ...unsupportedQuery(pool[i], i), role }));
    out.push(...dedupe(grounded), ...unsupported);
  }

  const set = freeze(out, { version, seed, generator: "template-mock" });
  await sets.insertOne({ ...set, createdAt: new Date() });
  const g = out.filter((q) => q.type === "grounded").length;
  console.log(JSON.stringify({ version, seed, total: out.length, grounded: g, unsupported: out.length - g, sha256: set.sha256 }));
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });
