import { T, useGT } from "gt-react";

const BROADCAST_SAMPLE = "alice@example.com · 192.0.2.42 · $48.50";

export function BroadcastModePreview() {
  const gt = useGT();
  return (
    <div
      aria-label={gt`Broadcast mode preview`}
      className="mt-2 mb-2 flex flex-wrap items-center gap-2 rounded-xl border border-border/75 bg-background/70 px-3 py-2 text-xs text-foreground"
    >
      <span className="text-muted-foreground">
        <T>Sample:</T>
      </span>
      <span className="font-mono">{BROADCAST_SAMPLE}</span>
    </div>
  );
}
