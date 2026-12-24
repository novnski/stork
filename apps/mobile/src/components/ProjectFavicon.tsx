import { SymbolView } from "./ui/AppSymbol";
import { AppText } from "./ui/AppText";
import { memo } from "react";
import { View } from "react-native";
import type { EnvironmentProject } from "@novnski/client-runtime/state/models";
import type { EnvironmentId } from "@novnski/contracts/baseSchemas";
import type { ProjectIconOverride } from "@novnski/contracts/project";
import {
  countGlyphs,
  projectIconColorClassNames,
  resolveProjectIconGlyph,
  resolveProjectIconSymbol,
  type ProjectIconGlyph,
} from "../lib/projectIcon";

export const ProjectFavicon = memo(function ProjectFavicon(props: {
  readonly environmentId: EnvironmentId;
  readonly open?: boolean;
  readonly size?: number;
  readonly projectTitle: string;
  readonly workspaceRoot?: string | null;
  readonly faviconPath?: string | null;
  readonly projectIcon?: ProjectIconOverride | null;
  /** Projects whose icon to show, in order, when this project has none. */
  readonly fallbackProjects?: ReadonlyArray<ProjectFaviconSource>;
}) {
  const size = props.size ?? 42;
  const symbol = resolveProjectIconSymbol(props.projectIcon);
  const glyph = resolveProjectIconGlyph(props.projectIcon, props.projectTitle);

  if (symbol !== null) {
    return (
      <SymbolView
        name={symbol.name}
        size={size}
        tintColorClassName={projectIconColorClassNames(symbol.color).tint}
        type="monochrome"
      />
    );
  }

  if (glyph !== null) {
    return <ProjectIconGlyphView glyph={glyph} size={size} />;
  }

  if (props.fallbackProjects?.length) {
    const explicitFallback = props.fallbackProjects.find(
      (candidate) => candidate.projectIcon != null,
    );
    if (explicitFallback !== undefined) {
      return (
        <FallbackProjectFavicon
          projects={[explicitFallback]}
          projectTitle={props.projectTitle}
          size={size}
          open={props.open}
        />
      );
    }
  }

  return (
    <SymbolView
      name="folder"
      size={size}
      tintColorClassName="accent-foreground-muted"
      type="monochrome"
    />
  );
});

type ProjectFaviconSource = Pick<
  EnvironmentProject,
  "environmentId" | "workspaceRoot" | "faviconPath" | "projectIcon"
>;

function FallbackProjectFavicon(props: {
  readonly projects: ReadonlyArray<ProjectFaviconSource>;
  readonly projectTitle: string;
  readonly size: number;
  readonly open: boolean | undefined;
}) {
  const [project, ...laterProjects] = props.projects;
  if (!project) return null;
  return (
    <ProjectFavicon
      environmentId={project.environmentId}
      workspaceRoot={project.workspaceRoot}
      faviconPath={project.faviconPath}
      projectIcon={project.projectIcon}
      projectTitle={props.projectTitle}
      size={props.size}
      fallbackProjects={laterProjects}
      {...(props.open === undefined ? {} : { open: props.open })}
    />
  );
}

export function ProjectIconGlyphView(props: {
  readonly glyph: ProjectIconGlyph;
  readonly size: number;
}) {
  const { glyph, size } = props;
  if (glyph.kind === "emoji") {
    return (
      <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
        <AppText
          allowFontScaling={false}
          style={{
            fontSize: size * 0.8,
            lineHeight: size,
            textAlign: "center",
            includeFontPadding: false,
          }}
        >
          {glyph.emoji}
        </AppText>
      </View>
    );
  }

  const colors = projectIconColorClassNames(glyph.color);
  return (
    <View
      className={colors.background}
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.25,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <AppText
        allowFontScaling={false}
        numberOfLines={1}
        className={`font-mono ${colors.text}`}
        style={{
          fontSize: size * (countGlyphs(glyph.text) === 1 ? 0.6 : 0.515625),
          lineHeight: size,
          fontWeight: "700",
          letterSpacing: -0.2,
          includeFontPadding: false,
        }}
      >
        {glyph.text}
      </AppText>
    </View>
  );
}
