import { useAtomValue } from "@effect/atom-react";
import {
  configuredProjectIcon,
  type ProjectFaviconTarget,
} from "@novnski/client-runtime/project-favicon-cache";
import { resolveProjectFaviconColorScheme } from "@novnski/shared/projectFaviconColorScheme";
import { Image } from "expo-image";
import { useAppearancePreferences } from "../features/settings/appearance/AppearancePreferencesProvider";
import { projectFaviconUrlAtom } from "../state/assets";
import { useAtomCommand } from "../state/use-atom-command";
import { SymbolView } from "./ui/AppSymbol";
import { AppText } from "./ui/AppText";
import { memo, useState } from "react";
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
  const icon = configuredProjectIcon(props, props.fallbackProjects);
  if (icon?.kind === "file") {
    return <ProjectFileIcon key={icon.key} target={icon.target} size={size} />;
  }
  const symbol = resolveProjectIconSymbol(icon);
  const glyph = resolveProjectIconGlyph(icon, props.projectTitle);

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

  return <Folder size={size} />;
});

function Folder({ size }: { size: number }) {
  return (
    <SymbolView
      name="folder"
      size={size}
      tintColorClassName="accent-foreground-muted"
      type="monochrome"
    />
  );
}

function ProjectFileIcon({ target, size }: { target: ProjectFaviconTarget; size: number }) {
  const src = useAtomValue(projectFaviconUrlAtom(target));
  const refresh = useAtomCommand(projectFaviconUrlAtom.refresh, { reportFailure: false });
  const { themeAppearance } = useAppearancePreferences();
  const [failed, setFailed] = useState<string | null>(null);
  if (!src || src === failed) return <Folder size={size} />;
  return (
    <Image
      source={resolveProjectFaviconColorScheme(src, themeAppearance)}
      style={{ width: size, height: size, borderRadius: size * 0.25 }}
      contentFit="contain"
      onLoad={() => setFailed(null)}
      onError={() => {
        setFailed(src);
        if (failed === null && !src.startsWith("data:")) void refresh(target);
      }}
    />
  );
}

type ProjectFaviconSource = Pick<
  EnvironmentProject,
  "environmentId" | "workspaceRoot" | "faviconPath" | "projectIcon"
>;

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
