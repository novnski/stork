import { useAtomValue } from "@effect/atom-react";
import {
  configuredProjectIcon,
  type ProjectFaviconTarget,
} from "@novnski/client-runtime/project-favicon-cache";
import type { EnvironmentProject } from "@novnski/client-runtime/state/shell";
import type { ThreadGroup } from "@novnski/contracts/orchestrationV2";
import type { ProjectIconOverride } from "@novnski/contracts/project";
import { FolderCodeIcon, FolderIcon, ListTreeIcon } from "@novnski/icons";
import type { ComponentType, ReactNode } from "react";
import { createElement, lazy, Suspense, useState } from "react";
import { projectFaviconUrlAtom, refreshProjectFaviconUrl } from "../state/assets";
import { projectIconColorClassName } from "../projectIconColors";
import { ProjectMonogram } from "./ProjectMonogram";
import { cn } from "~/lib/utils";

// All lucide icons load as one chunk, only once a project uses a lucide override.
const LucideProjectIcon = lazy(() =>
  import("../lib/lucideIconByName").then(({ lucideIconByName }) => ({
    default: function LucideProjectIcon(props: { name: string; className: string }) {
      return createElement(lucideIconByName(props.name) ?? FolderCodeIcon, {
        className: props.className,
      });
    },
  })),
);

function DynamicProjectIconFallback() {
  return <FolderCodeIcon className="size-full text-inherit" />;
}

export type ProjectFaviconProject = Pick<
  EnvironmentProject,
  "environmentId" | "workspaceRoot" | "title" | "faviconPath" | "projectIcon"
>;

interface ProjectFaviconProps {
  readonly project: ProjectFaviconProject;
  readonly className?: string | undefined;
  readonly fallbackIcon?: ComponentType<{ className?: string }> | undefined;
  /** Projects whose icon to show, in order, when this project has none. */
  readonly fallbackProjects?: ReadonlyArray<ProjectFaviconProject>;
  /** Retained for caller compatibility when an explicit monogram override is not set. */
  readonly monogramTitle?: string;
  /** Retained for caller compatibility. */
  readonly defer?: boolean | undefined;
}

function renderExplicitProjectIcon(
  icon: ProjectIconOverride | null | undefined,
  className?: string,
): ReactNode | null {
  if (icon?.kind === "monogram") {
    return <ProjectMonogram text={icon.text} color={icon.color} className={className} />;
  }
  if (icon?.kind === "emoji") {
    return (
      <span
        aria-hidden="true"
        className={cn(
          "inline-flex size-3.5 shrink-0 items-center justify-center leading-none [container-type:size]",
          className,
        )}
      >
        <span className="text-[length:80cqh] leading-none">{icon.emoji}</span>
      </span>
    );
  }
  if (icon?.kind === "lucide") {
    const colorClassName = projectIconColorClassName(icon.color);
    const iconClassName = cn(
      "inline-flex size-3.5 shrink-0 items-center justify-center",
      colorClassName,
      className,
    );
    return (
      <span aria-hidden="true" className={iconClassName}>
        <Suspense fallback={<DynamicProjectIconFallback />}>
          <LucideProjectIcon name={icon.name} className={cn("size-full", colorClassName)} />
        </Suspense>
      </span>
    );
  }
  return null;
}

export function ProjectFavicon(input: ProjectFaviconProps) {
  const icon = configuredProjectIcon(input.project, input.fallbackProjects);
  const FallbackIcon = input.fallbackIcon ?? FolderIcon;
  const fallback = (
    <FallbackIcon className={cn("size-3.5 shrink-0 text-icon-muted", input.className)} />
  );
  return icon?.kind === "file" ? (
    <ProjectIconFile
      key={icon.key}
      target={icon.target}
      className={input.className}
      fallback={fallback}
    />
  ) : (
    (renderExplicitProjectIcon(icon, input.className) ?? fallback)
  );
}

function ProjectIconFile({
  target,
  className,
  fallback,
}: {
  target: ProjectFaviconTarget;
  className: string | undefined;
  fallback: ReactNode;
}) {
  const src = useAtomValue(projectFaviconUrlAtom(target));
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  if (!src || src === failedUrl) return fallback;
  return (
    <img
      src={src}
      alt=""
      className={cn("size-3.5 shrink-0 rounded-[25%] object-contain", className)}
      onLoad={() => setFailedUrl(null)}
      onError={() => {
        setFailedUrl(src);
        // Refresh an expired signature once. A broken file must not cause a request loop.
        if (failedUrl === null && !src.startsWith("data:")) refreshProjectFaviconUrl(target);
      }}
    />
  );
}

export function ProjectIconGlyph(props: { icon: ProjectIconOverride; className: string }) {
  return renderExplicitProjectIcon(props.icon, props.className);
}

export function ThreadGroupIcon(props: { icon: ThreadGroup["icon"]; className: string }) {
  return props.icon ? (
    <ProjectIconGlyph icon={props.icon} className={props.className} />
  ) : (
    <ListTreeIcon className={props.className} />
  );
}
