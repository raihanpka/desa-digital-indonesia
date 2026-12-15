/**
 * @jest-environment node
 */
import { logRun } from "./mlflow";

describe("logRun", () => {
  it("membuat eksperimen bila belum ada, lalu mencatat run", async () => {
    const calls: string[] = [];
    const f: any = async (url: string, init?: any) => {
      calls.push(`${init?.method ?? "GET"} ${url.split("/mlflow/")[1].split("?")[0]}`);
      if (url.includes("get-by-name")) return { status: 404, ok: false, text: async () => "RESOURCE_DOES_NOT_EXIST" };
      if (url.includes("experiments/create")) return { ok: true, json: async () => ({ experiment_id: "7" }) };
      if (url.includes("runs/create")) return { ok: true, json: async () => ({ run: { info: { run_id: "abc" } } }) };
      return { ok: true, json: async () => ({}) };
    };
    const id = await logRun("http://x", { experiment: "e", runName: "r", params: { k: 5 }, metrics: { m: 0.5 } }, f);
    expect(id).toBe("abc");
    expect(calls).toEqual([
      "GET experiments/get-by-name", "POST experiments/create", "POST runs/create", "POST runs/log-batch", "POST runs/update",
    ]);
  });
});
