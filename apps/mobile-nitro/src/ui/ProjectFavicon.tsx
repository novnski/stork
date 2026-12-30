import { useAtomValue } from "@effect/atom-react";
import {
  configuredProjectIcon,
  type ProjectFaviconTarget,
  PROJECT_FAVICON_THUMBNAIL_SIZE,
} from "@novnski/client-runtime/project-favicon-cache";
import { isProjectFaviconFallbackUrl } from "@novnski/shared/projectFavicon";
import { projectFaviconUrlAtom } from "../state/assets.ts";
import { imageLoaderFor, svgImageLoaderFor } from "./RemoteImage.tsx";
import type { EnvironmentProject } from "@novnski/client-runtime/state/shell";
import type { EnvironmentId } from "@novnski/contracts/baseSchemas";
import { projectMonogram } from "@novnski/shared/projectMonogram";
import { memo } from "react";
import { Image, Text, View } from "nitro-ui-renderer";

import { Icon } from "./Icon.tsx";
import { projectChipColors, useTheme } from "./theme.ts";

type ProjectIcon = NonNullable<EnvironmentProject["projectIcon"]>;

// apps/mobile's resolveProjectIconSymbol: the lucide icons it draws as a symbol, not a monogram.
const SYMBOL_BY_LUCIDE_NAME = new Map([["message-square-dashed", "text.bubble"]]);

type GlyphLayout = {
  readonly width: number;
  readonly height: number;
  readonly justifyContent: "center";
  readonly alignItems: "center";
};

const glyphLayoutCache = new Map<number, GlyphLayout>();

function glyphLayoutFor(size: number): GlyphLayout {
  let layout = glyphLayoutCache.get(size);
  if (layout === undefined) {
    layout = { width: size, height: size, justifyContent: "center", alignItems: "center" };
    glyphLayoutCache.set(size, layout);
  }
  return layout;
}

const leafOpacityCache = new Map<number, { readonly opacity: number }>();

function leafOpacityStyle(opacity: number | undefined) {
  if (opacity === undefined) return undefined;
  let style = leafOpacityCache.get(opacity);
  if (style === undefined) {
    style = { opacity };
    leafOpacityCache.set(opacity, style);
  }
  return style;
}

export type ProjectFaviconSource = Pick<
  EnvironmentProject,
  "environmentId" | "workspaceRoot" | "faviconPath" | "projectIcon"
>;

function ProjectFaviconView(props: {
  readonly environmentId: EnvironmentId;
  readonly projectTitle: string;
  readonly workspaceRoot?: string | null;
  readonly faviconPath?: string | null;
  readonly projectIcon?: ProjectIcon | null;
  readonly size: number;
  readonly opacity?: number;
  /** Projects whose icon to show, in order, when this project has none. */
  readonly fallbackProjects?: ReadonlyArray<ProjectFaviconSource>;
}) {
  const theme = useTheme();
  const icon = configuredProjectIcon(props, props.fallbackProjects);
  if (icon?.kind === "file") {
    return <ProjectFileIcon target={icon.target} size={props.size} opacity={props.opacity} />;
  }
  if (icon === null) {
    return (
      <Icon
        name="folder"
        size={props.size}
        color={theme.muted}
        {...(props.opacity === undefined ? {} : { opacity: props.opacity })}
      />
    );
  }
  return (
    <ProjectGlyph
      title={props.projectTitle}
      icon={icon}
      size={props.size}
      layout={glyphLayoutFor(props.size)}
      opacity={props.opacity}
    />
  );
}

function ProjectFileIcon({
  target,
  size,
  opacity,
}: {
  target: ProjectFaviconTarget;
  size: number;
  opacity: number | undefined;
}) {
  const theme = useTheme();
  const src = useAtomValue(projectFaviconUrlAtom(target));
  if (!src || isProjectFaviconFallbackUrl(src))
    return <Icon name="folder" size={size} color={theme.muted} opacity={opacity} />;
  const image = target.faviconPath?.toLowerCase().endsWith(".svg")
    ? svgImageLoaderFor(src, PROJECT_FAVICON_THUMBNAIL_SIZE)
    : imageLoaderFor(src);
  return (
    <Image
      image={image}
      layout={glyphLayoutFor(size)}
      resizeMode="contain"
      style={{ cornerRadius: size * 0.25, ...leafOpacityStyle(opacity) }}
    />
  );
}

export const ProjectFavicon = memo(ProjectFaviconView);

const monogramStyleCache = new Map<
  string,
  { readonly background: string; readonly cornerRadius: number }
>();

function monogramStyle(background: string, size: number) {
  const key = `${background}:${size}`;
  let style = monogramStyleCache.get(key);
  if (style === undefined) {
    style = { background, cornerRadius: size * 0.25 };
    monogramStyleCache.set(key, style);
  }
  return style;
}

export function ThreadGroupGlyph({
  icon,
  size,
}: {
  icon: Exclude<ProjectIcon, { kind: "lucide" }>;
  size: number;
}) {
  return <ProjectGlyph title="" icon={icon} size={size} layout={glyphLayoutFor(size)} />;
}

function ProjectGlyph(props: {
  readonly title: string;
  readonly icon: ProjectIcon | null;
  readonly size: number;
  readonly opacity?: number;
  readonly layout: GlyphLayout;
}) {
  const { icon, size, layout, opacity } = props;
  const textOpacityStyle = leafOpacityStyle(opacity);
  const colors = projectChipColors(
    props.title,
    icon !== null && "color" in icon ? icon.color : undefined,
    opacity,
  );
  const symbol = icon?.kind === "lucide" ? SYMBOL_BY_LUCIDE_NAME.get(icon.name) : undefined;
  if (symbol !== undefined) {
    return (
      <Icon
        name={symbol}
        size={size}
        color={colors.foreground}
        {...(opacity === undefined ? {} : { opacity })}
      />
    );
  }
  if (icon?.kind === "emoji") {
    return (
      <View layout={layout}>
        <Text
          fontSize={size * 0.8}
          {...(textOpacityStyle === undefined ? {} : { style: textOpacityStyle })}
        >
          {icon.emoji}
        </Text>
      </View>
    );
  }
  const text = icon?.kind === "monogram" ? icon.text : projectMonogram(props.title);
  return (
    <View layout={layout} style={monogramStyle(colors.background, size)}>
      <Text
        fontSize={size * ([...text].length === 1 ? 0.6 : 0.515625)}
        fontWeight="bold"
        color={colors.foreground}
        numberOfLines={1}
        iosRenderer="label"
        {...(textOpacityStyle === undefined ? {} : { style: textOpacityStyle })}
      >
        {text}
      </Text>
    </View>
  );
}
