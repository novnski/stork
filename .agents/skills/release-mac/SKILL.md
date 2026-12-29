---
name: release-mac
description: Pack a signed personal Apple Silicon Mac update for Acvila with `vp run release:mac` and publish it as a GitHub Release on `novnski/stork` so the installed app updates in place. Use when asked to cut, pack, ship, push, or trigger a release or Mac desktop update; do not use for routine code changes or to overwrite `/Applications/Acvila.app` locally.
---

# Release Acvila for Apple Silicon

Pack a signed personal Mac update locally and publish it to GitHub Releases on `novnski/stork` so the running desktop app downloads, verifies, and stages it without interrupting active sessions. See [03_release.md](../../../docs/operations/03_release.md) for the broader release runbook.

## Boundaries

- **Only release when asked.** Do not run this skill, pack desktop builds, or push releases as part of normal feature or bug-fix requests.
- **Never replace `/Applications/Acvila.app` locally** unless the user explicitly asks to overwrite the installed bundle. Ordinary updates ship through GitHub Releases so macOS keeps the existing bundle path, signing identity, and TCC permissions intact.
- **Do not use GitHub Actions for `novnski/stork` releases.** `.github/workflows/release.yml` is gated to `novnski/acvila` and skips all jobs on `novnski/stork`. Never push a bare `vX.Y.Z` tag or dispatch `release.yml` expecting CI to build a personal Mac release. (Upstream `novnski/acvila` CI releases follow [03_release.md](../../../docs/operations/03_release.md#publishing-to-github).)

## 1. Preflight

Confirm the checkout, environment, and changes before building:

1. **Clean, pushed checkout.** `vp run release:mac` packages the current working tree, including uncommitted edits. Check `git status`, `git branch --show-current`, and `git remote get-url origin`. Ensure all intended changes are committed and pushed to `origin` (normally `main`) and the working tree is clean so the tagged commit matches the packaged app. Ask the user before shipping from a dirty tree or non-`main` branch. Capture the commit:
   ```sh
   COMMIT_SHA=$(git rev-parse HEAD)
   ```
2. **Checks passed.** Confirm `vp run check:changed` passed on the changes being shipped. Also run `vp run release:smoke` if release scripts, manifests, or packaging config changed.
3. **Host, signing identity, and GitHub CLI.** Confirm:
   - Apple Silicon macOS (`uname -sm` prints `Darwin arm64`).
   - `/Applications/Acvila.app` exists (or legacy `/Applications/Acvila (Beta).app` during the one-time rename transition, or note the custom path for `--installed`) and its `Apple Development` certificate is still valid in Keychain (`security find-identity -v -p codesigning`).
   - `gh auth status` succeeds with write access to `novnski/stork`.
4. **Inspect the previous release and diff.**
   ```sh
   gh release view -R novnski/stork --json tagName,targetCommitish,name
   git log <prev-tag>..HEAD --oneline
   ```
   Confirm there are changes to ship and gather the facts for the release notes.

## 2. Draft release notes

Prepare two user-facing summaries before running the packager:

- **Sidebar `--notes` (embedded in `latest-mac.yml`).** 1–4 short, plain sentences summarizing what changed for the user. Never omit `--notes`; leaving it empty hides the summary in the sidebar update card. Keep lines concise (the desktop parser displays up to 8 items of 220 characters each and strips markdown).
- **GitHub Release title and body.**
  - Title: `Acvila X.Y.Z · <Short summary>` — always include the exact `X.Y.Z` version so [releaseNotes.ts](../../../apps/desktop/src/updates/releaseNotes.ts) keeps notes paired with the offered version if the Atom feed is read.
  - Body: start with `## Acvila for Apple Silicon`, list concise user-facing bullets for the changes since `<prev-tag>`, include any setup caveats, and close with a short install note (click the sidebar download button, then restart or quit normally once macOS verifies the update; signed with Apple Development, not notarized, requires a compatible signing identity).

## 3. Pack and verify the update

Run from the clean checkout at `$COMMIT_SHA` (prefix with `PATH="$PWD/node_modules/.bin:$PATH"` if `vp` is not on `PATH`):

```sh
vp run release:mac --notes "<concise sidebar summary>"
```

Pass `--installed "<path>"` only if the app is not at `/Applications/Acvila.app` (or legacy `/Applications/Acvila (Beta).app`, which the script falls back to automatically during the one-time rename transition).

What [release-personal-mac.ts](../../../scripts/release-personal-mac.ts) handles automatically:

- Resolves the installed bundle at `/Applications/Acvila.app`, automatically falling back to `/Applications/Acvila (Beta).app` if the legacy bundle is still installed.
- Computes `X.Y.(Z+1)` from the highest stable semver across the installed app, `$ACVILA_HOME/updates/mac-arm64/latest-mac.yml`, `apps/desktop/package.json`, and `novnski/stork`'s latest GitHub Release (without modifying `package.json` or creating a git commit).
- Rebuilds server, web, and desktop cleanly (with `ACVILA_DESKTOP_UPDATE_REPOSITORY=novnski/stork`), embeds `Contents/Resources/app-update.yml` pointing at `novnski/stork` (`acvila-personal-updater`), signs with the installed app's Apple Development identity, archives with `ditto -c -k --keepParent`, re-extracts with `ditto -x -k`, and re-verifies `codesign --verify --strict --deep` against the installed app's designated requirement.
- Atomically writes `Acvila-<version>-arm64.zip` and `latest-mac.yml` to `$ACVILA_HOME/updates/mac-arm64` (default `~/.acvila/updates/mac-arm64`).

Note the printed `VERSION` and output directory (`OUT_DIR`). Inspect `latest-mac.yml` to confirm `version`, `path`, `size`, `releaseName`, and `releaseNotes` match the generated ZIP. **Never edit `latest-mac.yml` or re-zip the archive**—both files must be uploaded unchanged.

## 4. Upload as a draft, verify, then publish

Always create a **draft** release first so running apps never see a published release while the ~235 MiB ZIP is still uploading.

1. Confirm `$COMMIT_SHA` is pushed to `origin`, then create the draft with both generated files attached:
   ```sh
   gh release create "v${VERSION}" \
     -R novnski/stork \
     --draft \
     --target "$COMMIT_SHA" \
     --title "Acvila ${VERSION} · <Short summary>" \
     --notes-file - \
     "${OUT_DIR}/Acvila-${VERSION}-arm64.zip" \
     "${OUT_DIR}/latest-mac.yml" <<'EOF'
   ## Acvila for Apple Silicon
   ...
   EOF
   ```
2. Verify the draft has both assets and the expected target commit and byte size:
   ```sh
   gh release view "v${VERSION}" -R novnski/stork \
     --json tagName,name,isDraft,isPrerelease,targetCommitish,assets
   ```
   Confirm `isDraft` is `true`, `isPrerelease` is `false`, `targetCommitish` equals `$COMMIT_SHA`, `latest-mac.yml` is present, and `Acvila-${VERSION}-arm64.zip`'s byte size matches `size` in `latest-mac.yml`.
3. Publish the draft as the latest stable release (GitHub atomically creates tag `v${VERSION}` at `$COMMIT_SHA`):
   ```sh
   gh release edit "v${VERSION}" -R novnski/stork --draft=false --latest
   ```
4. Verify the live feed and fetch the new tag locally:
   ```sh
   gh api repos/novnski/stork/releases/latest \
     --jq '{tag: .tag_name, name: .name, draft: .draft, prerelease: .prerelease, assets: [.assets[] | {name, size}]}'
   git fetch --tags origin
   ```
   Confirm `.tag == "v${VERSION}"`, `.draft == false`, `.prerelease == false`, and both assets are present.

## 5. Hand back to the user

Report the release URL, tag (`v${VERSION}`), and commit SHA. Do not quit, restart, or modify the running `/Applications/Acvila.app` (or `/Applications/Acvila (Beta).app`).

Remind the user how to install: Acvila checks GitHub on launch, after waking, and hourly (or on manual check). Click the sidebar update button to download; once macOS finishes verifying and staging it, click the button again to restart and install, or quit normally to install on exit. If updating from legacy `/Applications/Acvila (Beta).app`, Squirrel.Mac renames the bundle to `/Applications/Acvila.app`—note that the user may need to open `/Applications/Acvila.app` once manually and re-pin it to the Dock.

## Explicit local app replacement (only when requested)

Only replace `/Applications/Acvila.app` locally if the user explicitly asks (for example, first-time bootstrap onto the GitHub updater or after rotating a signing certificate):

- Do not overwrite `/Applications/Acvila.app` while Acvila is running—coordinate quitting the app first, especially if this agent session is hosted inside it.
- Preserve the bundle path (`/Applications/Acvila.app`) and Apple Development signing identity (`ACVILA_DESKTOP_LOCAL_IDENTITY`) so macOS keeps privacy permissions.
- Extract the verified ZIP from `vp run release:mac` with `ditto -x -k` (never `unzip`), or build a local signed bundle per [00_development.md](../../../docs/operations/00_development.md#desktop-artifacts).

## Troubleshooting

- **Missing or expired signing identity:** Check `security find-identity -v -p codesigning` and `codesign -dvv "/Applications/Acvila.app"` (or `"/Applications/Acvila (Beta).app"` before the rename). Restore a matching Apple Development certificate before releasing again.
- **Stale `.release-lock`:** If a previous `release:mac` run was killed mid-flight, verify no `release-personal-mac.ts` process is running, then remove `$ACVILA_HOME/updates/mac-arm64/.release-lock`.
- **Interrupted upload on a draft:** Re-upload with `gh release upload "v${VERSION}" -R novnski/stork --clobber ...` or delete the draft (`gh release delete "v${VERSION}" -R novnski/stork --yes`) before retrying. Once a release is published, cut the next patch version instead of rewriting the published tag.
- **Non-semver latest tag:** `release-personal-mac.ts` requires plain `X.Y.Z` on the latest GitHub Release; never mark a prerelease or non-semver tag as Latest.
