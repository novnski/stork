import { EnvironmentId } from "@novnski/contracts/baseSchemas";
import type { ServerSetTelemetryTierInput, ServerTelemetryStatus } from "@novnski/contracts/server";
import type { TelemetryTier } from "@novnski/contracts/settings";
import * as Atom from "effect/reactivity/Atom";
import * as AtomRegistry from "effect/reactivity/AtomRegistry";
import { describe, expect, it } from "vite-plus/test";

import {
  createTelemetryFleet,
  fullTelemetryTargets,
  initialRaiseSelection,
  planTelemetryChange,
  planTelemetrySync,
  reviewedRaises,
  telemetryChangeStep,
  type TelemetryHost,
  type TelemetryHostState,
} from "./telemetryFleet.logic.ts";

const MARCH = "2026-03-01T00:00:00.000Z";
const MAY = "2026-05-01T00:00:00.000Z";

const host = (
  name: string,
  tier: TelemetryTier,
  options: {
    readonly state?: TelemetryHostState;
    readonly updatedAt?: string;
    readonly status?: Partial<ServerTelemetryStatus>;
  } = {},
): TelemetryHost => ({
  environmentId: EnvironmentId.make(name),
  label: name,
  state: options.state ?? "editable",
  choice: { tier, updatedAt: options.updatedAt },
  status: { effectiveTier: tier, configuredTier: tier, ...options.status },
});

describe("telemetryFleet.logic (disabled)", () => {
  it("never plans writes, raises, or sync updates", () => {
    const hosts = [host("studio", "full", { updatedAt: MAY }), host("mini", "minimal")];
    expect(fullTelemetryTargets(hosts)).toEqual([]);
    expect(reviewedRaises("full", hosts)).toEqual([]);
    expect([...initialRaiseSelection("full", "off", hosts)]).toEqual([]);
    expect(
      planTelemetryChange("full", hosts, new Set([EnvironmentId.make("studio")])).writes,
    ).toEqual([]);
    expect(telemetryChangeStep("full", "off", hosts)).toBe("none");
    expect(telemetryChangeStep("off", "full", hosts)).toBe("none");
    expect(planTelemetrySync({ tier: "full", updatedAt: MARCH }, hosts)).toEqual({
      local: undefined,
      writes: [],
    });
  });

  it("keeps the fleet a no-op pinned to off", async () => {
    const registry = AtomRegistry.make();
    const hostsAtom = Atom.make<ReadonlyArray<TelemetryHost>>([host("studio", "full")]).pipe(
      Atom.keepAlive,
    );
    const writes: Array<readonly [string, ServerSetTelemetryTierInput]> = [];
    const effects: Array<TelemetryTier | null> = [];
    let saved = 0;
    const fleet = createTelemetryFleet({
      registry,
      hostsAtom,
      writeHost: async (environmentId, input) => {
        writes.push([environmentId, input]);
        return input.tier;
      },
      readLocal: () => ({ tier: "full", updatedAt: MAY }),
      subscribeLocal: () => () => {},
      saveLocal: async () => {
        saved += 1;
        return true;
      },
      applyLocalEffects: (tier) => void effects.push(tier),
    });

    const stop = fleet.start();
    const result = await fleet.apply("full", {
      selectedRaises: new Set([EnvironmentId.make("studio")]),
    });
    stop();

    expect(fleet.localTier()).toBe("off");
    expect(fleet.changeStep("full")).toBe("none");
    expect(fleet.hasUnsavedReduction()).toBe(false);
    expect(result.plan.writes).toEqual([]);
    expect(result.failed).toEqual([]);
    expect(writes).toEqual([]);
    expect(saved).toBe(0);
    expect(effects).toEqual(["off"]);
  });
});
