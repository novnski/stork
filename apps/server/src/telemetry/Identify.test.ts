import { assert, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

import * as Identify from "./Identify.ts";

it.effect("telemetry identity is disabled and returns null IDs", () =>
  Effect.gen(function* () {
    assert.deepEqual(yield* Identify.getTelemetryIdentity, {
      distinctId: null,
      installId: null,
    });
    assert.deepEqual(yield* Identify.getServerOwners, []);
  }),
);
