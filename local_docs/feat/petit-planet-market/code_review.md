# Code Review Report

- **Branch:** feat/petit-planet-market
- **Review range:** 9fb36ba..198bb34
- **Reviewer model:** deepseek-v4.1-flash-1214
- **Generated at:** 2026-12-25 15:28:21 UTC
- **Final test suite:** 1058/1058 passing (`npm test`, after `npm run build`)

## Summary

This branch delivers the official 米游社 好星友市集 integration for dsh-petit-planet: a default 市集 child tab with the player's own crops/seeds/格连商店 goods, official 菜市/商店 boards, per-tab search, and preview-confirmed whole-board publishing to the official market and the anonymous xbgdtool guest endpoint. It also includes the listed legacy OnlineView search/state/copy fixes. Eight subtasks ran in two parallel batches; the merged branch adds the host market source/auth/service/publish/router wiring, the client API, the new view, and the integration tests.

The final whole-branch review raised **0 P0, 0 P1, and 4 P2** findings. The branch is merge-ready; the four P2 items are hardening/telemetry follow-ups and are recorded below. One operational gate remains as documented in the PRD/ADR: the official Crop/Seed/Goods publish endpoints have not yet been exercised with a real test account, and must be verified before exposing the write feature to ordinary users. That verification requires explicit user authorization because it creates public posts. The merged bundles match their sources byte-for-byte and no task worktrees or branches remain.

## P0 Issues (Critical — Must Fix)

None — no P0 findings raised in the final review.

## P1 Issues (Important — Should Fix)

None — no P1 findings raised in the final review.

## P2 Issues (Minor — Nice to Have)

### P2-1: Client read cache is not account-scoped and is never invalidated

- **Status:** Deferred
- **Severity:** P2
- **File:line:** `src/client/market-api.ts:340`, `:411-475`, `:639`; `src/client/views/MarketView.tsx:73`
- **Description:** The client cache key is op/type/filter/query/offset and has no binding/account identity. The client API is created once per mounted MarketView and `invalidate()` is never called. If the binding changes while the page stays mounted and the new account's read fails, stale fallback can show the previous account's data (including its 星空码), labelled only “可能已过期”.
- **Resolution:** Deferred; multi-account switching is explicitly out of scope in the PRD. Future hardening: scope client cache keys by binding/account identity, or invalidate and clear on re-bind/unmount, with a test.

### P2-2: Whole-call publish transport failure is shown as a plain error, not unknown

- **Status:** Deferred
- **Severity:** P2
- **File:line:** `src/client/views/HaoxingyouMarketView.tsx:1432-1435`; `src/client/views/haoxingyou-format.ts:774-794`; modal `:1016-1070`
- **Description:** Host-side upstream timeouts and malformed 2xx responses are correctly classified as `unknown`, but a lost/truncated browser→host response after the host executed writes is surfaced as a generic error, with no warning that posts may have landed. Closing and re-previewing can then duplicate public posts.
- **Resolution:** Deferred; future hardening: special-case publish transport/incomplete-response failures as “结果未知/可能已提交” with the duplicate-public warning or an explicit may-have-succeeded message, plus a client test.

### P2-3: Official targets stay executable with zero items

- **Status:** Deferred (pre-exposure validation item)
- **Severity:** P2
- **File:line:** `src/host/market-publish.js:431-448`
- **Description:** official-crops/seeds/goods are marked `available: true` unconditionally, even with count 0. With an empty home and no 星空码, preview still offers three selectable available targets, so confirm can enable an empty whole-board publish. If a live official publish replaces the board, this could clear existing listings.
- **Resolution:** Deferred; confirm the intended official empty-board semantics during the required test-account validation, and require `count > 0` for official targets (or otherwise guard empty publishes) before broad exposure. Add a preview/publish test.

### P2-4: Telemetry-only label inaccuracy

- **Status:** Deferred
- **Severity:** P2
- **File:line:** `src/client/views/MarketView.tsx:95-97`
- **Description:** Every old-section change is passed as `source:'planet_code'`, including user clicks on 星海菜市/格连商店 tabs, so `market.tab.select` mislabels nav as planet-code.
- **Resolution:** Deferred; future hardening: use `'nav'` in `handleOldSectionChange` or let `onSectionChange` carry the source, with a test.

## Fix Commits

None — the final whole-branch review was clean on first pass and required no Phase 11 fixes. Earlier per-task review/fix rounds are recorded in `.git/sdd-parallel/progress.md`; their fixes are included in the reviewed range.

## Re-Review Result

The final review was clean on first pass (no P0/P1); no final re-review was run. The four P2 items remain deferred as listed above. The bundle rebuild was verified byte-for-byte, and `npm test` passes 1058/1058 after the rebuild.

## Acknowledged Findings Justification

None — no P0/P1 findings were acknowledged; no P0/P1 findings were raised.

## Pre-Exposure Verification Gate

The official Crop/Seed/Goods publish endpoints are non-public activity APIs and were not called with a real account during implementation or automated tests. Before exposing the write path to ordinary users, verify with a test account: successful publish responses, repeated-publish behavior, auth expiry, and xbgdtool guest-publish actual behavior. Public posting requires explicit user authorization. The official adapter can be disabled per request with `PETIT_PLANET_MARKET_OFFICIAL=0` (alias `DSH_PETIT_PLANET_MARKET_OFFICIAL=0`), which leaves the legacy read-only online routes unaffected.
