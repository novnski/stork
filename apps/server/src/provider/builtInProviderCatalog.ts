import type { ProviderDriverKind, ProviderInstanceId } from "@novnski/contracts/providerInstance";
import type { ServerProvider } from "@novnski/contracts/server";
import type * as Stream from "effect/Stream";
import type { ManagedServerProvider } from "@novnski/provider-core/server/snapshot";

export type ProviderSnapshotSource = {
  readonly instanceId: ProviderInstanceId;
  readonly driverKind: ProviderDriverKind;
  readonly getSnapshot: ManagedServerProvider["getSnapshot"];
  readonly refresh: ManagedServerProvider["refresh"];
  readonly streamChanges: Stream.Stream<ServerProvider>;
};
