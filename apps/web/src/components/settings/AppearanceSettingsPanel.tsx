import type { CSSProperties } from "react";
import { useRef, useState } from "react";
import { msg, T, useGT, useMessages, type Msg } from "gt-react";
import * as Schema from "effect/Schema";
import {
  AppearanceAccentColorPicker,
  AppearanceAccentPreview,
} from "./AppearanceAccentColorPicker";
import {
  EffortDisplayPreview,
  GlassOpacityPreview,
  MathRenderingPreview,
  UsageBarDirectionPreview,
} from "./AppearanceSettingsPreviews";
import { WorkspaceLayoutPreview } from "./WorkspaceLayoutPreview";
import {
  DEFAULT_ENVIRONMENT_IDENTIFICATION_MODE,
  DEFAULT_UNIFIED_SETTINGS,
  INTERFACE_STYLE_PRESETS,
  resolveInterfaceStylePreset,
  SidebarProjectSortOrder,
  type ChatWidth,
  type ComposerStyle,
  type DarkSurfaceStyle,
  type HtmlPreviewWidth,
  type EffortDisplay,
  type EnvironmentIdentificationMode,
  type InterfaceStylePreset,
  type RightPanelStyle,
  type SidebarProjectGroupingMode,
  type SidebarSeamStyle,
  type TitlebarStyle,
  MAX_APPEARANCE_CONTRAST,
  MAX_GLASS_OPACITY,
  MAX_PANEL_ANIMATION_DURATION_MS,
  MIN_APPEARANCE_CONTRAST,
  MIN_GLASS_OPACITY,
  MIN_PANEL_ANIMATION_DURATION_MS,
} from "@novnski/contracts/settings";
import {
  resolveSidebarStageBackdropVariant,
  type SidebarStageBackdropVariant,
  useEnvironmentStageLabel,
} from "../SidebarStageBackdrop";
import { useCustomThemes } from "../../hooks/useCustomThemes";
import { useEnvironmentIdentificationMode } from "../../hooks/useSettings";
import { useTheme } from "../../hooks/useTheme";
import { isElectron } from "../../env";
import { isMacPlatform } from "../../lib/utils";
import { DockIconSettings } from "./DockIconSettings";
import { useScopedSettings, useUpdateScopedSettings } from "./useScopedSettings";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { Switch } from "../ui/switch";
import { ThemeLibrary } from "./ThemeSettings";
import {
  SettingResetButton,
  SettingsPageContainer,
  SettingsRow,
  SettingsSection,
} from "./settingsLayout";
import { useSearchableSetting } from "./settingsSearch";
import { AdvancedSettings } from "./AdvancedSettings";
import { PanelAnimationsPreview } from "./PanelAnimationsPreview";
import { TypographySection } from "./TypographySettings";
import { ThreadDetailsItemsRow } from "./ThreadDetailsItemsRow";
import { SidebarNavigationSettings } from "./SidebarNavigationSettings";
import { SidebarRowLayoutRow } from "./SidebarRowLayoutRow";
import {
  isProjectGroupingEnabled,
  projectGroupingModeFromToggle,
  readLastEnabledProjectGroupingMode,
  rememberEnabledProjectGroupingMode,
} from "./SettingsPanels.logic";

const SIDEBAR_PROJECT_SORT_ORDER_LABELS: Record<SidebarProjectSortOrder, string> = {
  updated_at: msg("Last user message"),
  created_at: msg("Created at"),
  manual: msg("Manual"),
};
const isSidebarProjectSortOrder = Schema.is(SidebarProjectSortOrder);

const ENVIRONMENT_IDENTIFICATION_LABELS: Record<EnvironmentIdentificationMode, string> = {
  artwork: msg("Artwork"),
  "nightly-artwork": msg("Nightly artwork"),
  "dev-artwork": msg("Dev artwork"),
  pill: msg("Version pill"),
  none: msg("None"),
};

// The default "artwork" follows the running channel, so it is labeled as that channel's art,
// or as "None" on Latest. The other channel's art is offered as a fixed choice.
function environmentIdentificationOptions(
  stageVariant: SidebarStageBackdropVariant | null,
): ReadonlyArray<readonly [EnvironmentIdentificationMode, string]> {
  if (stageVariant === "dev") {
    return [
      ["artwork", msg("Dev artwork")],
      ["nightly-artwork", msg("Nightly artwork")],
      ["pill", msg("Version pill")],
      ["none", msg("None")],
    ];
  }
  if (stageVariant === "nightly") {
    return [
      ["artwork", msg("Nightly artwork")],
      ["dev-artwork", msg("Dev artwork")],
      ["pill", msg("Version pill")],
      ["none", msg("None")],
    ];
  }
  return [
    ["artwork", msg("None")],
    ["nightly-artwork", msg("Nightly artwork")],
    ["dev-artwork", msg("Dev artwork")],
  ];
}

const CHAT_WIDTH_LABELS: Record<ChatWidth, string | Msg> = {
  comfortable: msg("Comfortable"),
  wide: msg("Wide"),
  full: msg({ context: "chat width" })`Full`,
};

const HTML_PREVIEW_WIDTH_LABELS: Record<HtmlPreviewWidth, string | Msg> = {
  chat: msg({ context: "HTML preview width" })`Match chat`,
  wide: CHAT_WIDTH_LABELS.wide,
  full: CHAT_WIDTH_LABELS.full,
};

const EFFORT_DISPLAY_LABELS: Record<EffortDisplay, string | Msg> = {
  label: msg({ context: "show effort as a word" })`Word`,
  bars: msg({ context: "show effort as bars" })`Bars`,
};

const INTERFACE_STYLE_LABELS: Record<InterfaceStylePreset, string | Msg> = {
  modern: msg({ context: "interface style preset" })`Modern`,
  classic: msg({ context: "interface style preset" })`Classic`,
  custom: msg({ context: "interface style preset" })`Custom`,
};

const DARK_SURFACE_LABELS: Record<DarkSurfaceStyle, string | Msg> = {
  charcoal: msg({ context: "dark surface style" })`Charcoal`,
  black: msg({ context: "dark surface style" })`True black`,
};

const SIDEBAR_SEAM_STYLE_LABELS: Record<SidebarSeamStyle, string | Msg> = {
  curved: msg({ context: "sidebar seam style" })`Curved`,
  straight: msg({ context: "sidebar seam style" })`Straight`,
};

const TITLEBAR_STYLE_LABELS: Record<TitlebarStyle, string | Msg> = {
  compact: msg({ context: "titlebar height style" })`Compact`,
  classic: msg({ context: "titlebar height style" })`Classic`,
};

const RIGHT_PANEL_STYLE_LABELS: Record<RightPanelStyle, string | Msg> = {
  card: msg({ context: "right panel style" })`Floating card`,
  docked: msg({ context: "right panel style" })`Docked`,
};

const COMPOSER_STYLE_LABELS: Record<ComposerStyle, string | Msg> = {
  balanced: msg({ context: "composer layout style" })`Balanced`,
  classic: msg({ context: "composer layout style" })`Classic`,
};

export function AppearanceSettingsPanel() {
  const searchableSetting = useSearchableSetting();
  const {
    appearanceMode,
    refreshTheme,
    resolvedTheme,
    setAppearanceMode,
    setTheme,
    setThemeHalf,
    theme,
    themeHalves,
  } = useTheme();
  const gt = useGT();
  const m = useMessages();
  const customThemes = useCustomThemes();
  const [isImportThemeOpen, setIsImportThemeOpen] = useState(false);
  const settings = useScopedSettings();
  const updateSettings = useUpdateScopedSettings();
  const [accentPreview, setAccentPreview] = useState<{
    readonly base: string | null;
    readonly color: string | null;
  } | null>(null);
  const previewAccentColor =
    accentPreview !== null && accentPreview.base === settings.accentColor
      ? accentPreview.color
      : settings.accentColor;
  const lastEnabledProjectGroupingMode = useRef<SidebarProjectGroupingMode>(
    readLastEnabledProjectGroupingMode(),
  );
  const environmentStageLabel = useEnvironmentStageLabel();
  const environmentStageVariant = resolveSidebarStageBackdropVariant(environmentStageLabel);
  const environmentIdentificationOptionList =
    environmentIdentificationOptions(environmentStageVariant);
  const environmentIdentificationLabel = m(
    environmentIdentificationOptionList.find(
      ([value]) => value === settings.environmentIdentificationMode,
    )?.[1] ?? ENVIRONMENT_IDENTIFICATION_LABELS[settings.environmentIdentificationMode],
  );
  const effectiveEnvironmentIdentificationMode = useEnvironmentIdentificationMode();
  const themeHidesEnvironmentArtwork =
    effectiveEnvironmentIdentificationMode === "pill" &&
    resolveSidebarStageBackdropVariant(
      environmentStageLabel,
      settings.environmentIdentificationMode,
    ) !== null;
  const environmentIdentificationDescription = themeHidesEnvironmentArtwork
    ? environmentStageVariant
      ? gt`Only built-in themes show artwork, so this theme shows the version pill.`
      : gt`Only built-in themes show artwork.`
    : environmentStageVariant
      ? gt`Choose how Dev and Nightly environments are identified.`
      : gt`Show Dev or Nightly artwork in the sidebar header.`;
  const glassOpacityRatio =
    (settings.glassOpacity - MIN_GLASS_OPACITY) / (MAX_GLASS_OPACITY - MIN_GLASS_OPACITY);
  const glassOpacitySliderStyle = {
    "--settings-slider-progress": `${glassOpacityRatio * 100}%`,
    "--settings-slider-fill-offset": `${0.5 - glassOpacityRatio}rem`,
  } as CSSProperties;
  const appearanceContrastRatio =
    (settings.appearanceContrast - MIN_APPEARANCE_CONTRAST) /
    (MAX_APPEARANCE_CONTRAST - MIN_APPEARANCE_CONTRAST);
  const appearanceContrastSliderStyle = {
    "--settings-slider-progress": `${appearanceContrastRatio * 100}%`,
    "--settings-slider-fill-offset": `${0.5 - appearanceContrastRatio}rem`,
  } as CSSProperties;
  const panelAnimationDurationRatio =
    (settings.panelAnimationDurationMs - MIN_PANEL_ANIMATION_DURATION_MS) /
    (MAX_PANEL_ANIMATION_DURATION_MS - MIN_PANEL_ANIMATION_DURATION_MS);
  const panelAnimationDurationSliderStyle = {
    "--settings-slider-progress": `${panelAnimationDurationRatio * 100}%`,
    "--settings-slider-fill-offset": `${0.5 - panelAnimationDurationRatio}rem`,
  } as CSSProperties;

  const interfaceStylePreset = resolveInterfaceStylePreset(settings);

  return (
    <SettingsPageContainer>
      <SettingsSection id="appearance" title={gt`Colors & themes`} variant="plain" hideTitle>
        <div id={searchableSetting("theme").id}>
          <ThemeLibrary
            appearanceMode={appearanceMode}
            customThemes={customThemes}
            initialAppearance={resolvedTheme}
            refreshTheme={refreshTheme}
            isImportOpen={isImportThemeOpen}
            setAppearanceMode={setAppearanceMode}
            setTheme={setTheme}
            setThemeHalf={setThemeHalf}
            theme={theme}
            themeHalves={themeHalves}
            onImportOpenChange={setIsImportThemeOpen}
          />
        </div>
      </SettingsSection>

      {isElectron && isMacPlatform(navigator.platform) ? (
        <DockIconSettings appearance={resolvedTheme} />
      ) : null}

      <SettingsSection id="appearance-interface" title={gt`Surface & contrast`}>
        <SettingsRow
          {...searchableSetting("interface-style")}
          description={gt`Switch between the refined hybrid workspace and the classic layout in one click.`}
          resetAction={
            interfaceStylePreset !== "modern" ? (
              <SettingResetButton
                ariaLabel={gt`Reset interface style to default`}
                onClick={() => updateSettings(INTERFACE_STYLE_PRESETS.modern)}
              />
            ) : null
          }
          control={
            <div className="w-full sm:w-44">
              <Select
                value={interfaceStylePreset}
                onValueChange={(value) => {
                  if (value === "modern" || value === "classic") {
                    updateSettings(INTERFACE_STYLE_PRESETS[value]);
                  }
                }}
              >
                <SelectTrigger
                  size="sm"
                  className="w-full min-w-0"
                  aria-label={gt`Interface style`}
                >
                  <SelectValue>{m(INTERFACE_STYLE_LABELS[interfaceStylePreset])}</SelectValue>
                </SelectTrigger>
                <SelectPopup align="end" alignItemWithTrigger={false}>
                  <SelectItem value="modern">{gt`Modern (default)`}</SelectItem>
                  <SelectItem value="classic">{m(INTERFACE_STYLE_LABELS.classic)}</SelectItem>
                  {interfaceStylePreset === "custom" ? (
                    <SelectItem value="custom" disabled>
                      {m(INTERFACE_STYLE_LABELS.custom)}
                    </SelectItem>
                  ) : null}
                </SelectPopup>
              </Select>
            </div>
          }
        />

        <SettingsRow
          {...searchableSetting("dark-surface-style")}
          description={gt`Choose layered charcoal surfaces or the classic pure black dark mode.`}
          resetAction={
            settings.darkSurfaceStyle !== DEFAULT_UNIFIED_SETTINGS.darkSurfaceStyle ? (
              <SettingResetButton
                ariaLabel={gt`Reset dark surface style to default`}
                onClick={() =>
                  updateSettings({ darkSurfaceStyle: DEFAULT_UNIFIED_SETTINGS.darkSurfaceStyle })
                }
              />
            ) : null
          }
          control={
            <div className="w-full sm:w-44">
              <Select
                value={settings.darkSurfaceStyle}
                onValueChange={(value) => {
                  if (value === "charcoal" || value === "black") {
                    updateSettings({ darkSurfaceStyle: value });
                  }
                }}
              >
                <SelectTrigger size="sm" className="w-full min-w-0" aria-label={gt`Dark surface`}>
                  <SelectValue>{m(DARK_SURFACE_LABELS[settings.darkSurfaceStyle])}</SelectValue>
                </SelectTrigger>
                <SelectPopup align="end" alignItemWithTrigger={false}>
                  <SelectItem value="charcoal">{gt`Charcoal (default)`}</SelectItem>
                  <SelectItem value="black">{gt`True black (classic)`}</SelectItem>
                </SelectPopup>
              </Select>
            </div>
          }
        />
        <SettingsRow
          {...searchableSetting("accent-color")}
          description={gt`Tint your messages, links, and controls with a custom accent color.`}
          resetAction={
            settings.accentColor !== DEFAULT_UNIFIED_SETTINGS.accentColor ? (
              <SettingResetButton
                ariaLabel={gt`Reset accent color to default`}
                onClick={() =>
                  updateSettings({ accentColor: DEFAULT_UNIFIED_SETTINGS.accentColor })
                }
              />
            ) : null
          }
          control={
            <AppearanceAccentColorPicker
              value={settings.accentColor}
              onPreviewColorChange={(color) =>
                setAccentPreview({ base: settings.accentColor, color })
              }
              onChange={(accentColor) => {
                setAccentPreview(null);
                updateSettings({ accentColor });
              }}
            />
          }
        >
          <AppearanceAccentPreview color={previewAccentColor} />
        </SettingsRow>
        <SettingsRow
          {...searchableSetting("setting-appearance-contrast")}
          description={gt`Adjust color and border contrast across the interface.`}
          resetAction={
            settings.appearanceContrast !== DEFAULT_UNIFIED_SETTINGS.appearanceContrast ? (
              <SettingResetButton
                ariaLabel={gt`Reset contrast to default`}
                onClick={() =>
                  updateSettings({
                    appearanceContrast: DEFAULT_UNIFIED_SETTINGS.appearanceContrast,
                  })
                }
              />
            ) : null
          }
          control={
            <div className="flex w-full items-center gap-3 sm:w-52">
              <output
                className="min-w-12 rounded-md bg-muted px-2 py-1 text-center font-mono text-xs font-medium tabular-nums text-foreground"
                htmlFor="appearance-contrast"
              >
                {settings.appearanceContrast}%
              </output>
              <input
                aria-label={gt`Contrast`}
                className="settings-slider min-w-0 flex-1"
                id="appearance-contrast"
                max={MAX_APPEARANCE_CONTRAST}
                min={MIN_APPEARANCE_CONTRAST}
                onChange={(event) => {
                  const appearanceContrast = Number(event.currentTarget.value);
                  if (
                    Number.isInteger(appearanceContrast) &&
                    appearanceContrast >= MIN_APPEARANCE_CONTRAST &&
                    appearanceContrast <= MAX_APPEARANCE_CONTRAST
                  ) {
                    updateSettings({ appearanceContrast });
                  }
                }}
                step={5}
                style={appearanceContrastSliderStyle}
                type="range"
                value={settings.appearanceContrast}
              />
            </div>
          }
        />

        <SettingsRow
          {...searchableSetting("setting-glass-opacity")}
          description={gt`Increase to make menus, dialogs, and the composer more opaque.`}
          resetAction={
            settings.glassOpacity !== DEFAULT_UNIFIED_SETTINGS.glassOpacity ? (
              <SettingResetButton
                ariaLabel={gt`Reset glass opacity to default`}
                onClick={() =>
                  updateSettings({ glassOpacity: DEFAULT_UNIFIED_SETTINGS.glassOpacity })
                }
              />
            ) : null
          }
          control={
            <div className="flex w-full items-center gap-3 sm:w-52">
              <output
                className="min-w-12 rounded-md bg-muted px-2 py-1 text-center font-mono text-xs font-medium tabular-nums text-foreground"
                htmlFor="glass-opacity"
              >
                {settings.glassOpacity}%
              </output>
              <input
                aria-label={gt`Glass opacity`}
                className="settings-slider min-w-0 flex-1"
                id="glass-opacity"
                max={MAX_GLASS_OPACITY}
                min={MIN_GLASS_OPACITY}
                onChange={(event) => {
                  const glassOpacity = Number(event.currentTarget.value);
                  if (
                    Number.isInteger(glassOpacity) &&
                    glassOpacity >= MIN_GLASS_OPACITY &&
                    glassOpacity <= MAX_GLASS_OPACITY
                  ) {
                    updateSettings({ glassOpacity });
                  }
                }}
                step={5}
                style={glassOpacitySliderStyle}
                type="range"
                value={settings.glassOpacity}
              />
            </div>
          }
        >
          <GlassOpacityPreview opacity={settings.glassOpacity} />
        </SettingsRow>
      </SettingsSection>

      <SettingsSection id="sidebar" title={gt`Sidebar`}>
        <SidebarNavigationSettings />
        <SettingsRow
          {...searchableSetting("project-grouping")}
          description={<T>Merge matching repositories across connected environments.</T>}
          resetAction={
            settings.sidebarProjectGroupingMode !==
            DEFAULT_UNIFIED_SETTINGS.sidebarProjectGroupingMode ? (
              <SettingResetButton
                ariaLabel={gt`Reset project grouping to default`}
                onClick={() =>
                  updateSettings({
                    sidebarProjectGroupingMode: DEFAULT_UNIFIED_SETTINGS.sidebarProjectGroupingMode,
                  })
                }
              />
            ) : null
          }
          control={
            <Switch
              checked={isProjectGroupingEnabled(settings.sidebarProjectGroupingMode)}
              onCheckedChange={(checked) => {
                if (!checked && settings.sidebarProjectGroupingMode !== "separate") {
                  lastEnabledProjectGroupingMode.current = settings.sidebarProjectGroupingMode;
                  rememberEnabledProjectGroupingMode(settings.sidebarProjectGroupingMode);
                }
                updateSettings({
                  sidebarProjectGroupingMode: projectGroupingModeFromToggle(
                    checked,
                    lastEnabledProjectGroupingMode.current,
                  ),
                });
              }}
              aria-label={gt`Group matching projects`}
            />
          }
        />
        <SettingsRow
          {...searchableSetting("project-order")}
          description={<T>How projects are sorted in the sidebar and command palette.</T>}
          resetAction={
            settings.sidebarProjectSortOrder !==
            DEFAULT_UNIFIED_SETTINGS.sidebarProjectSortOrder ? (
              <SettingResetButton
                ariaLabel={gt`Reset project order to default`}
                onClick={() =>
                  updateSettings({
                    sidebarProjectSortOrder: DEFAULT_UNIFIED_SETTINGS.sidebarProjectSortOrder,
                  })
                }
              />
            ) : null
          }
          control={
            <Select
              value={settings.sidebarProjectSortOrder}
              onValueChange={(value) => {
                if (isSidebarProjectSortOrder(value)) {
                  updateSettings({ sidebarProjectSortOrder: value });
                }
              }}
            >
              <SelectTrigger
                size="sm"
                className="w-full sm:w-auto sm:min-w-44!"
                aria-label={gt`Project sort order`}
              >
                <SelectValue>
                  {m(SIDEBAR_PROJECT_SORT_ORDER_LABELS[settings.sidebarProjectSortOrder])}
                </SelectValue>
              </SelectTrigger>
              <SelectPopup align="end" alignItemWithTrigger={false}>
                {SidebarProjectSortOrder.literals.map((sortOrder) => (
                  <SelectItem hideIndicator key={sortOrder} value={sortOrder}>
                    {m(SIDEBAR_PROJECT_SORT_ORDER_LABELS[sortOrder])}
                  </SelectItem>
                ))}
              </SelectPopup>
            </Select>
          }
        />
        <SidebarRowLayoutRow />
        <SettingsRow
          {...searchableSetting("working-shelf")}
          description={
            <T>
              Fold active threads into a Working section until they need input. Applies when Card
              feed sidebar is enabled in Labs.
            </T>
          }
          resetAction={
            settings.sidebarWorkingShelfEnabled !==
            DEFAULT_UNIFIED_SETTINGS.sidebarWorkingShelfEnabled ? (
              <SettingResetButton
                ariaLabel={gt`Reset separate working threads to default`}
                onClick={() =>
                  updateSettings({
                    sidebarWorkingShelfEnabled: DEFAULT_UNIFIED_SETTINGS.sidebarWorkingShelfEnabled,
                  })
                }
              />
            ) : null
          }
          control={
            <Switch
              checked={settings.sidebarWorkingShelfEnabled}
              onCheckedChange={(checked) =>
                updateSettings({ sidebarWorkingShelfEnabled: Boolean(checked) })
              }
              aria-label={gt`Separate working threads`}
            />
          }
        />
      </SettingsSection>

      <SettingsSection id="appearance-layout" title={gt`Workspace layout`}>
        <div className="divide-y divide-border/50 [&>[data-slot=settings-row]]:rounded-none">
          <WorkspaceLayoutPreview />
          <SettingsRow
            {...searchableSetting("sidebar-seam-style")}
            description={gt`Curve the corners where the sidebar meets the chat pane, or use a classic straight divider.`}
            resetAction={
              settings.sidebarSeamStyle !== DEFAULT_UNIFIED_SETTINGS.sidebarSeamStyle ? (
                <SettingResetButton
                  ariaLabel={gt`Reset sidebar seam style to default`}
                  onClick={() =>
                    updateSettings({ sidebarSeamStyle: DEFAULT_UNIFIED_SETTINGS.sidebarSeamStyle })
                  }
                />
              ) : null
            }
            control={
              <div className="w-full sm:w-44">
                <Select
                  value={settings.sidebarSeamStyle}
                  onValueChange={(value) => {
                    if (value === "curved" || value === "straight") {
                      updateSettings({ sidebarSeamStyle: value });
                    }
                  }}
                >
                  <SelectTrigger size="sm" className="w-full min-w-0" aria-label={gt`Sidebar seam`}>
                    <SelectValue>
                      {m(SIDEBAR_SEAM_STYLE_LABELS[settings.sidebarSeamStyle])}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectPopup align="end" alignItemWithTrigger={false}>
                    <SelectItem value="curved">{gt`Curved (default)`}</SelectItem>
                    <SelectItem value="straight">{gt`Straight (classic)`}</SelectItem>
                  </SelectPopup>
                </Select>
              </div>
            }
          />

          <SettingsRow
            {...searchableSetting("titlebar-style")}
            description={gt`Use a compact native-height titlebar or the taller classic header.`}
            resetAction={
              settings.titlebarStyle !== DEFAULT_UNIFIED_SETTINGS.titlebarStyle ? (
                <SettingResetButton
                  ariaLabel={gt`Reset titlebar style to default`}
                  onClick={() =>
                    updateSettings({ titlebarStyle: DEFAULT_UNIFIED_SETTINGS.titlebarStyle })
                  }
                />
              ) : null
            }
            control={
              <div className="w-full sm:w-44">
                <Select
                  value={settings.titlebarStyle}
                  onValueChange={(value) => {
                    if (value === "compact" || value === "classic") {
                      updateSettings({ titlebarStyle: value });
                    }
                  }}
                >
                  <SelectTrigger size="sm" className="w-full min-w-0" aria-label={gt`Titlebar`}>
                    <SelectValue>{m(TITLEBAR_STYLE_LABELS[settings.titlebarStyle])}</SelectValue>
                  </SelectTrigger>
                  <SelectPopup align="end" alignItemWithTrigger={false}>
                    <SelectItem value="compact">{gt`Compact (default)`}</SelectItem>
                    <SelectItem value="classic">{m(TITLEBAR_STYLE_LABELS.classic)}</SelectItem>
                  </SelectPopup>
                </Select>
              </div>
            }
          />

          <SettingsRow
            {...searchableSetting("right-panel-style")}
            description={gt`Show the right inspector as a floating card or a full-height docked pane.`}
            resetAction={
              settings.rightPanelStyle !== DEFAULT_UNIFIED_SETTINGS.rightPanelStyle ? (
                <SettingResetButton
                  ariaLabel={gt`Reset right panel style to default`}
                  onClick={() =>
                    updateSettings({ rightPanelStyle: DEFAULT_UNIFIED_SETTINGS.rightPanelStyle })
                  }
                />
              ) : null
            }
            control={
              <div className="w-full sm:w-44">
                <Select
                  value={settings.rightPanelStyle}
                  onValueChange={(value) => {
                    if (value === "card" || value === "docked") {
                      updateSettings({ rightPanelStyle: value });
                    }
                  }}
                >
                  <SelectTrigger
                    size="sm"
                    className="w-full min-w-0"
                    aria-label={gt`Right panel style`}
                  >
                    <SelectValue>
                      {m(RIGHT_PANEL_STYLE_LABELS[settings.rightPanelStyle])}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectPopup align="end" alignItemWithTrigger={false}>
                    <SelectItem value="card">{gt`Floating card (default)`}</SelectItem>
                    <SelectItem value="docked">{gt`Docked (classic)`}</SelectItem>
                  </SelectPopup>
                </Select>
              </div>
            }
          />

          <SettingsRow
            {...searchableSetting("composer-style")}
            description={gt`Use a sleeker balanced composer footer or the classic two-line layout.`}
            resetAction={
              settings.composerStyle !== DEFAULT_UNIFIED_SETTINGS.composerStyle ? (
                <SettingResetButton
                  ariaLabel={gt`Reset composer layout to default`}
                  onClick={() =>
                    updateSettings({ composerStyle: DEFAULT_UNIFIED_SETTINGS.composerStyle })
                  }
                />
              ) : null
            }
            control={
              <div className="w-full sm:w-44">
                <Select
                  value={settings.composerStyle}
                  onValueChange={(value) => {
                    if (value === "balanced" || value === "classic") {
                      updateSettings({ composerStyle: value });
                    }
                  }}
                >
                  <SelectTrigger
                    size="sm"
                    className="w-full min-w-0"
                    aria-label={gt`Composer layout`}
                  >
                    <SelectValue>{m(COMPOSER_STYLE_LABELS[settings.composerStyle])}</SelectValue>
                  </SelectTrigger>
                  <SelectPopup align="end" alignItemWithTrigger={false}>
                    <SelectItem value="balanced">{gt`Balanced (default)`}</SelectItem>
                    <SelectItem value="classic">{m(COMPOSER_STYLE_LABELS.classic)}</SelectItem>
                  </SelectPopup>
                </Select>
              </div>
            }
          />
        </div>
        <SettingsRow
          {...searchableSetting("shared-panel-width")}
          description={gt`Keep one right-panel width across all threads instead of remembering a width per thread.`}
          resetAction={
            settings.sharedPanelWidth !== DEFAULT_UNIFIED_SETTINGS.sharedPanelWidth ? (
              <SettingResetButton
                ariaLabel={gt`Reset shared panel width to default`}
                onClick={() =>
                  updateSettings({ sharedPanelWidth: DEFAULT_UNIFIED_SETTINGS.sharedPanelWidth })
                }
              />
            ) : null
          }
          control={
            <Switch
              checked={settings.sharedPanelWidth}
              onCheckedChange={(checked) => updateSettings({ sharedPanelWidth: Boolean(checked) })}
              aria-label={gt`Sync right panel width`}
            />
          }
        />

        <SettingsRow
          {...searchableSetting("chat-width")}
          description={gt`Maximum width of messages and the composer on wide screens.`}
          resetAction={
            settings.chatWidth !== DEFAULT_UNIFIED_SETTINGS.chatWidth ? (
              <SettingResetButton
                ariaLabel={gt`Reset chat width to default`}
                onClick={() => updateSettings({ chatWidth: DEFAULT_UNIFIED_SETTINGS.chatWidth })}
              />
            ) : null
          }
          control={
            <div className="w-full sm:w-40">
              <Select
                value={settings.chatWidth}
                onValueChange={(value) => {
                  if (value === "comfortable" || value === "wide" || value === "full")
                    updateSettings({ chatWidth: value });
                }}
              >
                <SelectTrigger size="sm" className="w-full min-w-0" aria-label={gt`Chat width`}>
                  <SelectValue>{m(CHAT_WIDTH_LABELS[settings.chatWidth])}</SelectValue>
                </SelectTrigger>
                <SelectPopup align="end" alignItemWithTrigger={false}>
                  <SelectItem value="comfortable">{gt`Comfortable (default)`}</SelectItem>
                  <SelectItem value="wide">{m(CHAT_WIDTH_LABELS.wide)}</SelectItem>
                  <SelectItem value="full">{m(CHAT_WIDTH_LABELS.full)}</SelectItem>
                </SelectPopup>
              </Select>
            </div>
          }
        />
        <SettingsRow
          {...searchableSetting("html-preview-width")}
          description={gt`Allow inline HTML previews and charts to expand wider than chat messages.`}
          resetAction={
            settings.htmlPreviewWidth !== DEFAULT_UNIFIED_SETTINGS.htmlPreviewWidth ? (
              <SettingResetButton
                ariaLabel={gt`Reset HTML preview width to default`}
                onClick={() =>
                  updateSettings({ htmlPreviewWidth: DEFAULT_UNIFIED_SETTINGS.htmlPreviewWidth })
                }
              />
            ) : null
          }
          control={
            <div className="w-full sm:w-40">
              <Select
                value={settings.htmlPreviewWidth}
                onValueChange={(value) => {
                  if (value === "chat" || value === "wide" || value === "full")
                    updateSettings({ htmlPreviewWidth: value });
                }}
              >
                <SelectTrigger
                  size="sm"
                  className="w-full min-w-0"
                  aria-label={gt`HTML preview width`}
                >
                  <SelectValue>
                    {m(HTML_PREVIEW_WIDTH_LABELS[settings.htmlPreviewWidth])}
                  </SelectValue>
                </SelectTrigger>
                <SelectPopup align="end" alignItemWithTrigger={false}>
                  <SelectItem value="chat">{gt`Match chat (default)`}</SelectItem>
                  <SelectItem value="wide">{m(HTML_PREVIEW_WIDTH_LABELS.wide)}</SelectItem>
                  <SelectItem value="full">{m(HTML_PREVIEW_WIDTH_LABELS.full)}</SelectItem>
                </SelectPopup>
              </Select>
            </div>
          }
        />
        <ThreadDetailsItemsRow />
        <SettingsRow
          {...searchableSetting("effort-display")}
          description={gt`Show reasoning effort in the composer as text (e.g. High) or signal bars.`}
          resetAction={
            settings.effortDisplay !== DEFAULT_UNIFIED_SETTINGS.effortDisplay ? (
              <SettingResetButton
                ariaLabel={gt`Reset effort display to default`}
                onClick={() =>
                  updateSettings({ effortDisplay: DEFAULT_UNIFIED_SETTINGS.effortDisplay })
                }
              />
            ) : null
          }
          control={
            <div className="w-full sm:w-40">
              <Select
                value={settings.effortDisplay}
                onValueChange={(value) => {
                  if (value === "bars" || value === "label")
                    updateSettings({ effortDisplay: value });
                }}
              >
                <SelectTrigger
                  size="sm"
                  className="w-full min-w-0"
                  aria-label={gt`Reasoning effort style`}
                >
                  <SelectValue>{m(EFFORT_DISPLAY_LABELS[settings.effortDisplay])}</SelectValue>
                </SelectTrigger>
                <SelectPopup align="end" alignItemWithTrigger={false}>
                  <SelectItem value="label">{gt`Word (default)`}</SelectItem>
                  <SelectItem value="bars">{m(EFFORT_DISPLAY_LABELS.bars)}</SelectItem>
                </SelectPopup>
              </Select>
            </div>
          }
        >
          <EffortDisplayPreview effortDisplay={settings.effortDisplay} />
        </SettingsRow>
        <SettingsRow
          {...searchableSetting("usage-limits-show-used")}
          description={
            <T>Fill usage bars from 0% to 100% used instead of draining remaining quota.</T>
          }
          resetAction={
            settings.usageLimitsShowUsed !== DEFAULT_UNIFIED_SETTINGS.usageLimitsShowUsed ? (
              <SettingResetButton
                ariaLabel={gt`Reset usage bar direction to default`}
                onClick={() =>
                  updateSettings({
                    usageLimitsShowUsed: DEFAULT_UNIFIED_SETTINGS.usageLimitsShowUsed,
                  })
                }
              />
            ) : null
          }
          control={
            <Switch
              checked={settings.usageLimitsShowUsed}
              onCheckedChange={(checked) =>
                updateSettings({ usageLimitsShowUsed: Boolean(checked) })
              }
              aria-label={gt`Usage bar direction`}
            />
          }
        >
          <UsageBarDirectionPreview showUsed={settings.usageLimitsShowUsed} />
        </SettingsRow>
        <SettingsRow
          {...searchableSetting("math-rendering")}
          description={gt`Format LaTeX math like $x^2$ in messages and Markdown previews while keeping source editable.`}
          resetAction={
            settings.mathRenderingEnabled !== DEFAULT_UNIFIED_SETTINGS.mathRenderingEnabled ? (
              <SettingResetButton
                ariaLabel={gt`Reset math rendering to default`}
                onClick={() =>
                  updateSettings({
                    mathRenderingEnabled: DEFAULT_UNIFIED_SETTINGS.mathRenderingEnabled,
                  })
                }
              />
            ) : null
          }
          control={
            <Switch
              checked={settings.mathRenderingEnabled}
              onCheckedChange={(checked) =>
                updateSettings({ mathRenderingEnabled: Boolean(checked) })
              }
              aria-label={gt`Render LaTeX math`}
            />
          }
        >
          <MathRenderingPreview enabled={settings.mathRenderingEnabled} />
        </SettingsRow>
        <AdvancedSettings
          targetIds={[
            searchableSetting("panel-animations").id,
            searchableSetting("environment-identification").id,
            searchableSetting("composer-context").id,
          ]}
        >
          <SettingsRow
            {...searchableSetting("panel-animations")}
            description={gt`How quickly side panels slide open and closed.`}
            control={
              <div className="grid w-full grid-cols-[5rem_minmax(0,1fr)] items-center gap-3 sm:w-auto sm:grid-cols-[7rem_13rem] sm:gap-4">
                <PanelAnimationsPreview durationMs={settings.panelAnimationDurationMs} />
                <div className="flex w-full items-center gap-3">
                  <output
                    className="min-w-16 rounded-md bg-muted px-2 py-1 text-center font-mono text-xs font-medium tabular-nums text-foreground"
                    htmlFor="panel-animation-duration"
                  >
                    {settings.panelAnimationDurationMs} ms
                  </output>
                  <input
                    aria-label={gt`Panel animation duration`}
                    className="settings-slider min-w-0 flex-1"
                    id="panel-animation-duration"
                    max={MAX_PANEL_ANIMATION_DURATION_MS}
                    min={MIN_PANEL_ANIMATION_DURATION_MS}
                    onChange={(event) => {
                      const panelAnimationDurationMs = Number(event.currentTarget.value);
                      if (
                        Number.isInteger(panelAnimationDurationMs) &&
                        panelAnimationDurationMs >= MIN_PANEL_ANIMATION_DURATION_MS &&
                        panelAnimationDurationMs <= MAX_PANEL_ANIMATION_DURATION_MS
                      ) {
                        updateSettings({ panelAnimationDurationMs });
                      }
                    }}
                    step={25}
                    style={panelAnimationDurationSliderStyle}
                    type="range"
                    value={settings.panelAnimationDurationMs}
                  />
                </div>
              </div>
            }
            resetAction={
              settings.panelAnimationDurationMs !==
              DEFAULT_UNIFIED_SETTINGS.panelAnimationDurationMs ? (
                <SettingResetButton
                  ariaLabel={gt`Reset panel animations to default`}
                  onClick={() =>
                    updateSettings({
                      panelAnimationDurationMs: DEFAULT_UNIFIED_SETTINGS.panelAnimationDurationMs,
                    })
                  }
                />
              ) : null
            }
          />
          <SettingsRow
            {...searchableSetting("environment-identification")}
            description={environmentIdentificationDescription}
            resetAction={
              settings.environmentIdentificationMode !== DEFAULT_ENVIRONMENT_IDENTIFICATION_MODE ? (
                <SettingResetButton
                  ariaLabel={gt`Reset build channel badge to default`}
                  onClick={() =>
                    updateSettings({
                      environmentIdentificationMode: DEFAULT_ENVIRONMENT_IDENTIFICATION_MODE,
                    })
                  }
                />
              ) : null
            }
            control={
              <Select
                value={settings.environmentIdentificationMode}
                onValueChange={(value) => {
                  const option = environmentIdentificationOptionList.find(
                    ([optionValue]) => optionValue === value,
                  );
                  if (option) updateSettings({ environmentIdentificationMode: option[0] });
                }}
              >
                <SelectTrigger
                  size="sm"
                  className="w-full sm:w-40"
                  aria-label={gt`Build channel badge`}
                >
                  <SelectValue>{environmentIdentificationLabel}</SelectValue>
                </SelectTrigger>
                <SelectPopup align="end" alignItemWithTrigger={false}>
                  {environmentIdentificationOptionList.map(([value, label]) => (
                    <SelectItem hideIndicator key={value} value={value}>
                      {m(label)}
                    </SelectItem>
                  ))}
                </SelectPopup>
              </Select>
            }
          />
          <SettingsRow
            {...searchableSetting("composer-context")}
            description={gt`Keep the branch and worktree strip visible below the composer after a thread starts.`}
            resetAction={
              settings.persistComposerContextStrip !==
              DEFAULT_UNIFIED_SETTINGS.persistComposerContextStrip ? (
                <SettingResetButton
                  ariaLabel={gt`Reset composer context to default`}
                  onClick={() =>
                    updateSettings({
                      persistComposerContextStrip:
                        DEFAULT_UNIFIED_SETTINGS.persistComposerContextStrip,
                    })
                  }
                />
              ) : null
            }
            control={
              <Switch
                checked={settings.persistComposerContextStrip}
                onCheckedChange={(checked) =>
                  updateSettings({ persistComposerContextStrip: Boolean(checked) })
                }
                aria-label={gt`Keep composer context visible in active threads`}
              />
            }
          />
        </AdvancedSettings>
      </SettingsSection>

      <TypographySection />
    </SettingsPageContainer>
  );
}
