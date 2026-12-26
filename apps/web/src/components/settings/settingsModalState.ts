import type { EnvironmentId } from "@novnski/contracts/baseSchemas";
import type { ProviderInstanceId } from "@novnski/contracts/providerInstance";
import { observeResize } from "~/lib/observeResize";

interface SavedSettingsLocation {
  readonly pathname: string;
  readonly search: Record<string, unknown>;
}

let activeSettingsModalCloser: (() => void) | null = null;
let lastSettingsLocation: SavedSettingsLocation | null = null;
const scrollPositions = new Map<string, number>();
const selectedProviderByEnvironment = new Map<EnvironmentId, ProviderInstanceId>();

function normalizeSettingsPathname(pathname: string): string {
  return pathname.replace(/\/+$/, "");
}

export function registerActiveSettingsModalCloser(close: () => void): () => void {
  activeSettingsModalCloser = close;
  return () => {
    if (activeSettingsModalCloser === close) {
      activeSettingsModalCloser = null;
    }
  };
}

export function closeActiveSettingsModal(): boolean {
  if (!activeSettingsModalCloser) return false;
  activeSettingsModalCloser();
  return true;
}

export function recordSettingsLocation(pathname: string, search: Record<string, unknown>): void {
  const normalized = normalizeSettingsPathname(pathname);
  if (!normalized.startsWith("/settings/")) return;
  const cleanedSearch: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(search)) {
    if (value !== undefined) cleanedSearch[key] = value;
  }
  lastSettingsLocation = { pathname: normalized, search: cleanedSearch };
}

export function readLastSettingsLocation(): SavedSettingsLocation | null {
  return lastSettingsLocation;
}

function saveSettingsScrollPosition(key: string, scrollTop: number): void {
  if (!Number.isFinite(scrollTop)) return;
  scrollPositions.set(key, Math.max(0, scrollTop));
}

function readSettingsScrollPosition(key: string): number {
  return scrollPositions.get(key) ?? 0;
}

export function saveSettingsProviderInstance(
  environmentId: EnvironmentId,
  instanceId: ProviderInstanceId,
): void {
  selectedProviderByEnvironment.set(environmentId, instanceId);
}

export function readSettingsProviderInstance(
  environmentId: EnvironmentId,
): ProviderInstanceId | null {
  return selectedProviderByEnvironment.get(environmentId) ?? null;
}

/**
 * Tracks a scroll container's offset in memory and restores it on remount, waiting for async
 * content to reach the saved height without clobbering it during initial layout.
 */
export function attachSettingsScrollMemory(
  node: HTMLElement,
  key: string,
  options?: { readonly restore?: boolean },
): () => void {
  const savedTarget = options?.restore === false ? 0 : readSettingsScrollPosition(key);
  let pendingTarget: number | null = savedTarget > 0 ? savedTarget : null;
  let stopObservingResize: (() => void) | null = null;

  const stopPendingRestore = () => {
    pendingTarget = null;
    stopObservingResize?.();
    stopObservingResize = null;
  };

  const applyPendingRestore = () => {
    if (pendingTarget === null) return;
    node.scrollTop = pendingTarget;
    if (Math.abs(node.scrollTop - pendingTarget) <= 1) {
      stopPendingRestore();
    }
  };

  const onScroll = () => {
    if (pendingTarget !== null) return;
    saveSettingsScrollPosition(key, node.scrollTop);
  };

  const onUserScrollIntent = () => {
    if (pendingTarget === null) return;
    stopPendingRestore();
    saveSettingsScrollPosition(key, node.scrollTop);
  };

  if (pendingTarget !== null) {
    applyPendingRestore();
    if (pendingTarget !== null) {
      const observed: Element[] = node.firstElementChild ? [node, node.firstElementChild] : [node];
      stopObservingResize = observeResize(observed, () => applyPendingRestore());
    }
  }

  node.addEventListener("scroll", onScroll, { passive: true });
  node.addEventListener("wheel", onUserScrollIntent, { passive: true });
  node.addEventListener("touchstart", onUserScrollIntent, { passive: true });
  node.addEventListener("pointerdown", onUserScrollIntent, { passive: true });

  return () => {
    if (pendingTarget === null) {
      saveSettingsScrollPosition(key, node.scrollTop);
    }
    stopPendingRestore();
    node.removeEventListener("scroll", onScroll);
    node.removeEventListener("wheel", onUserScrollIntent);
    node.removeEventListener("touchstart", onUserScrollIntent);
    node.removeEventListener("pointerdown", onUserScrollIntent);
  };
}
