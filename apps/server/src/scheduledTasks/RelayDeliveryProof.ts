import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

export type RelayDelivery =
  | { readonly _tag: "Relay"; readonly deliveryId: string; readonly receivedAt: string }
  | { readonly _tag: "Direct" }
  | { readonly _tag: "Unavailable" };

const direct = { _tag: "Direct" } as const;

export class RelayDeliveryProof extends Context.Service<
  RelayDeliveryProof,
  {
    readonly verify: (input: {
      readonly headers: Readonly<Record<string, string>>;
      readonly hookId: string;
    }) => Effect.Effect<RelayDelivery>;
  }
>()("acvila/scheduledTasks/RelayDeliveryProof") {}

export const layer = Layer.succeed(RelayDeliveryProof, {
  verify: Effect.fn("RelayDeliveryProof.verify")(() => Effect.succeed(direct)),
});
