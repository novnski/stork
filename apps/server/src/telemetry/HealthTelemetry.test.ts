import { assert, describe, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

import * as HealthTelemetry from "./HealthTelemetry.ts";
import { countToolNames, toolNameKey } from "./toolNames.ts";

describe("HealthTelemetry", () => {
  it.effect("is a no-op when health telemetry is disabled", () =>
    Effect.gen(function* () {
      const health = yield* HealthTelemetry.HealthTelemetry;
      yield* health.updateSettled({
        id: "update-1",
        fromVersion: "1.0.0",
        targetVersion: "1.1.0",
        status: "committed",
      });
    }).pipe(Effect.provide(HealthTelemetry.layer)),
  );
});

describe("tool names", () => {
  it("counts a name from the closed list, and any other name as other", () => {
    assert.equal(toolNameKey("Read"), "Read");
    assert.equal(toolNameKey("mcp__acvila__delegate_task"), "acvila.delegate_task");
    assert.equal(toolNameKey("acvila.delegate_task"), "acvila.delegate_task");
    for (const custom of ["mcp__acme-internal__deploy", "acme.deploy", "Run manage_task", null]) {
      assert.equal(toolNameKey(custom), "other");
    }
    const many = Array.from({ length: 40 }, (_, index) => `tool-${index}`);
    const counts = countToolNames(["Read", "Read", ...many]);
    assert.equal(Object.keys(counts).length, 24);
    assert.deepInclude(counts, { Read: 2, other: 18 });
  });
});

describe("summarizeTimer", () => {
  it("summarizes what ran between two readings in bucket bounds", () => {
    const bounds = [1, 10, 100, Infinity];
    const before = { bounds, series: new Map([["server.getConfig", [1, 1, 1, 1]]]) };
    const after = {
      bounds,
      series: new Map([
        ["server.getConfig", [1, 5, 5, 5]],
        ["git.status", [0, 0, 9, 10]],
        ["idle.method", [0, 0, 0, 0]],
      ]),
    };
    assert.deepEqual(HealthTelemetry.summarizeTimer(before, after), {
      count: 14,
      p50Ms: 100,
      p95Ms: 200,
      maxMs: 200,
      slowest: [
        { name: "git.status", count: 10, p50Ms: 100, p95Ms: 200, maxMs: 200 },
        { name: "server.getConfig", count: 4, p50Ms: 10, p95Ms: 10, maxMs: 10 },
      ],
    });
    assert.isUndefined(HealthTelemetry.summarizeTimer(after, after));
  });
});
