import { assert, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Stream from "effect/Stream";

import * as AnalyticsService from "./AnalyticsService.ts";

it.effect("AnalyticsService is permanently disabled and performs no outbound calls", () =>
  Effect.gen(function* () {
    const analytics = yield* AnalyticsService.AnalyticsService;
    assert.deepEqual(yield* analytics.status, {
      effectiveTier: "off",
      configuredTier: "off",
    });
    assert.deepEqual(yield* Stream.runCollect(analytics.statusChanges), []);
    assert.isFalse(yield* analytics.record("feature.used", { feature: "terminal.open" }));
    assert.isFalse(
      yield* analytics.recordError({
        runtime: "server",
        source: "defect",
        errorTag: "TypeError",
      }),
    );
    assert.deepEqual(yield* analytics.setTier({ tier: "full", raise: true }), {
      effectiveTier: "off",
      configuredTier: "off",
    });
    yield* analytics.recordOwners([{ source: "device", ownerId: "a".repeat(64) }], "client");
    yield* analytics.watchOwners([{ source: "device", ownerId: "b".repeat(64) }], "client");
    yield* analytics.flush;
  }).pipe(Effect.scoped, Effect.provide(AnalyticsService.layer)),
);
