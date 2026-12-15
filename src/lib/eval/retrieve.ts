// ==================================================================
// Retrieval untuk evaluasi: hasil data KMS lebih dulu, lalu dokumen,
// diubah menjadi kunci sumber agar cocok dengan label relevansi.
// ==================================================================

import { searchAllSources } from "@/lib/ai/rag-utils";

export const dbKey = (collection: string, id: string) => `db:${collection}:${id}`;
export const docKey = (source: string) => `doc:${source}`;

export async function retrieveRanked(query: string, role: string): Promise<string[]> {
  const r = await searchAllSources(query, role);
  return [
    ...r.dbResults.map((d: any) => dbKey(d.source_collection, String(d.source_id))),
    ...r.docResults.map((d: any) => docKey(String(d.source))),
  ];
}
