// ==================================================================
// Retrieval untuk evaluasi: hasil data KMS lebih dulu, lalu dokumen,
// diubah menjadi kunci sumber agar cocok dengan label relevansi.
// ==================================================================

import { searchAllSources, searchDocEmbeddings } from "@/lib/ai/rag-utils";

export const dbKey = (collection: string, id: string) => `db:${collection}:${id}`;
export const docKey = (source: string) => `doc:${source}`;

/** Kueri dari dokumen baru dinilai pada hasil dokumen saja, agar tidak tertutup hasil data KMS. */
export async function retrieveDocRanked(query: string): Promise<string[]> {
  return (await searchDocEmbeddings(query)).map((d: any) => docKey(String(d.source)));
}

export async function retrieveRanked(query: string, role: string): Promise<string[]> {
  const r = await searchAllSources(query, role);
  return [
    ...r.dbResults.map((d: any) => dbKey(d.source_collection, String(d.source_id))),
    ...r.docResults.map((d: any) => docKey(String(d.source))),
  ];
}

/** Isi konteks yang dikirim ke generator, urutan sama dengan retrieveRanked. */
export async function retrieveContexts(query: string, role: string): Promise<string[]> {
  const r = await searchAllSources(query, role);
  return [...r.dbResults, ...r.docResults]
    .map((d: any) => String(d.content ?? d.text ?? ""))
    .filter(Boolean);
}
