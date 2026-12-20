# PetitMaker upstream provenance

- **Project**: PetitMaker (谷地工坊) — an unofficial fan-made map editor for the game.
- **Repository**: https://github.com/Stry233/PetitMaker
- **Pinned release**: tag `v2.5.882`, commit `b334d02681a93476af30f55582883b2c6470b141`
  (the same tree as `v2.5.882`; `build-page.mjs` refuses any other commit).
- **Licence**: Functional Source License, Version 1.1, ALv2 Future License (FSL-1.1-ALv2).
  See [LICENSE](LICENSE) and [NOTICE](NOTICE), copied verbatim from the release.
  Each version converts to the Apache License, Version 2.0 on the second anniversary of the date
  it is made available; versions up to and including v2.0.916 are already Apache-2.0. The FSL
  grants use, modification and redistribution only for Permitted Purposes and forbids **Competing
  Use** (offering a competing product or service). The PetitMaker name, logo and original art are
  not licensed under these terms (`docs/ASSET_LICENSES.md` upstream). Third-party components keep
  their own licences (`docs/THIRD_PARTY_NOTICES.md` upstream).

## What is vendored here

Only this provenance note, `LICENSE` and `NOTICE`. The upstream source tree is not committed. The
built page assets live under `plugins/dsh-petit-workshop/assets/page/` and are produced from the
pinned release by `tools/petit-workshop/build-page.mjs`.

## Local changes (DSH edition)

All changes are in `tools/petit-workshop/patches/dsh-edition.patch` (66 files: 21 modified,
45 added). They are limited to the web build/edition layer and the page:

- `src/platform/build/web-hosts.ts`: add `WebHostId = 'dsh'` (deployment `cn`, engine `es2022`).
- `src/platform/build/edition.ts`: DSH capability bits (`SUPPORTS_WORKSHOP_BRIDGE` on; assistant,
  app install, sign-in, outside agent, tour, generation, stylize, planet scan, share, image
  moderation and derived picture/letter/video bits off).
- `src/dsh/**`: bridge client (`page-client`, `bridge`, `workshop`), map storage adapter
  (`map-autosave`, `map-store`), model-less operator runner (`operator`), notices, logging,
  folded `edition-surfaces`/`agent-boot`/help-edition/windows, and stubs for model-only,
  moderation, stylize, planet-scan, tour, app-install/install-check and live-link modules, plus
  the DSH edition-review policy (`automaticExportReview = false`, `liveMapCheck = null`).
- `vite.config.ts`: `DSH_ALIASES` for the `dsh` web host only, and
  `dropConsole: WEB_HOST?.id !== 'dsh'` so the DSH production bundle keeps the gated
  `console.info` workshop page logger (`dropDebugger` and the rest of the minify settings are
  unchanged).
- Folded UI: `EditorRoot` mounts the bridge; `ModeRow`, `frame`, `ShareWindow`, command table,
  Help pages, greetings/tour offer, autosave facts; tool filter hook in `agent/tools`; the DSH
  `index.html` omits the web CSP meta tag (`web-host-build.mts`, host header authoritative).
- Tests: `src/__tests__/dsh/{operator,map-autosave,bridge,map-store}.test.ts` and
  `src/__tests__/platform/build/dsh-edition.test.ts` (23 tests: edition 6, operator 3,
  map-autosave 7, bridge 4, map-store 3); `lite-hosts.test.ts` updated for the new capability
  bits; `web-hosts.test.ts` unchanged.

No upstream core editing logic, save format, migrations, catalog or model data were changed.

## Syncing to a newer upstream release

1. Check the upstream changelog/licence for the new tag; update `TAG` and `COMMIT` in
   `tools/petit-workshop/build-page.mjs` (and this file).
2. In a fresh checkout of the new tag, re-apply `patches/dsh-edition.patch` (`git apply
   --3way`), resolve conflicts in the touched files, and check that `src/dsh/**` still compiles
   against the new internal APIs (runner/tool host, edition surfaces, autosave, help catalog).
3. Re-run `PETIT_WEB_HOST=dsh npx tsc -p tsconfig.json --noEmit`, the DSH Vitest files, and the
   full unit suite.
4. Regenerate the patch from the new base (`git diff <tag>`) into `patches/dsh-edition.patch`,
   run `node tools/petit-workshop/build-page.mjs` and
   `node tools/petit-workshop/audit-page-assets.mjs`, then commit the rebuilt page assets.
5. If upstream changed `pageVersion` expectations, update `PAGE_VERSION` in
   `src/dsh/bridge.ts` and the plugin version together (currently `0.1.0` / protocol `1`).
