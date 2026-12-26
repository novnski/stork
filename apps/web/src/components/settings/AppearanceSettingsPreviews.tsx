import type { ChromeTypography, EffortDisplay } from "@novnski/contracts/settings";
import { T, useGT } from "gt-react";
import { ArrowUpIcon, FolderIcon, LockIcon } from "@novnski/icons";
import type { CSSProperties } from "react";

import { cn } from "~/lib/utils";
import { EffortGlyph } from "../chat/EffortGlyph";

export function GlassOpacityPreview(props: { readonly opacity: number }) {
  const gt = useGT();
  return (
    <div
      aria-label={gt`Glass opacity preview`}
      style={{ "--glass-opacity": `${props.opacity}%` } as CSSProperties}
      className="relative mt-2 mb-2 flex h-20 items-center justify-center overflow-hidden rounded-xl border border-border/75 bg-background px-4"
    >
      <div aria-hidden className="flex w-full items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <span className="truncate font-mono text-xs font-semibold text-primary/80">
            <T>export function renderHeader()</T>
          </span>
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-16 rounded-full bg-primary/45" />
            <span className="h-2.5 w-24 rounded-full bg-foreground/20" />
            <span className="h-2.5 w-12 rounded-full bg-success/45" />
          </div>
          <span className="truncate font-mono text-xs text-muted-foreground">
            <T>return borderlessFade(props)</T>
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <span className="size-6 rounded-full bg-primary/50" />
          <span className="size-6 rounded-full bg-warning/50" />
        </div>
      </div>

      <div className="dropdown-glass absolute inset-x-6 flex items-center justify-between rounded-lg border border-border px-3 py-2 shadow-sm sm:inset-x-auto sm:w-64">
        <span className="text-xs font-medium text-foreground">
          <T>Floating menu surface</T>
        </span>
        <span className="font-mono text-2xs text-muted-foreground tabular-nums">
          {props.opacity}%
        </span>
      </div>
    </div>
  );
}

export function EffortDisplayPreview(props: { readonly effortDisplay: EffortDisplay }) {
  const gt = useGT();
  return (
    <div
      aria-label={gt`Reasoning effort style preview`}
      className="mt-2 mb-2 flex items-center justify-between gap-2 rounded-xl border border-border/75 bg-background/70 px-3 py-2"
    >
      <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5 rounded-md border border-border/70 bg-card px-2 py-1 text-foreground">
          <span>
            <T>Claude Opus 4.6</T>
          </span>
          <span className="flex items-center gap-1 text-muted-foreground">
            {props.effortDisplay === "label" ? (
              <T>High</T>
            ) : (
              <EffortGlyph count={4} filled={3} size="sm" />
            )}
          </span>
        </span>
        <span className="inline-flex items-center gap-1 px-1.5 py-1 text-xs text-muted-foreground">
          <LockIcon className="size-3" aria-hidden />
          <T>Supervised</T>
        </span>
      </div>
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
        <ArrowUpIcon className="size-3.5" aria-hidden />
      </span>
    </div>
  );
}

export function UsageBarDirectionPreview(props: { readonly showUsed: boolean }) {
  const gt = useGT();
  const fillPercent = props.showUsed ? 72 : 28;
  return (
    <div
      aria-label={gt`Usage bar direction preview`}
      className="mt-2 mb-2 space-y-1.5 rounded-xl border border-border/75 bg-background/70 px-3 py-2.5"
    >
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-medium text-foreground">
          <T>5-hour limit</T>
        </span>
        <span className="font-mono text-xs text-muted-foreground tabular-nums">
          {props.showUsed ? <T>72% used</T> : <T>28% remaining</T>}
        </span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-200 motion-reduce:transition-none"
          style={{ width: `${fillPercent}%` }}
        />
      </div>
    </div>
  );
}

export function MathRenderingPreview(props: { readonly enabled: boolean }) {
  const gt = useGT();
  return (
    <div
      aria-label={gt`Math rendering preview`}
      className="mt-2 mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/75 bg-background/70 px-3 py-2 text-sm text-foreground"
    >
      {props.enabled ? (
        <span className="flex flex-wrap items-center gap-3 font-serif italic">
          <span>
            <T>E = mc²</T>
          </span>
          <span className="text-muted-foreground not-italic font-sans text-xs">
            <T>and</T>
          </span>
          <span>
            <T>∑ᵢ₌₁ⁿ xᵢ</T>
          </span>
        </span>
      ) : (
        <code className="font-mono text-xs text-muted-foreground">
          {"$E = mc^2$  ·  $\\sum_{i=1}^{n} x_i$"}
        </code>
      )}
    </div>
  );
}

export function ChromeTypographyPreview(props: { readonly chromeTypography: ChromeTypography }) {
  const gt = useGT();
  const isRefined = props.chromeTypography === "refined";
  return (
    <div
      aria-label={gt`Chrome typography preview`}
      className="mt-2 mb-2 grid grid-cols-1 gap-2.5 rounded-xl border border-border/75 bg-background/70 p-3 sm:grid-cols-2"
    >
      <div className="flex flex-col justify-center gap-1 rounded-lg border border-border/60 bg-sidebar px-2.5 py-2">
        <span
          className="flex items-center gap-1.5 text-muted-foreground"
          style={{ fontSize: isRefined ? 13 : 14 }}
        >
          <FolderIcon className="size-3.5 shrink-0" aria-hidden />
          <span className="truncate">
            <T>workspace</T>
          </span>
        </span>
        <span className="truncate ps-5 text-foreground" style={{ fontSize: isRefined ? 13 : 14 }}>
          <T>Refine sidebar density</T>
        </span>
      </div>
      <div className="flex flex-col justify-center rounded-lg border border-border/60 bg-background px-3 py-2">
        <p
          className={cn("text-foreground", isRefined ? "leading-relaxed" : "leading-normal")}
          style={{ fontSize: isRefined ? 15 : 14 }}
        >
          <T>Quiet navigation keeps long coding threads easy to scan.</T>
        </p>
      </div>
    </div>
  );
}

const WORD_WRAP_SAMPLE =
  'const summary = formatDeploymentStatus({ service: "api-gateway", region: "us-east-1", healthyInstances: 12, latencyMs: 42 });';

export function WordWrapPreview(props: { readonly wordWrap: boolean }) {
  const gt = useGT();
  return (
    <div
      aria-label={gt`Word wrap preview`}
      className="mt-2 mb-2 rounded-xl border border-border/75 bg-background p-2.5 font-mono text-xs text-foreground"
    >
      <div
        className={cn(
          props.wordWrap ? "whitespace-pre-wrap break-words" : "overflow-x-auto whitespace-pre",
        )}
      >
        {WORD_WRAP_SAMPLE}
      </div>
    </div>
  );
}
