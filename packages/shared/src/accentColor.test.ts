import { describe, expect, it } from "vite-plus/test";

import {
  ACCENT_COLOR_PRESETS,
  accentContrastRatio,
  deriveAccentPalette,
  normalizeAccentColor,
} from "./accentColor.ts";

describe("accentColor", () => {
  it("normalizes valid 6-digit hex colors and rejects invalid values", () => {
    expect(normalizeAccentColor(" #7C3AED ")).toBe("#7c3aed");
    expect(normalizeAccentColor("#2563eb")).toBe("#2563eb");
    expect(normalizeAccentColor("#fff")).toBeNull();
    expect(normalizeAccentColor("purple")).toBeNull();
    expect(normalizeAccentColor("#7c3aedff")).toBeNull();
    expect(normalizeAccentColor(null)).toBeNull();
    expect(normalizeAccentColor(undefined)).toBeNull();
    expect(deriveAccentPalette("invalid", "dark")).toBeNull();
  });

  it("maintains WCAG contrast floors across all presets and canvases", () => {
    const canvases = [
      { appearance: "dark" as const, hex: "#212124" },
      { appearance: "dark" as const, hex: "#000000" },
      { appearance: "light" as const, hex: "#fcfcfc" },
    ];
    for (const preset of ACCENT_COLOR_PRESETS) {
      for (const canvas of canvases) {
        const palette = deriveAccentPalette(preset.hex, canvas.appearance, canvas.hex)!;
        expect(palette).not.toBeNull();
        expect(accentContrastRatio(palette.primary, canvas.hex)).toBeGreaterThanOrEqual(
          canvas.appearance === "dark" ? 3.15 : 3.45,
        );
        expect(
          accentContrastRatio(palette.primary, palette.primaryForeground),
        ).toBeGreaterThanOrEqual(4.5);
        expect(
          accentContrastRatio(palette.messageSurface, palette.messageForeground),
        ).toBeGreaterThanOrEqual(canvas.appearance === "dark" ? 6.4 : 5.1);
        expect(accentContrastRatio(palette.linkForeground, canvas.hex)).toBeGreaterThanOrEqual(5.1);
      }
    }
  });

  it("handles extreme bright yellow and near-black accents gracefully", () => {
    for (const hex of ["#fef08a", "#0f172a"]) {
      const dark = deriveAccentPalette(hex, "dark", "#212124")!;
      expect(accentContrastRatio(dark.primary, "#212124")).toBeGreaterThanOrEqual(3.15);
      expect(
        accentContrastRatio(dark.messageSurface, dark.messageForeground),
      ).toBeGreaterThanOrEqual(6.4);
      expect(accentContrastRatio(dark.linkForeground, "#212124")).toBeGreaterThanOrEqual(5.1);

      const light = deriveAccentPalette(hex, "light", "#fcfcfc")!;
      expect(accentContrastRatio(light.primary, "#fcfcfc")).toBeGreaterThanOrEqual(3.45);
      expect(
        accentContrastRatio(light.messageSurface, light.messageForeground),
      ).toBeGreaterThanOrEqual(5.1);
      expect(accentContrastRatio(light.linkForeground, "#fcfcfc")).toBeGreaterThanOrEqual(5.1);
    }
  });
});
