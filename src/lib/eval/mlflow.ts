// ==================================================================
// Pencatatan run ke MLflow lewat REST API. Aktif bila MLFLOW_TRACKING_URI diset.
// Satu eksekusi evaluasi = satu run: parameter konfigurasi dan metrik.
// ==================================================================

export type MlflowRun = {
  experiment: string;
  runName: string;
  params: Record<string, string | number | boolean>;
  metrics: Record<string, number>;
};

async function call(base: string, method: "GET" | "POST", path: string, body?: unknown, fetchImpl: typeof fetch = fetch) {
  const res = await fetchImpl(`${base.replace(/\/$/, "")}/api/2.0/mlflow/${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`MLflow ${path} HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json() as Promise<any>;
}

async function experimentId(base: string, name: string, f: typeof fetch): Promise<string> {
  const found = await fetchImpl(base, name, f);
  if (found) return found;
  const created = await call(base, "POST", "experiments/create", { name }, f);
  return created.experiment_id;
}

async function fetchImpl(base: string, name: string, f: typeof fetch): Promise<string | null> {
  const res = await f(
    `${base.replace(/\/$/, "")}/api/2.0/mlflow/experiments/get-by-name?experiment_name=${encodeURIComponent(name)}`,
    { signal: AbortSignal.timeout(10000) }
  );
  if (res.status === 404) return null;
  if (!res.ok) {
    const text = await res.text();
    // MLflow mengembalikan 404 RESOURCE_DOES_NOT_EXIST untuk eksperimen yang belum ada.
    if (text.includes("RESOURCE_DOES_NOT_EXIST")) return null;
    throw new Error(`MLflow get-by-name HTTP ${res.status}: ${text.slice(0, 200)}`);
  }
  return (await res.json()).experiment?.experiment_id ?? null;
}

/** Catat satu run. Mengembalikan run_id. */
export async function logRun(base: string, run: MlflowRun, f: typeof fetch = fetch): Promise<string> {
  const exp = await experimentId(base, run.experiment, f);
  const now = Date.now();
  const created = await call(base, "POST", "runs/create", { experiment_id: exp, start_time: now, run_name: run.runName }, f);
  const runId: string = created.run.info.run_id;
  await call(base, "POST", "runs/log-batch", {
    run_id: runId,
    params: Object.entries(run.params).map(([key, value]) => ({ key, value: String(value) })),
    metrics: Object.entries(run.metrics).map(([key, value]) => ({ key, value, timestamp: now, step: 0 })),
  }, f);
  await call(base, "POST", "runs/update", { run_id: runId, status: "FINISHED", end_time: Date.now() }, f);
  return runId;
}
