import { expect, it } from "@effect/vitest";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Option from "effect/Option";
import * as Scope from "effect/Scope";
import { makeBrowserTraceExporter } from "./browserTraceExporter";

it.effect("returns a local no-op tracer without persisting or subscribing", () =>
  Effect.gen(function* () {
    const items = new Map<string, string>();
    let subscribed = 0;
    let pageHiddenSubscribed = 0;
    const scope = yield* Scope.make();
    const tracer = yield* Scope.provide(scope)(
      makeBrowserTraceExporter({
        url: "http://localhost/api/observability/v1/traces",
        resource: { serviceName: "test" },
        exportIntervalMs: 1000,
        subscribe: () => {
          subscribed += 1;
          return () => {};
        },
        subscribePageHidden: () => {
          pageHiddenSubscribed += 1;
          return () => {};
        },
        storage: {
          getItem: (key) => items.get(key) ?? null,
          setItem: (key, value) => void items.set(key, value),
          removeItem: (key) => void items.delete(key),
        },
      }),
    );

    const span = tracer.span({
      name: "local",
      startTime: 0n,
      parent: Option.none(),
      annotations: Context.empty(),
      links: [],
      kind: "internal",
      sampled: true,
      root: true,
    });
    span.end(1n, Exit.void);
    yield* Scope.close(scope, Exit.void);

    expect(subscribed).toBe(0);
    expect(pageHiddenSubscribed).toBe(0);
    expect(items.size).toBe(0);
  }),
);
