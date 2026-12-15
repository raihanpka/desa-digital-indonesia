// ==================================================================
// Pembangkit jawaban untuk evaluasi Gate 2. Penyedia dipilih lewat
// GENERATOR_PROVIDER (openrouter | llamacpp | mock). Model lewat GENERATOR_MODEL.
// ==================================================================

import { loadAIConfig } from "./config";
import { chatWithOpenRouter } from "./openrouter";

export const REFUSAL = "Maaf, informasi tersebut tidak ditemukan di basis data kami.";

const SYSTEM =
  "Kamu asisten KMS Desa Digital Indonesia. Jawab hanya dari konteks. " +
  `Jika konteks tidak memuat jawaban, jawab persis: ${REFUSAL}`;

/** Jawaban tiruan: menolak bila konteks kosong, selain itu mengutip awal konteks pertama. */
export function generateMock(contexts: string[]): string {
  if (contexts.length === 0) return REFUSAL;
  return `Berdasarkan data: ${contexts[0].slice(0, 200)}`;
}

/** Buang blok penalaran (<think>...</think>) yang dikeluarkan sebagian model lokal. */
export const stripThink = (t: string) => t.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();

/** llama.cpp (llama-server) memakai API kompatibel OpenAI tanpa kunci. */
async function chatLlamaCpp(baseUrl: string, model: string | undefined, messages: unknown[], timeoutMs: number) {
  const res = await fetch(`${baseUrl.replace(/\/$/, "")}/v1/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model: model || "local", messages, temperature: 0, max_tokens: parseInt(process.env.GENERATOR_MAX_TOKENS || "256", 10) }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`llama-server HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const text: string | undefined = (await res.json())?.choices?.[0]?.message?.content;
  if (!text) throw new Error("Jawaban kosong dari llama-server");
  return text;
}

export async function generateAnswer(query: string, contexts: string[], env = process.env): Promise<string> {
  const provider = (env.GENERATOR_PROVIDER || "openrouter").toLowerCase();
  if (provider === "mock") return generateMock(contexts);
  if (provider === "llamacpp") {
    const base = env.LLAMACPP_BASE_URL;
    if (!base) throw new Error("LLAMACPP_BASE_URL belum diset");
    const ctx = contexts.map((c, i) => `[${i + 1}] ${c}`).join("\n");
    const text = await chatLlamaCpp(base, env.GENERATOR_MODEL, [
      { role: "system", content: SYSTEM },
      { role: "user", content: `Konteks:\n${ctx}\n\nPertanyaan: ${query}` },
    ], parseInt(env.AI_TIMEOUT_MS || "120000", 10));
    return stripThink(text);
  }
  if (provider !== "openrouter") throw new Error(`GENERATOR_PROVIDER tidak dikenal: ${provider}`);
  const model = env.GENERATOR_MODEL;
  if (!model) throw new Error("GENERATOR_MODEL belum diset");
  const ctx = contexts.map((c, i) => `[${i + 1}] ${c}`).join("\n");
  const { text } = await chatWithOpenRouter(
    model,
    [
      { role: "system", content: SYSTEM },
      { role: "user", content: `Konteks:\n${ctx}\n\nPertanyaan: ${query}` },
    ],
    loadAIConfig(env)
  );
  return text;
}
