export const ACCENT_COLOR_PRESETS = [
  { id: "purple", hex: "#7c3aed" },
  { id: "blue", hex: "#2563eb" },
  { id: "indigo", hex: "#4f46e5" },
  { id: "teal", hex: "#0d9488" },
  { id: "green", hex: "#16a34a" },
  { id: "amber", hex: "#d97706" },
  { id: "orange", hex: "#ea580c" },
  { id: "rose", hex: "#e11d48" },
  { id: "pink", hex: "#db2777" },
] as const;

export type AccentColorPresetId = (typeof ACCENT_COLOR_PRESETS)[number]["id"];

export interface AccentPalette {
  readonly accent: string;
  readonly primary: string;
  readonly primaryForeground: string;
  readonly primaryHover: string;
  readonly messageSurface: string;
  readonly messageForeground: string;
  readonly linkForeground: string;
}

interface RgbColor {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

interface OklchColor {
  readonly L: number;
  readonly C: number;
  readonly h: number;
}

const HEX_COLOR_PATTERN = /^#[\da-f]{6}$/i;
const DEFAULT_DARK_CANVAS = "#212124";
const DEFAULT_LIGHT_CANVAS = "#fcfcfc";
const WHITE_RGB: RgbColor = { r: 255, g: 255, b: 255 };
const DARK_INK_RGB: RgbColor = { r: 17, g: 17, b: 20 };
const DARK_MESSAGE_INK_RGB: RgbColor = { r: 245, g: 245, b: 248 };
const LIGHT_NEUTRAL_MESSAGE_INK_RGB: RgbColor = { r: 24, g: 24, b: 27 };

export function normalizeAccentColor(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!HEX_COLOR_PATTERN.test(trimmed)) return null;
  return trimmed.toLowerCase();
}

function hexToRgb(hex: string): RgbColor {
  return {
    r: Number.parseInt(hex.slice(1, 3), 16),
    g: Number.parseInt(hex.slice(3, 5), 16),
    b: Number.parseInt(hex.slice(5, 7), 16),
  };
}

function rgbToHex(color: RgbColor): string {
  const clampChannel = (channel: number) =>
    Math.round(Math.min(255, Math.max(0, channel)))
      .toString(16)
      .padStart(2, "0");
  return `#${clampChannel(color.r)}${clampChannel(color.g)}${clampChannel(color.b)}`;
}

function srgbToLinear(channel: number): number {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function linearToSrgb(channel: number): number {
  const c = channel <= 0.0031308 ? channel * 12.92 : 1.055 * channel ** (1 / 2.4) - 0.055;
  return Math.min(1, Math.max(0, c)) * 255;
}

function relativeLuminance(color: RgbColor): number {
  return (
    0.2126 * srgbToLinear(color.r) + 0.7152 * srgbToLinear(color.g) + 0.0722 * srgbToLinear(color.b)
  );
}

export function accentContrastRatio(firstHex: string, secondHex: string): number {
  const first = relativeLuminance(hexToRgb(firstHex));
  const second = relativeLuminance(hexToRgb(secondHex));
  const lighter = Math.max(first, second);
  const darker = Math.min(first, second);
  return (lighter + 0.05) / (darker + 0.05);
}

function rgbContrastRatio(first: RgbColor, second: RgbColor): number {
  const l1 = relativeLuminance(first);
  const l2 = relativeLuminance(second);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function rgbToOklch(color: RgbColor): OklchColor {
  const r = srgbToLinear(color.r);
  const g = srgbToLinear(color.g);
  const b = srgbToLinear(color.b);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { L, C: Math.hypot(a, bb), h: (Math.atan2(bb, a) * 180) / Math.PI };
}

function oklchToLinearRgb({ L, C, h }: OklchColor): { r: number; g: number; b: number } {
  const hr = (h * Math.PI) / 180;
  const a = C * Math.cos(hr);
  const bb = C * Math.sin(hr);
  const l = (L + 0.3963377774 * a + 0.2158037573 * bb) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * bb) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * bb) ** 3;
  return {
    r: 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    g: -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    b: -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  };
}

function mapToSrgbGamut(color: OklchColor): OklchColor {
  const inGamut = (chroma: number) => {
    const linear = oklchToLinearRgb({ ...color, C: chroma });
    return (
      linear.r >= -0.0001 &&
      linear.r <= 1.0001 &&
      linear.g >= -0.0001 &&
      linear.g <= 1.0001 &&
      linear.b >= -0.0001 &&
      linear.b <= 1.0001
    );
  };
  if (inGamut(color.C)) return color;
  let low = 0;
  let high = color.C;
  for (let step = 0; step < 20; step += 1) {
    const mid = (low + high) / 2;
    if (inGamut(mid)) low = mid;
    else high = mid;
  }
  return { ...color, C: low };
}

function oklchToRgb(color: OklchColor): RgbColor {
  const linear = oklchToLinearRgb(mapToSrgbGamut(color));
  return {
    r: linearToSrgb(linear.r),
    g: linearToSrgb(linear.g),
    b: linearToSrgb(linear.b),
  };
}

function solveLightness(
  base: OklchColor,
  against: RgbColor,
  minContrast: number,
  direction: "lighter" | "darker",
): OklchColor {
  if (rgbContrastRatio(oklchToRgb(base), against) >= minContrast) {
    return base;
  }
  let low = direction === "lighter" ? base.L : 0;
  let high = direction === "lighter" ? 1 : base.L;
  for (let step = 0; step < 20; step += 1) {
    const mid = (low + high) / 2;
    const candidate = { ...base, L: mid };
    if (rgbContrastRatio(oklchToRgb(candidate), against) >= minContrast) {
      if (direction === "lighter") high = mid;
      else low = mid;
    } else {
      if (direction === "lighter") low = mid;
      else high = mid;
    }
  }
  return { ...base, L: direction === "lighter" ? high : low };
}

function pickForeground(surface: RgbColor): string {
  return rgbContrastRatio(WHITE_RGB, surface) >= rgbContrastRatio(DARK_INK_RGB, surface)
    ? "#ffffff"
    : rgbToHex(DARK_INK_RGB);
}

/**
 * Pure zero-dependency OKLCH derivation so web, desktop, and mobile Hermes runtimes
 * produce identical contrast-safe bubbles, links, and actions from one hex accent.
 */
export function deriveAccentPalette(
  accentHex: string,
  appearance: "light" | "dark",
  canvasHex?: string,
): AccentPalette | null {
  const normalized = normalizeAccentColor(accentHex);
  if (normalized === null) return null;

  const base = rgbToOklch(hexToRgb(normalized));
  const resolvedCanvas =
    normalizeAccentColor(canvasHex) ??
    (appearance === "dark" ? DEFAULT_DARK_CANVAS : DEFAULT_LIGHT_CANVAS);
  const canvasRgb = hexToRgb(resolvedCanvas);

  const primaryOklch =
    appearance === "dark"
      ? solveLightness({ ...base, L: Math.max(base.L, 0.54) }, canvasRgb, 3.2, "lighter")
      : solveLightness(base, canvasRgb, 3.5, "darker");
  const primaryRgb = oklchToRgb(primaryOklch);
  const primaryHoverOklch = {
    ...primaryOklch,
    L:
      appearance === "dark"
        ? Math.min(0.95, primaryOklch.L + 0.05)
        : Math.max(0.08, primaryOklch.L - 0.05),
  };

  let messageOklch: OklchColor;
  let messageInkRgb: RgbColor;
  if (appearance === "dark") {
    const start = {
      L: Math.min(0.42, Math.max(0.34, base.L * 0.72)),
      C: Math.min(base.C, 0.165),
      h: base.h,
    };
    messageInkRgb = DARK_MESSAGE_INK_RGB;
    messageOklch = solveLightness(start, messageInkRgb, 6.5, "darker");
  } else if (base.C < 0.02) {
    const start = {
      L: Math.min(0.9, Math.max(0.84, base.L)),
      C: base.C,
      h: base.h,
    };
    messageInkRgb = LIGHT_NEUTRAL_MESSAGE_INK_RGB;
    messageOklch = solveLightness(start, messageInkRgb, 6.5, "lighter");
  } else {
    const start = {
      L: Math.min(0.5, Math.max(0.42, base.L)),
      C: Math.min(base.C, 0.19),
      h: base.h,
    };
    messageInkRgb = WHITE_RGB;
    messageOklch = solveLightness(start, messageInkRgb, 5.2, "darker");
  }

  const linkStart: OklchColor =
    appearance === "dark"
      ? { L: Math.max(base.L, 0.72), C: Math.min(base.C, 0.18), h: base.h }
      : { L: Math.min(base.L, 0.48), C: Math.min(base.C, 0.18), h: base.h };
  const linkOklch = solveLightness(
    linkStart,
    canvasRgb,
    5.2,
    appearance === "dark" ? "lighter" : "darker",
  );

  return {
    accent: normalized,
    primary: rgbToHex(primaryRgb),
    primaryForeground: pickForeground(primaryRgb),
    primaryHover: rgbToHex(oklchToRgb(primaryHoverOklch)),
    messageSurface: rgbToHex(oklchToRgb(messageOklch)),
    messageForeground: rgbToHex(messageInkRgb),
    linkForeground: rgbToHex(oklchToRgb(linkOklch)),
  };
}
