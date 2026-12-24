import type { EnvironmentId } from "@novnski/contracts/baseSchemas";
import * as Atom from "effect/reactivity/Atom";
import type * as AtomRegistry from "effect/reactivity/AtomRegistry";

/**
 * Bumped after an environment's MCP gateway sign-in changes, which settings don't record, from
 * Settings or from a thread's Sign in card alike. Queries that show sign-in state or icons read it.
 */
export const mcpGatewayRevision = Atom.family((_environmentId: EnvironmentId) =>
  Atom.make(0).pipe(Atom.keepAlive),
);

export const bumpMcpGatewayRevision = (
  registry: AtomRegistry.AtomRegistry,
  environmentId: EnvironmentId,
) => registry.update(mcpGatewayRevision(environmentId), (count) => count + 1);

export const linkMcpRevision = Atom.family((_environmentId: EnvironmentId) =>
  Atom.make(0).pipe(Atom.keepAlive),
);

export const bumpLinkMcpRevision = (
  registry: AtomRegistry.AtomRegistry,
  environmentId: EnvironmentId,
) => registry.update(linkMcpRevision(environmentId), (count) => count + 1);
