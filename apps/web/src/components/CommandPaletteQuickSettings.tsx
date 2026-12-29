import {
  ChevronRightIcon,
  MonitorIcon,
  MoonIcon,
  PaletteIcon,
  SettingsIcon,
  ShieldCheckIcon,
  SunIcon,
} from "@novnski/icons";
import { T, useGT, useMessages } from "gt-react";

import { isElectron } from "~/env";
import { updateClientSettings, useClientSettings } from "../hooks/useSettings";
import { useTheme } from "../hooks/useTheme";
import { cn, isMacPlatform } from "../lib/utils";
import {
  EMBER_THEME,
  getThemeDefinition,
  GROVE_THEME,
  IRIS_THEME,
  OCEAN_THEME,
  type ThemeDefinition,
} from "../themePalette";
import { CommandListHeading, CommandShortcut } from "./ui/command";
import { Switch } from "./ui/switch";
import {
  getThemeCardDefinition,
  STANDARD_THEME_CARDS,
  ThemePreviewCircle,
} from "./settings/ThemePreviewCircles";
import { APPEARANCE_OPTIONS, notifyThemeSaveFailure } from "./CommandPaletteThemeItems";

const QUICK_THEMES: ReadonlyArray<{
  readonly id: string | null;
  readonly definition: ThemeDefinition | null;
}> = [
  { id: null, definition: null },
  { id: GROVE_THEME.id, definition: GROVE_THEME },
  { id: OCEAN_THEME.id, definition: OCEAN_THEME },
  { id: EMBER_THEME.id, definition: EMBER_THEME },
  { id: IRIS_THEME.id, definition: IRIS_THEME },
];

export function CommandPaletteQuickSettings(props: {
  readonly variant: "compact" | "full";
  readonly onOpenAllThemes: () => void;
  readonly onOpenSettings: () => void;
}) {
  const gt = useGT();
  const messages = useMessages();
  const { theme, themeHalves, resolvedTheme, appearanceMode, setAppearanceMode, setTheme } =
    useTheme();
  const broadcastMode = useClientSettings((settings) => settings.broadcastMode);
  const activeThemeId = themeHalves?.[resolvedTheme] ?? getThemeDefinition(theme)?.id ?? null;
  const activeThemeLabel =
    (activeThemeId ? getThemeDefinition(activeThemeId)?.label : null) ??
    STANDARD_THEME_CARDS[0]!.label;
  const AppearanceIcon =
    appearanceMode === "light" ? SunIcon : appearanceMode === "dark" ? MoonIcon : MonitorIcon;
  const settingsShortcut = isElectron
    ? isMacPlatform(navigator.platform)
      ? "⌘,"
      : "Ctrl+,"
    : null;

  return (
    <div
      data-slot="command-quick-settings"
      className={cn(props.variant === "compact" ? "pt-1" : "pb-1")}
    >
      <CommandListHeading>
        {props.variant === "compact" ? <T>Quick settings</T> : <T>Quick controls</T>}
      </CommandListHeading>
      <div className="mx-0.5 overflow-hidden rounded-2xl border border-border/80 bg-foreground/[0.025] divide-y divide-border/60">
        <div className="flex min-h-9 items-center justify-between gap-2.5 px-2.5 py-1.5">
          <span className="flex min-w-0 items-center gap-2.5">
            <AppearanceIcon className="size-4 shrink-0 text-icon-muted" aria-hidden />
            <span className="truncate text-sm text-foreground">
              <T>Appearance</T>
            </span>
          </span>
          <div
            role="group"
            aria-label={gt`Appearance`}
            className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-border/80 bg-foreground/[0.05] p-0.5"
          >
            {APPEARANCE_OPTIONS.map(({ mode, label }) => {
              const isSelected = appearanceMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={isSelected}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    if (!setAppearanceMode(mode)) notifyThemeSaveFailure(messages);
                  }}
                  className={cn(
                    "inline-flex h-5.5 cursor-pointer items-center justify-center rounded-full px-2 text-xs font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                    isSelected && "bg-popover text-foreground shadow-xs",
                  )}
                >
                  {messages(label)}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex min-h-9 items-center justify-between gap-2.5 px-2.5 py-1.5">
          <span className="flex min-w-0 items-center gap-2.5">
            <PaletteIcon className="size-4 shrink-0 text-icon-muted" aria-hidden />
            <span className="truncate text-sm text-foreground">
              <T>Theme</T>
            </span>
            <span className="min-w-0 truncate text-xs text-muted-foreground max-sm:hidden">
              {activeThemeLabel}
            </span>
          </span>
          <div className="flex shrink-0 items-center gap-1">
            <div className="flex items-center gap-0.5" role="group" aria-label={gt`Theme`}>
              {QUICK_THEMES.map(({ id, definition }) => {
                const card = definition
                  ? getThemeCardDefinition(definition)
                  : STANDARD_THEME_CARDS[0]!;
                const preview =
                  card.previews.find((candidate) => candidate.mode === resolvedTheme) ??
                  card.previews[0]!;
                const isSelected = activeThemeId === id;
                return (
                  <button
                    key={card.id}
                    type="button"
                    aria-label={card.label}
                    aria-pressed={isSelected}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                      const saved = setTheme(id ?? appearanceMode);
                      if (!saved) notifyThemeSaveFailure(messages);
                    }}
                    className={cn(
                      "inline-flex size-6 cursor-pointer items-center justify-center rounded-full outline-none transition-transform hover:scale-110 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                      isSelected && "ring-2 ring-foreground/75 ring-inset",
                    )}
                  >
                    <ThemePreviewCircle
                      colors={preview.colors}
                      mode={preview.mode}
                      className="size-4 border-0"
                    />
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              aria-label={gt`All themes`}
              onMouseDown={(event) => event.preventDefault()}
              onClick={props.onOpenAllThemes}
              className="inline-flex size-6 cursor-pointer items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-foreground/[0.06] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
            >
              <ChevronRightIcon className="size-3.5" aria-hidden />
            </button>
          </div>
        </div>

        {props.variant === "full" ? (
          <div className="flex min-h-9 items-center justify-between gap-2.5 px-2.5 py-1.5">
            <span className="flex min-w-0 items-center gap-2.5">
              <ShieldCheckIcon className="size-4 shrink-0 text-icon-muted" aria-hidden />
              <span className="truncate text-sm text-foreground">
                <T>Broadcast mode</T>
              </span>
              <span className="min-w-0 truncate text-xs text-muted-foreground max-sm:hidden">
                <T>Hide secrets on screen</T>
              </span>
            </span>
            <span onMouseDown={(event) => event.preventDefault()}>
              <Switch
                checked={broadcastMode}
                aria-label={gt`Broadcast mode`}
                onCheckedChange={(checked) => {
                  void updateClientSettings({ broadcastMode: Boolean(checked) });
                }}
              />
            </span>
          </div>
        ) : (
          <button
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={props.onOpenSettings}
            className="flex min-h-9 w-full cursor-pointer items-center justify-between gap-2.5 px-2.5 py-1.5 text-start outline-none transition-colors hover:bg-foreground/[0.045] focus-visible:bg-foreground/[0.06]"
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <SettingsIcon className="size-4 shrink-0 text-icon-muted" aria-hidden />
              <span className="truncate text-sm text-foreground">
                <T>Settings</T>
              </span>
              <span className="min-w-0 truncate text-xs text-muted-foreground max-sm:hidden">
                <T>Providers, MCP, Keybindings…</T>
              </span>
            </span>
            {settingsShortcut ? <CommandShortcut>{settingsShortcut}</CommandShortcut> : null}
          </button>
        )}
      </div>
    </div>
  );
}
