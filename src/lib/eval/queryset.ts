// ==================================================================
// Himpunan kueri uji beku. Isi dikunci dengan sha256 atas JSON kanonik
// (urutan kunci tetap), sehingga hasil gerbang dapat diulang.
// ==================================================================

import { createHash } from "crypto";

export type EvalQuery = {
  id: string;
  role: string;
  type: "grounded" | "unsupported";
  query: string;
  /** Kunci sumber relevan, kosong untuk kueri unsupported. */
  relevantSources: string[];
  sourceDocId?: string;
};

export type FrozenQuerySet = {
  version: number;
  seed: number;
  generator: string;
  sha256: string;
  queries: EvalQuery[];
};

function canonical(queries: EvalQuery[]): string {
  return JSON.stringify(
    queries.map((q) => ({
      id: q.id,
      role: q.role,
      type: q.type,
      query: q.query,
      relevantSources: [...q.relevantSources].sort(),
      sourceDocId: q.sourceDocId ?? null,
    }))
  );
}

export const hashQueries = (queries: EvalQuery[]): string =>
  createHash("sha256").update(canonical(queries)).digest("hex");

export function freeze(
  queries: EvalQuery[],
  meta: { version: number; seed: number; generator: string }
): FrozenQuerySet {
  return { ...meta, sha256: hashQueries(queries), queries };
}

/** Benar bila isi himpunan masih sama dengan hash yang tercatat. */
export const verify = (set: FrozenQuerySet): boolean => hashQueries(set.queries) === set.sha256;
