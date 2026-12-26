# Brand icons

The three Icon Composer projects are the source of truth for full application icons:

- `dev/app-icon.icon`
- `nightly/app-icon.icon`
- `prod/app-icon.icon`

Each project uses `text.svg` for the Relay mark. Production also uses `text-dark.svg` and `text-mono.svg` for the system appearances. The development and nightly projects keep their own backgrounds. The Nitro iOS client carries a copy of the production artwork under its native badge. The small single-color path used in the app is in `packages/shared/src/acvilaMark.ts`.

Run `vp run icons:export` from the repository root to regenerate the tracked iOS, Linux, Windows, and web assets. The exporter updates the development copies under `apps/web/public` and the production copies in the marketing site, docs, and Acvila plugin. Run `vp run icons:check` to verify that the generated assets and public copies match their sources without changing files.

Exporting requires Icon Composer 2 or newer on macOS. The script selects the newest compatible exporter from Xcode or a standalone Icon Composer installation and pins design generation 26. Set `ICON_COMPOSER_TOOL` to the full path of `Icon Composer.app/Contents/Executables/ictool` to override automatic discovery.

## Mac Dock artwork

The five files under `assets/dock` are editable Dock SVGs. Each contains a 1024 × 1024 transparent canvas, an 824 × 824 tile, a foreground, and separate shadows. Preserve the 100-unit inset when changing the artwork. Icon Composer’s full-bleed output already has a system mask and cannot substitute for an inset Dock image.

`vp run icons:export` also renders these SVGs to `apps/desktop/resources/dock`. The Appearance picker uses the SVGs, and the Electron main process chooses the corresponding PNG. The production Mac bundle uses the light Dock artwork before startup. Keep the release channel artwork distinct.

Do not edit generated PNG or ICO files directly.

## Android launcher artwork

Android masks the central 72dp of a 108dp adaptive canvas, so the Icon Composer exports cannot be
used directly: their rounded-square silhouette gets framed again and the wordmark is cropped. The
Android artwork is instead rendered from the same Icon Composer SVG sources by
`vp run icons:export:android`:

- `android-icon-foreground.png` carries the full-color production mark and is also exported to Nitro’s Android launcher.
- `android-icon-mark.png` carries the monochrome layer used for themed icons and over the development and nightly backgrounds.
- `android-notification-icon.png` uses the compact silhouette as a white notification mask.
- `android-icon-background-dev.png` and `android-icon-background-nightly.png` contain the channel artwork. Production uses a solid background.

Rerun the export after changing a layer SVG.
