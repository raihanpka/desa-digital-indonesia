// ==================================================================
// Keputusan gerbang kualitas. Setiap metrik dibandingkan sendiri dengan
// skor acuan tetap. Satu metrik yang turun melebihi ambang memblokir.
// ==================================================================

export type GateScores = Record<string, number>;
export type GateMetric = {
  name: string;
  baseline: number;
  current: number | null;
  relativeDrop: number | null;
  passed: boolean;
};
export type GateResult = { status: "PASSED" | "BLOCKED"; maxDrop: number; metrics: GateMetric[] };

export const DEFAULT_MAX_DROP = 0.05;

export function evaluateGate(
  baseline: GateScores,
  current: GateScores,
  maxDrop: number = DEFAULT_MAX_DROP
): GateResult {
  const metrics = Object.keys(baseline).map((name): GateMetric => {
    const b = baseline[name];
    const c = current[name];
    if (typeof c !== "number" || !Number.isFinite(c)) {
      return { name, baseline: b, current: null, relativeDrop: null, passed: false };
    }
    // Acuan nol tidak dapat turun lebih jauh.
    const drop = b > 0 ? (b - c) / b : 0;
    return { name, baseline: b, current: c, relativeDrop: drop, passed: drop <= maxDrop };
  });
  const status = metrics.length > 0 && metrics.every((m) => m.passed) ? "PASSED" : "BLOCKED";
  return { status, maxDrop, metrics };
}
