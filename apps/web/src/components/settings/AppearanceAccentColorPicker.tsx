import {
  ACCENT_COLOR_PRESETS,
  deriveAccentPalette,
  normalizeAccentColor,
} from "@novnski/shared/accentColor";
import { msg, T, useGT, useMessages, type Msg } from "gt-react";
import { ArrowUpIcon, CheckIcon, PlusIcon, RotateCcwIcon, SlashIcon } from "@novnski/icons";
import { useRef, useState, type PointerEvent } from "react";

import { useRenderedAppearance } from "../../hooks/useTheme";
import { hexToHsv, hsvToHex, type HsvColor } from "../../lib/color";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import { ColorHueSlider, ColorSaturationValuePlane } from "../ui/color-picker";
import { Input } from "../ui/input";
import { Popover, PopoverClose, PopoverPopup, PopoverTrigger } from "../ui/popover";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";

const FALLBACK_CUSTOM_ACCENT = "#7c3aed";

const PRESET_LABELS: Readonly<Record<(typeof ACCENT_COLOR_PRESETS)[number]["id"], string | Msg>> = {
  purple: msg({ context: "accent color name" })`Purple`,
  blue: msg({ context: "accent color name" })`Blue`,
  indigo: msg({ context: "accent color name" })`Indigo`,
  teal: msg({ context: "accent color name" })`Teal`,
  green: msg({ context: "accent color name" })`Green`,
  amber: msg({ context: "accent color name" })`Amber`,
  orange: msg({ context: "accent color name" })`Orange`,
  rose: msg({ context: "accent color name" })`Rose`,
  pink: msg({ context: "accent color name" })`Pink`,
};

function isLightSwatch(hex: string): boolean {
  const r = Number.parseInt(hex.slice(1, 3), 16) / 255;
  const g = Number.parseInt(hex.slice(3, 5), 16) / 255;
  const b = Number.parseInt(hex.slice(5, 7), 16) / 255;
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.56;
}

function CustomAccentPopoverContent(props: {
  readonly value: string;
  readonly onPreview: (value: string) => void;
  readonly onCommit: (value: string) => void;
  readonly onReset: () => void;
}) {
  const gt = useGT();
  const { onCommit, onPreview, onReset } = props;
  const [hsv, setHsv] = useState(() => hexToHsv(props.value));
  const currentColor = hsvToHex(hsv.h, hsv.s, hsv.v);
  const [hexDraft, setHexDraft] = useState<string | null>(null);
  const [syncedValue, setSyncedValue] = useState(props.value);
  if (syncedValue !== props.value) {
    setSyncedValue(props.value);
    if (currentColor !== props.value.toLowerCase()) {
      setHsv(hexToHsv(props.value));
      setHexDraft(null);
    }
  }
  const drag = useRef<string | null>(null);
  const startDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button === 0) drag.current = currentColor;
  };
  const changeHsv = (nextHsv: HsvColor) => {
    setHsv(nextHsv);
    const color = hsvToHex(nextHsv.h, nextHsv.s, nextHsv.v);
    if (drag.current === null) {
      onCommit(color);
      return;
    }
    drag.current = color;
    onPreview(color);
  };
  const endDrag = () => {
    const color = drag.current;
    drag.current = null;
    if (color !== null) onCommit(color);
  };

  return (
    <div className="w-56 bg-popover">
      <div onPointerDownCapture={startDrag}>
        <ColorSaturationValuePlane
          label={gt`Accent color`}
          value={hsv}
          onChange={changeHsv}
          onInteractionEnd={endDrag}
          variant="edge"
        />
      </div>
      <div className="grid gap-3 p-3">
        <div onPointerDownCapture={startDrag}>
          <ColorHueSlider
            label={gt`Accent color hue`}
            value={hsv.h}
            onChange={(h) => changeHsv({ ...hsv, h })}
            onInteractionEnd={endDrag}
          />
        </div>
        <Input
          nativeInput
          size="compact"
          value={hexDraft ?? currentColor}
          onChange={(event) => {
            const nextColor = event.currentTarget.value;
            setHexDraft(nextColor);
            if (!/^#[\da-f]{6}$/i.test(nextColor)) return;
            setHsv(hexToHsv(nextColor));
            onCommit(nextColor);
          }}
          onBlur={() => setHexDraft(null)}
          font="mono"
          aria-label={gt`Custom hex accent color`}
          spellCheck={false}
        />
        <PopoverClose
          render={
            <Button
              type="button"
              size="compact"
              variant="ghost-muted"
              className="w-full justify-start"
              onClick={onReset}
            >
              <RotateCcwIcon className="size-3.5" aria-hidden />
              <T>Reset to default</T>
            </Button>
          }
        />
      </div>
    </div>
  );
}

export function AppearanceAccentPreview(props: { readonly color: string | null }) {
  const gt = useGT();
  const resolvedTheme = useRenderedAppearance();
  const normalized = normalizeAccentColor(props.color);
  const palette = normalized ? deriveAccentPalette(normalized, resolvedTheme) : null;

  return (
    <div
      aria-label={gt`Accent color preview`}
      className="mt-2 mb-2 flex flex-col gap-2 rounded-xl border border-border/75 bg-background/70 p-3"
    >
      <div className="flex justify-end">
        <span
          style={
            palette
              ? {
                  backgroundColor: palette.messageSurface,
                  color: palette.messageForeground,
                }
              : undefined
          }
          className={cn(
            "rounded-3xl px-3.5 py-1.5 text-xs ring-1 ring-inset ring-black/6 shadow-xs dark:ring-white/10 dark:shadow-sm",
            !palette && "bg-message text-message-foreground",
          )}
        >
          <T>Polish the sidebar curves and check contrast.</T>
        </span>
      </div>
      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 truncate text-xs text-foreground">
          <T>Updated</T>{" "}
          <span
            style={palette ? { color: palette.linkForeground } : undefined}
            className={cn("font-medium underline underline-offset-2", !palette && "text-primary")}
          >
            <T>ChatHeader.tsx</T>
          </span>{" "}
          <T>for both light and dark surfaces.</T>
        </p>
        <span
          style={
            palette
              ? {
                  backgroundColor: palette.primary,
                  color: palette.primaryForeground,
                }
              : undefined
          }
          className={cn(
            "flex size-6 shrink-0 items-center justify-center rounded-full",
            !palette && "bg-primary text-primary-foreground",
          )}
        >
          <ArrowUpIcon className="size-3.5" aria-hidden />
        </span>
      </div>
    </div>
  );
}

export function AppearanceAccentColorPicker(props: {
  readonly value: string | null;
  readonly onChange: (value: string | null) => void;
  readonly onPreviewColorChange?: ((value: string | null) => void) | undefined;
}) {
  const gt = useGT();
  const m = useMessages();
  const value = normalizeAccentColor(props.value);
  const [draft, setDraft] = useState<{
    readonly color: string;
    readonly base: string | null;
    readonly previewing: boolean;
  } | null>(null);
  if (draft !== null && draft.base !== value) setDraft(null);
  const activeColor = draft !== null && draft.base === value ? draft.color : value;
  const isPresetSelected =
    activeColor !== null && ACCENT_COLOR_PRESETS.some((preset) => preset.hex === activeColor);
  const isCustomSelected = activeColor !== null && !isPresetSelected;

  const commit = (next: string | null) => {
    const normalized = normalizeAccentColor(next);
    if (normalized !== null) {
      setDraft({ color: normalized, base: value, previewing: false });
    } else {
      setDraft(null);
    }
    props.onPreviewColorChange?.(normalized);
    props.onChange(normalized);
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={gt`Accent color`}>
      <button
        type="button"
        aria-label={gt`Default accent color`}
        aria-pressed={activeColor === null}
        onClick={() => commit(null)}
        className={cn(
          "relative flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full border border-border bg-secondary text-muted-foreground outline-none transition-transform hover:scale-105 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
          activeColor === null && "ring-2 ring-inset ring-foreground/80 text-foreground",
        )}
      >
        {activeColor === null ? (
          <CheckIcon className="size-3.5" aria-hidden />
        ) : (
          <SlashIcon className="size-3" aria-hidden />
        )}
      </button>

      {ACCENT_COLOR_PRESETS.map((preset) => {
        const selected = activeColor === preset.hex;
        const label = m(PRESET_LABELS[preset.id]);
        const darkCheck = isLightSwatch(preset.hex);
        return (
          <SharedTooltipTrigger
            key={preset.id}
            label={label}
            render={
              <button
                type="button"
                aria-label={gt`${{ color: label }} accent color`}
                aria-pressed={selected}
                onClick={() => commit(preset.hex)}
                style={{ backgroundColor: preset.hex }}
                className={cn(
                  "relative flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full outline-none transition-transform hover:scale-105 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring forced-color-adjust-none",
                  selected &&
                    (darkCheck
                      ? "ring-2 ring-inset ring-foreground/80"
                      : "ring-2 ring-inset ring-white/90"),
                )}
              />
            }
          >
            {selected ? (
              <CheckIcon
                className={cn("size-3.5", darkCheck ? "text-foreground" : "text-white")}
                aria-hidden
              />
            ) : null}
          </SharedTooltipTrigger>
        );
      })}

      <Popover
        onOpenChange={(open) => {
          if (!open && draft?.previewing && draft.base === value) {
            commit(draft.color);
          }
        }}
      >
        <PopoverTrigger
          render={
            <button
              type="button"
              aria-label={gt`Custom accent color`}
              aria-pressed={isCustomSelected}
              style={isCustomSelected ? { backgroundColor: activeColor } : undefined}
              className={cn(
                "relative flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full border border-border bg-secondary text-muted-foreground outline-none transition-transform hover:scale-105 hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring forced-color-adjust-none",
                isCustomSelected &&
                  (isLightSwatch(activeColor)
                    ? "border-transparent ring-2 ring-inset ring-foreground/80 text-foreground"
                    : "border-transparent ring-2 ring-inset ring-white/90 text-white"),
              )}
            >
              {isCustomSelected ? (
                <CheckIcon className="size-3.5" aria-hidden />
              ) : (
                <PlusIcon className="size-3.5" aria-hidden />
              )}
            </button>
          }
        />
        <PopoverPopup side="bottom" align="end" sideOffset={6} padding="none">
          <CustomAccentPopoverContent
            value={activeColor ?? FALLBACK_CUSTOM_ACCENT}
            onPreview={(color) => {
              const normalized = normalizeAccentColor(color);
              if (normalized) {
                setDraft({ color: normalized, base: value, previewing: true });
                props.onPreviewColorChange?.(normalized);
              }
            }}
            onCommit={(color) => commit(color)}
            onReset={() => commit(null)}
          />
        </PopoverPopup>
      </Popover>
    </div>
  );
}
