// ==================================================================
// Status dokumen di doc_embeddings.
// Dokumen tanpa field status (data lama) dianggap production,
// sehingga pencarian tidak berubah sebelum ada backfill.
// ==================================================================

export type DocStatus = "staging" | "production" | "rejected";

export const HIDDEN_DOC_STATUSES: string[] = ["staging", "rejected"];


/**
 * Filter status untuk pencarian dokumen. Pengguna hanya melihat dokumen yang tidak
 * tersembunyi. Gerbang menambahkan satu version staging agar dokumen baru ikut diuji.
 */
export function buildStatusMatch(includeVersion?: string): Record<string, unknown> {
  const visible = { status: { $nin: HIDDEN_DOC_STATUSES } };
  return includeVersion ? { $or: [visible, { version: includeVersion }] } : visible;
}
