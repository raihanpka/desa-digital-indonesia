// ==================================================================
// Gate 1: hitung metrik IR pada kueri grounded himpunan beku dan putuskan
// PASSED atau BLOCKED terhadap skor acuan tetap.
// Usage: npm run eval:gate -- --version 1 --baseline eval/baseline.json [--write-baseline] [--out report.json]
// Exit 1 bila BLOCKED atau hash himpunan tidak cocok.
// ==================================================================

import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
import { readFileSync, writeFileSync, existsSync } from "fs";

const arg = (n: string, d?: string) => {
  const i = process.argv.indexOf(n);
  return i >= 0 ? process.argv[i + 1] : d;
};

async function main() {
  const version = parseInt(arg("--version", "1")!, 10);
  const baselinePath = arg("--baseline", "eval/baseline.json")!;
  const { connectToDatabase } = await import("../lib/db/mongodb");
  const { scoreIR } = await import("../lib/eval/metrics");
  const { evaluateGate } = await import("../lib/eval/gate");
  const { verify } = await import("../lib/eval/queryset");
  const { retrieveRanked } = await import("../lib/eval/retrieve");

  const db = await connectToDatabase();
  const set: any = await db.collection("eval_query_sets").findOne({ version });
  if (!set) { console.error(`Himpunan versi ${version} tidak ada`); process.exit(1); }
  if (!verify(set)) { console.error("Hash himpunan tidak cocok. Isi berubah setelah dibekukan."); process.exit(1); }

  const grounded = set.queries.filter((q: any) => q.type === "grounded");
  const cases = [];
  for (const q of grounded) {
    cases.push({ ranked: await retrieveRanked(q.query, q.role), relevant: new Set<string>(q.relevantSources) });
  }
  const current = scoreIR(cases);

  if (process.argv.includes("--write-baseline")) {
    writeFileSync(baselinePath, JSON.stringify({ version, sha256: set.sha256, scores: current }, null, 2));
    console.log(`Skor acuan ditulis ke ${baselinePath}`);
    console.log(JSON.stringify(current));
    process.exit(0);
  }
  if (!existsSync(baselinePath)) { console.error(`Skor acuan ${baselinePath} tidak ada`); process.exit(1); }
  const baseline = JSON.parse(readFileSync(baselinePath, "utf8"));
  if (baseline.sha256 !== set.sha256) { console.error("Skor acuan berasal dari himpunan lain"); process.exit(1); }

  const result = evaluateGate(baseline.scores, current);
  const report = { version, sha256: set.sha256, queries: grounded.length, ...result };
  if (arg("--out")) writeFileSync(arg("--out")!, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
  process.exit(result.status === "PASSED" ? 0 : 1);
}

main().catch((e) => { console.error(e); process.exit(1); });
