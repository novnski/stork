import type { ServerSelfUpdateOutcome } from "@novnski/contracts/server";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

const SLOWEST_OPERATIONS = 10;

/** Bucket upper bounds in milliseconds, and each operation's cumulative count per bucket. */
export interface TimerReading {
  readonly bounds: ReadonlyArray<number>;
  readonly series: ReadonlyMap<string, ReadonlyArray<number>>;
}

/**
 * Count, median, 95th percentile and maximum of what ran between two readings, and the slowest
 * operations. Times are bucket upper bounds, so they are coarse. Undefined when nothing ran.
 */
export function summarizeTimer(before: TimerReading | undefined, after: TimerReading) {
  const windows = Array.from(after.series, ([name, counts]) => {
    const earlier = before?.series.get(name);
    return { name, counts: counts.map((count, index) => count - (earlier?.[index] ?? 0)) };
  }).filter(({ counts }) => (counts.at(-1) ?? 0) > 0);
  if (windows.length === 0) return undefined;
  const largestBound = after.bounds.findLast(Number.isFinite) ?? 0;
  const stats = (counts: ReadonlyArray<number>) => {
    const total = counts.at(-1) ?? 0;
    const at = (quantile: number) => {
      const bound = after.bounds[counts.findIndex((count) => count >= total * quantile)];
      return bound !== undefined && Number.isFinite(bound) ? bound : largestBound * 2;
    };
    return { count: total, p50Ms: at(0.5), p95Ms: at(0.95), maxMs: at(1) };
  };
  const all = windows.reduce(
    (sum, { counts }) => sum.map((count, index) => count + (counts[index] ?? 0)),
    after.bounds.map(() => 0),
  );
  return {
    ...stats(all),
    slowest: windows
      .map(({ name, counts }) => ({ name, ...stats(counts) }))
      .toSorted((left, right) => right.p95Ms - left.p95Ms || right.count - left.count)
      .slice(0, SLOWEST_OPERATIONS),
  };
}

export class HealthTelemetry extends Context.Service<
  HealthTelemetry,
  {
    /** No-op: health telemetry is disabled. */
    readonly updateSettled: (outcome: ServerSelfUpdateOutcome) => Effect.Effect<void>;
  }
>()("acvila/telemetry/HealthTelemetry") {}

export const layer = Layer.succeed(
  HealthTelemetry,
  HealthTelemetry.of({
    updateSettled: Effect.fn("HealthTelemetry.updateSettled")(() => Effect.void),
  }),
);
