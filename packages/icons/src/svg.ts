import { ICONS, type AcvilaIconKey } from "./data.ts";
import type { AcvilaIconPath } from "./types.ts";

export interface RenderIconSvgOptions {
  readonly size?: number;
  readonly color?: string;
  readonly filled?: boolean;
}

function resolvePaths(key: AcvilaIconKey, filled?: boolean): ReadonlyArray<AcvilaIconPath> {
  const def = ICONS[key];
  return filled && "filledPaths" in def && def.filledPaths ? def.filledPaths : def.paths;
}

export function renderIconSvg(key: AcvilaIconKey, options: RenderIconSvgOptions = {}): string {
  const size = options.size ?? 20;
  const color = options.color ?? "currentColor";
  const paths = resolvePaths(key, options.filled);
  const body = paths
    .map((p) => {
      const attrs: Array<string> = [`d="${p.d}"`];
      if (p.fill === "none") {
        attrs.push('fill="none"');
      } else {
        attrs.push(`fill="${color}"`);
      }
      if (p.stroke === "currentColor") {
        attrs.push(`stroke="${color}"`);
        attrs.push(`stroke-width="${p.strokeWidth ?? 1.33}"`);
        if (p.strokeLinecap) attrs.push(`stroke-linecap="${p.strokeLinecap}"`);
        if (p.strokeLinejoin) attrs.push(`stroke-linejoin="${p.strokeLinejoin}"`);
      }
      if (p.fillRule) attrs.push(`fill-rule="${p.fillRule}"`);
      if (p.clipRule) attrs.push(`clip-rule="${p.clipRule}"`);
      if (p.opacity !== undefined) attrs.push(`opacity="${p.opacity}"`);
      return `<path ${attrs.join(" ")}/>`;
    })
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 20 20" fill="none">${body}</svg>\n`;
}

export interface RenderAndroidDrawableOptions {
  readonly size?: number;
  readonly filled?: boolean;
  readonly tint?: string;
}

export function renderAndroidVectorDrawable(
  key: AcvilaIconKey,
  options: RenderAndroidDrawableOptions = {},
): string {
  const size = options.size ?? 24;
  const tint = options.tint ?? "#FFFFFFFF";
  const paths = resolvePaths(key, options.filled);
  const pathTags = paths
    .map((p) => {
      const attrs: Array<string> = [`android:pathData="${p.d}"`];
      if (p.fill !== "none") {
        attrs.push(`android:fillColor="${tint}"`);
        if (p.fillRule === "evenodd") attrs.push('android:fillType="evenOdd"');
        if (p.opacity !== undefined) attrs.push(`android:fillAlpha="${p.opacity}"`);
      }
      if (p.stroke === "currentColor") {
        attrs.push(`android:strokeColor="${tint}"`);
        attrs.push(`android:strokeWidth="${p.strokeWidth ?? 1.33}"`);
        if (p.strokeLinecap) attrs.push(`android:strokeLineCap="${p.strokeLinecap}"`);
        if (p.strokeLinejoin) attrs.push(`android:strokeLineJoin="${p.strokeLinejoin}"`);
        if (p.opacity !== undefined) attrs.push(`android:strokeAlpha="${p.opacity}"`);
      }
      return `  <path ${attrs.join(" ")} />`;
    })
    .join("\n");
  return (
    `<vector xmlns:android="http://schemas.android.com/apk/res/android"\n` +
    `  android:width="${size}dp"\n` +
    `  android:height="${size}dp"\n` +
    `  android:viewportWidth="20"\n` +
    `  android:viewportHeight="20">\n` +
    `${pathTags}\n` +
    `</vector>\n`
  );
}
