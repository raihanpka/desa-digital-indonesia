// ==================================================================
// Gate 2 bagian deterministik: metrik penolakan dari jawaban generator.
// Juga menulis JSONL (question, answer, contexts, ground_truth_sources) untuk
// penilai RAGAS (src/scripts/ragas_gate2.py).
// Usage: npm run eval:gate2 -- --version 2 [--baseline eval/baseline-gate2.json] [--write-baseline] [--dump eval/answers.jsonl]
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
  const baselinePath = arg("--baseline", "eval/baseline-gate2.json")!;
  const dump = arg("--dump");
  const { connectToDatabase } = await import("../lib/db/mongodb");
  const { scoreAbstention } = await import("../lib/eval/metrics");
  const { evaluateGate } = await import("../lib/eval/gate");
  const { verify } = await import("../lib/eval/queryset");
  const { retrieveContexts } = await import("../lib/eval/retrieve");
  const { generateAnswer } = await import("../lib/ai/generate");

  const db = await connectToDatabase();
  const set: any = await db.collection("eval_query_sets").findOne({ version });
  if (!set) { console.error(`Himpunan versi ${version} tidak ada`); process.exit(1); }
  if (!verify(set)) { console.error("Hash himpunan tidak cocok. Isi berubah setelah dibekukan."); process.exit(1); }

  // --limit n: contoh seimbang n/2 grounded dan n/2 unsupported, hanya untuk uji model. Bukan untuk keputusan gerbang.
  const limit = parseInt(arg("--limit", "0")!, 10);
  const pick = (type: string) => set.queries.filter((q: any) => q.type === type).slice(0, limit ? Math.ceil(limit / 2) : undefined);
  const queries = limit ? [...pick("grounded"), ...pick("unsupported")] : set.queries;
  const g: string[] = [], u: string[] = [], rows: string[] = [];
  for (const q of queries) {
    const contexts = await retrieveContexts(q.query, q.role);
    const answer = await generateAnswer(q.query, contexts);
    (q.type === "grounded" ? g : u).push(answer);
    rows.push(JSON.stringify({ id: q.id, type: q.type, question: q.query, answer, contexts, sources: q.relevantSources }));
  }
  if (dump) writeFileSync(dump, rows.join("\n") + "\n");
  const current = scoreAbstention(g, u);

  if (process.argv.includes("--write-baseline")) {
    writeFileSync(baselinePath, JSON.stringify({ version, sha256: set.sha256, scores: current }, null, 2));
    console.log(JSON.stringify(current));
    process.exit(0);
  }
  if (!existsSync(baselinePath)) { console.error(`Skor acuan ${baselinePath} tidak ada`); process.exit(1); }
  const baseline = JSON.parse(readFileSync(baselinePath, "utf8"));
  if (baseline.sha256 !== set.sha256) { console.error("Skor acuan berasal dari himpunan lain"); process.exit(1); }
  const result = evaluateGate(baseline.scores, current);
  console.log(JSON.stringify({ version, sha256: set.sha256, ...result }));
  process.exit(result.status === "PASSED" ? 0 : 1);
}

main().catch((e) => { console.error(e); process.exit(1); });
