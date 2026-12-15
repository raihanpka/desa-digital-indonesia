// Uji asap pencarian: npm run smoke:search -- "pertanyaan" [role]
import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });

async function main() {
  const query = process.argv[2] ?? "inovasi perikanan";
  const role = process.argv[3] ?? "guest";
  const { searchAllSources } = await import("../lib/ai/rag-utils");
  const r = await searchAllSources(query, role);
  console.log(JSON.stringify({
    query, role, docHits: r.docResults.length, dbHits: r.dbResults.length,
    dbCollections: [...new Set(r.dbResults.map((d: any) => d.source_collection))],
  }));
  process.exit(0);
}
main().catch((e) => { console.error(e); process.exit(1); });
