// ==================================================================
// Pembangkit jawaban untuk evaluasi Gate 2. Penyedia dipilih lewat
// GENERATOR_PROVIDER (openrouter | mock). Model lewat GENERATOR_MODEL.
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

export async function generateAnswer(query: string, contexts: string[], env = process.env): Promise<string> {
  const provider = (env.GENERATOR_PROVIDER || "openrouter").toLowerCase();
  if (provider === "mock") return generateMock(contexts);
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
