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
  const { retrieveRanked, retrieveDocRanked } = await import("../lib/eval/retrieve");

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
  const report: Record<string, unknown> = { version, sha256: set.sha256, queries: grounded.length, ...result };

  // Pool dokumen baru: Recall@5 dicatat sebagai bukti cakupan, bukan syarat lolos.
  const docVersion = process.env.EVAL_INCLUDE_VERSION;
  if (docVersion) {
    const pool: any = await db.collection("eval_query_sets").findOne({ kind: "pool", docVersion });
    if (pool && verify(pool)) {
      const { recallAtK } = await import("../lib/eval/metrics");
      let sum = 0;
      for (const q of pool.queries) sum += recallAtK(await retrieveDocRanked(q.query), new Set<string>(q.relevantSources), 5);
      report.pool = { queries: pool.queries.length, "Recall@5": pool.queries.length ? sum / pool.queries.length : null };
    }
  }

  // Catat ke MLflow bila server diset. Kegagalan pencatatan tidak mengubah keputusan gerbang.
  if (process.env.MLFLOW_TRACKING_URI) {
    try {
      const { logRun } = await import("../lib/eval/mlflow");
      const { loadAIConfig } = await import("../lib/ai/config");
      const c = loadAIConfig();
      const runId = await logRun(process.env.MLFLOW_TRACKING_URI, {
        experiment: process.env.MLFLOW_EXPERIMENT || "gate-1",
        runName: `gate1-v${version}-${result.status}`,
        params: {
          queryset_version: version, queryset_sha256: set.sha256, embedding_provider: c.embeddingProvider,
          embedding_model: c.embeddingModel, reranker_enabled: c.rerankerEnabled, reranker_model: c.rerankerModel,
          candidate_top_n: c.candidateTopN, final_top_k: c.finalTopK, max_drop: result.maxDrop, status: result.status,
        },
        metrics: {
          ...Object.fromEntries(result.metrics.filter((m) => m.current !== null).map((m) => [m.name.replace("@", "_at_"), m.current as number])),
          ...((report.pool as any)?.["Recall@5"] != null ? { pool_Recall_at_5: (report.pool as any)["Recall@5"] } : {}),
        },
      });
      console.error(`[mlflow] run_id=${runId}`);
    } catch (e) {
      console.error("[mlflow] pencatatan dilewati:", (e as Error).message);
    }
  }
  if (arg("--out")) writeFileSync(arg("--out")!, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
  process.exit(result.status === "PASSED" ? 0 : 1);
}

main().catch((e) => { console.error(e); process.exit(1); });
