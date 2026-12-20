# PetitMaker DSH edition build

This directory builds the DSH edition of the PetitMaker (谷地工坊) editor page from the pinned
upstream release and installs the static assets into
`plugins/dsh-petit-workshop/assets/page/`. The DSH plugin serves those files at
`/petit-workshop/`; the page talks to the host only through `/petit-workshop/api/page/*`.

## Contents

| Path | Purpose |
| --- | --- |
| `patches/dsh-edition.patch` | All upstream changes: the `dsh` web host, capability bits, folded-out UI, model-less operator runner, bridge/map client, help/tour/command gating and the upstream Vitest tests. |
| `build-page.mjs` | Clones/checks out upstream `v2.5.882`, applies patches, builds with `PETIT_WEB_HOST=dsh`, prunes disabled assets, verifies `index.html` and copies into the plugin. |
| `audit-page-assets.mjs` | Scans the installed page for forbidden assets, disabled feature chunks and reachable model/BYOK/live-link/moderation code markers; exits non-zero on findings. |

The upstream source tree is **not** vendored here. `vendor/petitmaker/` holds the licence, notice and
provenance notes only.

## Build

Requirements: Node 22+ (this build used Node 24.22.1), npm, git, network access on the first run
to clone `https://github.com/Stry233/PetitMaker.git`.

```sh
# First time: clone upstream v2.5.882 into /tmp/petit-workshop-build, npm ci, apply patches, build, install.
node tools/petit-workshop/build-page.mjs

# Re-install from an existing patched work tree (verifies the pinned commit, applies no patches):
node tools/petit-workshop/build-page.mjs --reuse

# Fast re-install of the existing dist-dsh (no Vite run):
node tools/petit-workshop/build-page.mjs --reuse --skip-build

# Audit the installed assets (non-zero exit on findings):
node tools/petit-workshop/audit-page-assets.mjs
```

Options: `--work <dir>` (default `/tmp/petit-workshop-build`), `--dest <dir>` (default
`plugins/dsh-petit-workshop/assets/page`), `--reuse`, `--force`, `--skip-build`, `--clone <url>`.

The shared baseline `/tmp/petit-repo` is never modified. The work tree must be at
`v2.5.882` (`b334d02681a93476af30f55582883b2c6470b141`); the script refuses anything else.

## What the DSH edition changes

- **Web host**: `src/platform/build/web-hosts.ts` adds `WebHostId = 'dsh'` with deployment `cn` and
  engine `es2022`; `PETIT_WEB_HOST=dsh` selects it and Vite emits `dist-dsh/`.
- **Capability bits** (`src/platform/build/edition.ts`, UI never checks the host id):
  - off: `SUPPORTS_ASSISTANT`, `SUPPORTS_APP_INSTALL`, `SUPPORTS_SIGN_IN`,
    `SUPPORTS_OUTSIDE_AGENT`, `SUPPORTS_TOUR_REELS`, `SUPPORTS_WORKSHOP_GENERATION`,
    `SUPPORTS_STYLIZE`, `SUPPORTS_PLANET_SCAN`, `SUPPORTS_SHARE`, `SUPPORTS_TOUR`,
    `SUPPORTS_IMAGE_MODERATION`, and the derived picture/letter/video import bits;
  - on: `SUPPORTS_WORKSHOP_BRIDGE`, `SUPPORTS_WORKERS`, `SUPPORTS_JSON_FILES`,
    `SUPPORTS_DOWNLOADS`, editing core, catalog/models, SaveFile v3 + migrations, local text check,
    skills, all languages.
- **Folded UI**: Help pages/sections (`needs`), settings/commands (`offeredInEdition`), the generate
  mode, AssistantBlock/DockedAssistant/Tour/GenerateShelf/Stylize/BlueprintShare/PlanetImport
  windows, help previews and edition-help surfaces are gated or aliased to null stubs. Build-time
  aliases (`DSH_ALIASES` in `vite.config.ts`) match any relative prefix (including bare `./`)
  and replace model-only modules (`providers/connect`, `model-catalog`, `reasoning`, `sign-in`,
  `connection-store`, `credential-store`, `runner-host`, `live-link`), `platform/device/app-install`
  and `install-check` (PWA install code), moderation/OCR/stylize/planet-scan/tour warm facts,
  `editor/review/edition-review` (no automatic export review, no live map check), `providers-list`,
  and the `io/storage/autosave` map store with the bridge adapter. `web-host-build.mts` removes the
  stale web `Content-Security-Policy` meta tag from the DSH `index.html`; the host's CSP header is
  authoritative.
- **Model-less operator runner** (`src/dsh/operator.ts`): `createRunner` with a dummy
  `providerId: 'custom'`, empty key/model and `oversight: 'yolo'`; only `runner.outside('dsh')` is
  used. The seat's `ToolHost` is the bridge target. `makeWorkshopDeps` replicates the assistant's
  tool deps without connection state or app actions and adds `toolFilter: isEditingTool`, so the
  offered tools are the editing subset only (no `list_app_actions`, `run_app_action`, `ask_user`,
  `delegate_task`, `update_plan`, `suggest_reply`). `run_script` keeps its 20 s page limit,
  validation/auto-rollback and source records. `modelSeat()`/`buildAdapter()` are never called.
- **Bridge client** (`src/dsh/bridge.ts`, `page-client.ts`, `workshop.ts`): parses `session`/`token`
  from the URL, connects with `pageVersion: '0.1.0'` and `protocol: 1`, long-polls, runs
  `run_script` through the operator host, answers `guide` sections (`script`, `rules`, `traits`,
  `catalog`, `skills`, `tools`, `capabilities`), posts results, heartbeats by polling, and
  disconnects with `keepalive` on `pagehide`. It never starts live-link, MCP or pairing and makes no
  model/catalog request. A `bad_token` reload posts `petit-workshop:need-entry` to the parent.
  Cleanup fully tears down the instance (poll abort, retry timer, `pagehide` listener, operator
  seat, best-effort disconnect) and clears the active slot, so a remount or React StrictMode's
  start-cleanup-start connects again. A `persisted` `pageshow` after bfcache restores the bridge
  and reconnects; poll-loop and per-call failures are caught and logged instead of becoming
  unhandled rejections. `run_script` passes an abort signal into `host.call`, clears its 25 s guard
  timer, and waits for a timed-out host call to settle before taking another call; `/result` 404
  `unknown_call` is logged explicitly.
- **Map storage** (`src/dsh/map-autosave.ts`, `map-store.ts`): all SaveFile load/save goes through
  `GET/POST /petit-workshop/api/page/map` with `expectedRevision`. Conflict/too-large/invalid
  responses show a visible notice with a refresh button, halt saving and keep the old map; 401/403
  show the invalid-connection notice and 500 shows a store-failure notice (both halt), while status
  0 stays a retryable network fault; there is no localStorage map fallback. A newer edit arriving
  during a slow in-flight save is rescheduled from the newest state (never the stale snapshot).
  A corrupt map (`422 corrupt`, with `backupAvailable`) shows a notice that the original file is
  preserved: when `map.prev.json` is usable the notice offers「恢复上一版」(`POST
  /api/page/map/restore`, which keeps the corrupt file as `map.save.corrupt-*.json` before
  restoring the backup and then re-arms autosave via a fresh load); without a backup the notice
  explains how to place a backup as `petit_workshop/map.save.json` and refresh, and never deletes
  the corrupt file. `readRestorableAutosave()` returns `null`. JSON import confirms replacement
  (existing flow) and the resulting map change is saved as the next revision; JSON export stays a
  local download.
- **Logging** (`src/dsh/log.ts`): `[petit-workshop] event=<event> k=v` lines, off by default; enable
  with `localStorage['petit-workshop:log'] = '1'` or `globalThis.__PETIT_WORKSHOP_LOG__ = true`.
  Tokens, map documents and script source are never logged (lengths/ids only). The flag is read
  through `platform/storage/prefs.ts` (`workshopLogStored`) so web storage is reached only there.
  Events cover edition boot, disabled surfaces, operator mount, connect/need-entry/poll/complete/
  disconnect, guide sections, and map load/save/conflict.
- **Tests** (`src/__tests__/dsh/`, `src/__tests__/platform/build/dsh-edition.test.ts`): capability
  bits, help/command folding, no assistant UI, stub isolation (no model catalog/adapter/live-link),
  operator seat + editing tool subset, `run_script` execution with a fake map and DSH provenance,
  guide resources/capabilities, map adapter through the bridge with expectedRevision/conflict/
  oversize/no localStorage/401/500 halt and the slow-save lost-edit regression, corrupt-map
  backup recovery (restore button, notice, autosave re-arm) with and without a backup, bridge
  start-cleanup-start/StrictMode remount/poll abort/timed-out `run_script`/bfcache `pageshow`
  reconnect, and the DSH edition-review policy.

## Pruning and sizes

`build-page.mjs` removes `dist-dsh/moderation/` (nsfw weights + tesseract/OCR data), `asset-sizes.json`
and any source maps. The installed page is **361 files / 79.8 MB** (83,661,772 bytes), down from
the upstream 160 MB baseline; the largest remaining files are the furniture/decoration/utility/greenery/
outdoor model chunks and the 3D scene worker. Required languages, models, 3D and wasm stay.

## Asset audit

`audit-page-assets.mjs` follows references from `index.html` and reports reachable files, then checks
for forbidden directories/extensions/names (`moderation/`, `.onnx`, `.mp4`, `.webm`, `.traineddata`,
`nsfw`/`tesseract`/`ort-`), non-stub disabled feature chunks and forbidden code markers
(`ensureModelCatalog`, `MODEL_CATALOG_URL`, `buildAdapter(`, `preloadAdapter`, `createRunnerHost`,
`startLiveLink`, `outsideLink`, `createCredentialStore`, `reviewMap`, `mapCheckWarmUrls`,
`neuralWarmUrls`, `AssistantBlock`, `DockedAssistant`, `DockHandle`, `dock-handle`,
`BlueprintShareWindow`, `GenerateShelf`, `GenerateCards`, `TourDeck`, `TourReel`,
`beforeinstallprompt`, `appinstalled`, `petitInstallOffer`, `watchInstallOffer`) and that
`index.html` carries no `Content-Security-Policy` meta (the host header is authoritative) and no
`install-offer.js`. Locale dictionaries and third-party licence text still mention some folded
features by name; those are not UI entries and are not flagged. Last run:
`files: 361 reachable: 361 (79.8 MB) unreachable: 0 findings: 0 — OK`.

## Upstream tests (evidence)

Run in the patched `/tmp/petit-workshop-build` with Node 24.22.1:

- `PETIT_WEB_HOST=dsh npx tsc -p tsconfig.json --noEmit` — passes.
- `npx vitest run --project 'unit-*' src/__tests__/dsh src/__tests__/platform/build/dsh-edition.test.ts src/__tests__/platform/build/lite-hosts.test.ts src/__tests__/platform/build/web-hosts.test.ts src/__tests__/platform/storage/prefs.test.ts` — **8 files, 48 tests passed** (23 new DSH tests in 5 files: edition 6, operator 3, map-autosave 7, bridge 4, map-store 3; plus existing lite-hosts 9, web-hosts 3 and prefs 13).
- Full `npx vitest run --project 'unit-*'` (run before the review fixes) — 692 files: 683 passed, 9 failed; 11383 tests: 11364 passed, 19 failed. The 8 non-DSH failing files reproduce the same locale/English-vs-Chinese and changelog failures on clean `v2.5.882`; the 9th (`prefs.test.ts`, caused by `dsh/log.ts` reaching `localStorage` directly) was fixed via `prefs.ts#workshopLogStored` and now passes.
