// oxlint-disable effecttsgo/node-builtin-import -- a one-off generator script, not app code.
// Writes the custom glyphs src/ui/Icon.tsx draws as bundled SVGs (from @novnski/icons) and the
// Pierre file icons of its file tree and file links (apps/mobile/scripts/sync-pierre-file-icons.mjs,
// here as vectors), plus chipIcons.ts hashes. Run after one changes:
//   vp run app-icons
import * as NodeCrypto from "node:crypto";
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";
import * as NodeURL from "node:url";

import { renderIconSvg } from "@novnski/icons/svg";
import { SYMBOL_TO_ICON, type SymbolIconRef } from "@novnski/icons/symbols";
import { ACVILA_FILE_ICON_SPRITE as customSprite } from "@novnski/shared/fileTreeIcons";

const mobile = NodePath.join(import.meta.dirname, "../../mobile");

// Custom glyph names previously sourced from @tabler/icons-react-native and BrowserAppIcon.tsx.
const GLYPH_NAMES = [
  "arrow.branch",
  "arrow.triangle.branch",
  "arrow.triangle.merge",
  "arrow.triangle.pull",
  "browser.app",
  "file.diff",
  "git.commit",
  "git.issue",
  "git.pull-request.closed",
  "git.pull-request.draft",
  "robot",
  "user.exclamation",
] as const;

const toSnake = (key: string) =>
  key
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1_$2")
    .toLowerCase();

const assetName = (ref: SymbolIconRef) => `${toSnake(ref.key)}${ref.filled ? "_fill" : ""}`;

/** An object literal from apps/mobile's Pierre icon script, so its colors stay the one source. */
function scriptObject(source: string, name: string): Record<string, string> {
  const literal = source.match(new RegExp(`const ${name} = (\\{[\\s\\S]*?\\n\\});`))?.[1];
  if (literal === undefined) throw new Error(`Could not read ${name} from sync-pierre-file-icons`);
  return new Function(`return ${literal};`)();
}

function spriteSymbol(sprite: string, id: string) {
  const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = sprite.match(new RegExp(`<symbol id="${escaped}"([^>]*)>([\\s\\S]*?)<\\/symbol>`));
  if (match === null) throw new Error(`Missing Pierre icon symbol: ${id}`);
  return { body: match[2]!, viewBox: match[1]!.match(/viewBox="([^"]+)"/)?.[1] ?? "0 0 16 16" };
}

// The colors are fixed, as apps/mobile's rendered PNGs are, so `currentColor` takes the token's.
function fileSvg(symbol: { body: string; viewBox: string }, color: string): string {
  const [, , width, height] = symbol.viewBox.split(" ");
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${symbol.viewBox}" width="${width}" height="${height}">` +
    symbol.body
      .replace(/currentcolor/gi, color)
      .replace(/\s+/g, " ")
      .trim() +
    "</svg>\n"
  );
}

const pierreScript = NodeFS.readFileSync(
  NodePath.join(mobile, "scripts/sync-pierre-file-icons.mjs"),
  "utf8",
);
const colors = scriptObject(pierreScript, "colors");
const customIcons = scriptObject(pierreScript, "customIcons");
const trees: { getBuiltInSpriteSheet: (set: string) => string } = await import(
  NodeURL.pathToFileURL(NodePath.join(mobile, "node_modules/@pierre/trees/dist/index.js")).href
);
const builtInSprite = trees.getBuiltInSpriteSheet("complete");

const directory = NodePath.join(import.meta.dirname, "../src/ui/icons");
const glyphDirectory = NodePath.join(directory, "glyphs");
const filesDirectory = NodePath.join(directory, "files");
// Only regenerate glyphs/ and files/ so sibling dirs (pierre/, pierre-android/) stay intact.
NodeFS.rmSync(glyphDirectory, { recursive: true, force: true });
NodeFS.rmSync(filesDirectory, { recursive: true, force: true });
for (const entry of NodeFS.readdirSync(directory)) {
  if (/^(?:tabler-.+|browser-app)\.svg$/u.test(entry)) {
    NodeFS.rmSync(NodePath.join(directory, entry));
  }
}
NodeFS.mkdirSync(glyphDirectory, { recursive: true });
NodeFS.mkdirSync(filesDirectory, { recursive: true });

const glyphImports: string[] = [];
const glyphEntries: string[] = [];
const writtenGlyphs = new Set<string>();
const symbolLookup: Readonly<Record<string, SymbolIconRef>> = SYMBOL_TO_ICON;
for (const name of [...GLYPH_NAMES].toSorted()) {
  const ref = symbolLookup[name];
  if (ref === undefined) throw new Error(`Missing symbol in @novnski/icons: ${name}`);
  const file = assetName(ref);
  const identifier = `glyph_${file}`;
  if (!writtenGlyphs.has(file)) {
    writtenGlyphs.add(file);
    NodeFS.writeFileSync(
      NodePath.join(glyphDirectory, `${file}.svg`),
      renderIconSvg(ref.key, { size: 24, color: "#000000", filled: ref.filled }),
    );
    glyphImports.push(`import ${identifier} from "./glyphs/${file}.svg";`);
  }
  glyphEntries.push(`  ${JSON.stringify(name)}: ${identifier},`);
}

const fileImports: string[] = [];
const fileEntries: string[] = [];
const builtInTokens = [...builtInSprite.matchAll(/<symbol id="file-tree-builtin-([^"]+)"/g)].map(
  (match) => match[1]!,
);
const tokens = [...new Set([...builtInTokens, ...Object.keys(customIcons)])].toSorted();
for (const token of tokens) {
  const symbol =
    customIcons[token] !== undefined
      ? spriteSymbol(customSprite, customIcons[token])
      : spriteSymbol(builtInSprite, `file-tree-builtin-${token}`);
  NodeFS.writeFileSync(
    NodePath.join(filesDirectory, `${token}.svg`),
    fileSvg(symbol, colors[token] ?? colors.default!),
  );
  fileImports.push(`import file_${token} from "./files/${token}.svg";`);
  fileEntries.push(`  ${token}: file_${token},`);
}

// Nitro UI's bundler files each imported image in the asset catalog under a hash of its bytes
// (nitro-ui-bundler readImageAsset); native views that draw icons themselves load them by it.
const vectorAssetName = (svg: string) =>
  `nitro_image_${NodeCrypto.createHash("sha256").update("svg").update(svg).digest("hex")}`;
const bitmapAssetName = (path: string) => {
  const hash = NodeCrypto.createHash("sha256").update("png");
  const stem = path.replace(/\.png$/u, "");
  for (const scale of [1, 2, 3]) {
    for (const candidate of [`${stem}@${scale}x.png`, ...(scale === 1 ? [path] : [])]) {
      if (!NodeFS.existsSync(candidate)) continue;
      const data = NodeFS.readFileSync(candidate);
      hash.update(`${scale}:${data.length}:`).update(data);
    }
  }
  return `nitro_image_${hash.digest("hex")}`;
};
const fileAssetEntries = tokens.map(
  (token) =>
    `  ${token}: ${JSON.stringify(vectorAssetName(NodeFS.readFileSync(NodePath.join(filesDirectory, `${token}.svg`), "utf8")))},`,
);

// apps/mobile's composer chip icons (contextChipIcons.generated.ts), imported in place.
const chipDirectory = NodePath.join(mobile, "assets/context-chip-icons");
const chipFiles = NodeFS.readdirSync(chipDirectory)
  .filter((file) => file.endsWith(".png") && !/@[23]x\.png$/u.test(file))
  .toSorted();
const chipImports = chipFiles.map(
  (file) =>
    `import chip_${file.replace(/\.png$/u, "").replace(/[^A-Za-z0-9]/g, "_")} from "../../../../mobile/assets/context-chip-icons/${file}";`,
);
const chipEntries = chipFiles.map((file) => {
  const name = file.replace(/\.png$/u, "");
  return `  ${JSON.stringify(name)}: { image: chip_${name.replace(/[^A-Za-z0-9]/g, "_")}, asset: ${JSON.stringify(bitmapAssetName(NodePath.join(chipDirectory, file)))} },`;
});
NodeFS.writeFileSync(
  NodePath.join(directory, "chipIcons.ts"),
  "// Generated by scripts/app-icons.ts.\n" +
    'import type { ImageLoader } from "nitro-ui-renderer/hybrids";\n\n' +
    chipImports.join("\n") +
    "\n\n/** apps/mobile's chip glyphs and provider logos, with the asset name native chips load. */\n" +
    "export const chipIcons: Record<string, { readonly image: ImageLoader; readonly asset: string }> = {\n" +
    chipEntries.join("\n") +
    "\n};\n\n" +
    "/** `fileIcons`' asset names, for native views that draw file icons themselves. */\n" +
    "export const fileIconAssets: Record<string, string> = {\n" +
    fileAssetEntries.join("\n") +
    "\n};\n",
);

NodeFS.writeFileSync(
  NodePath.join(directory, "index.ts"),
  "// Generated by scripts/app-icons.ts.\n" +
    'import type { ImageLoader } from "nitro-ui-renderer/hybrids";\n\n' +
    [...glyphImports, ...fileImports].join("\n") +
    "\n\n/** Monochrome glyphs by the SF Symbol-style names apps/mobile gives them; drawn as a tinted mask. */\n" +
    "export const glyphIcons: Record<string, ImageLoader> = {\n" +
    glyphEntries.join("\n") +
    "\n};\n\n" +
    "/** Pierre file icons in their own colors, by `resolveMarkdownFileIcon` token. */\n" +
    "export const fileIcons: Record<string, ImageLoader> = {\n" +
    fileEntries.join("\n") +
    "\n};\n",
);
console.log(`Wrote ${glyphImports.length} glyphs and ${tokens.length} file icons to ${directory}`);
