# Code Review Report

- **Branch:** feat/petit-planet
- **Review range:** `501bdf6644ba55456d6c55f6ada3e3e70434d100..857820d145faee6346a7f8065add1382617059fb`
- **Reviewer model:** deepseek-v4.1-flash-1214
- **Generated at:** 2026-12-20 12:06:25 UTC
- **Final test suite:** `npm test` 735/735 pass; `npm run test:workshop` 143/143 pass; plugin tests 78/78 pass; asset audit 361 files / 361 reachable / 0 findings; `npm run build` and page `tsc` pass.

## Summary

该分支把谷地工坊（开源 PetitMaker v2.5.882）接入 DSH：新增 host-only 插件 `dsh-petit-workshop`，提供同源桥、会话令牌与单活动页面租约、宿主侧地图存储、两个 plain-object 工具（`planet_workshop_run_script`、`planet_workshop_guide`）；vendored 页面新增 DSH web edition（去掉内置助手/BYOK/模型目录/密钥/sign-in/PWA/live-link/MCP，保留 `src/agent` 执行层与 outside seat）；现有 `dsh-petit-planet` 客户端新增第五个「工坊」内层 tab、自动拉起、提示条与谷地助理 instructions。

共 4 个子任务、2 个批次。最终整分支评审覆盖 410 个文件（41/41 可评审代码与测试逐行审阅；8/8 文档、patch、vendor 手读；361 个生成页面资源经 audit 校验；4 个生成 bundle 经字节一致重建测试覆盖），提出 2 个 P0、1 个 P1、8 个 P2。全部 P0/P1 与 8 个 P2 已修复（`dec7e35`）。第一次复审又发现 P1-1 部分未解决并新增 1 个连接耗尽 P1，修复于 `857820d` 后第二次复审 **APPROVED**。整体结论：**通过（所有 P0/P1 已 Resolved，无 Acknowledged 项）**。

## P0 Issues (Critical — Must Fix)

### P0-1: Focus 请求携带 active lease token，无 live iframe 的面板会用该 URL 重载并替换租约，杀死在途工具调用

- **Status:** Resolved
- **Severity:** P0
- **File:line:** `plugins/dsh-petit-workshop/src/host/bridge.js:668`（原 `ensureOpen`）、`src/client/workshop-pane.tsx:156-181`（原 focus 分支）、`src/client/workshop-state.ts`（原 `mergeActiveRequest`）
- **Description:** 同一会话已有 lease 时，host 的 `focus` 请求带 `url: pageUrl(sessionId, lease.token)` 与 active token；`pageConnect` 只接受 `issued` token，第二窗口/remount 的无 live iframe 面板会把它当 `src` 重载，触发 401 → need-entry → 新 token connect → host `releaseLease('replaced')`，在途调用以 `工坊页面已关闭，请重新打开后重试。` 失败，真实页面收到 401 `lease_lost`。
- **Resolution:** `dec7e35`：host `focus` 改发空 payload `{}`，`takePendingClientRequest` 仅在确有值时携带 `url`/`token`；`mergeActiveRequest` 不再把旧 URL/token 合并进无 URL 的 focus；`workshop-pane.tsx` 对无 live iframe 的 focus 进入 `in_use` 阶段并显示同一会话占用文案（`WORKSHOP_SAME_SESSION_IN_USE_TEXT`），绝不 `setSrc`/`loadEntry` 抢租约，断开后可恢复；live-frame focus 保持 ready。回归测试见 `plugins/dsh-petit-workshop/test/bridge.test.mjs:194-207,248-274`、`test/workshop-panel.test.mjs:496-573`、`test/workshop-autoopen.test.mjs`。
- **Re-review:** `final-re-review.md` 判 Resolved（证据 `bridge.js:139-162,668-678`；`workshop-state.ts:140-145`；`workshop-pane.tsx:161-179,289-305`）。

### P0-2: 地图损坏后缺少恢复路径，PRD 故事 45/47/48 与验收「地图损坏时保留原文件并提示导入备份」未满足

- **Status:** Resolved
- **Severity:** P0
- **File:line:** `tools/petit-workshop/patches/dsh-edition.patch:1377-1378,1384-1387,1166,1192,1204,1323`（页面）、`plugins/dsh-petit-workshop/src/host/map-store.js:146-148`（host save）
- **Description:** 损坏地图加载后只显示「地图加载失败，当前编辑不会保存。请刷新页面重试。」，没有备份或导入提示；autosave 永不 arm（`ready=false`）；host save 把 corrupt 读成 `write_failed` 500；没有恢复 `map.prev.json` 或移走 corrupt 文件的 API/UI，用户只能手工删除文件。
- **Resolution:** `dec7e35`：`map-store.js` 新增 `backupAvailable`/`restoreBackup`；恢复前把 corrupt 原文件以 `COPYFILE_EXCL` 复制为 `map.save.corrupt-<stamp>-<pid>-<counter>.json`（绝不覆盖/删除），再原子恢复 `map.prev.json`；缺/坏备份抛 `no_backup`。`routes.js` 的 corrupt GET 返回 422 `{error:'corrupt', backupAvailable}`，新增认证 `POST /api/page/map/restore`（404 `no_backup`）。页面 patch 在 corrupt/解析失败时显示「恢复上一版」入口（有备份时）并重新加载地图、re-arm autosave；无备份时给出指向 `petit_workshop/map.save.json` 的明确提示并保留原文件。测试见 `plugins/dsh-petit-workshop/test/map-store.test.mjs`、`test/routes.test.mjs`、页面 `src/__tests__/dsh/map-store.test.ts`、`test/workshop-integration.test.mjs`。
- **Re-review:** `final-re-review.md` 判 Resolved（证据 `map-store.js:63-90,128-152,221-227,237-295`；`routes.js:229-251,253-276`；页面 patch `:451-535,:1559-1654`）。

## P1 Issues (Important — Should Fix)

### P1-1: 后台会话的工具调用无法自动打开工坊（单会话 poller 超时；后续修复的 openTabIn 顺序问题）

- **Status:** Resolved
- **Severity:** P1
- **File:line:** 原 `src/client/index.tsx:69-112,257-272`、`src/client/workshop-state.ts:234-345`；最终修复 `src/client/workshop-state.ts:677-734,549-657,395-405`
- **Description:** 客户端 poller 只轮询当前主视图会话；后台会话 B 的 `open` 请求被 host 排队但无人消费，30s 后以「工坊页面未打开或未就绪，请重试」失败。第一轮修复（`dec7e35`）增加了每会话 poll loop 与 `openSession`，但复审发现 `openTabIn(B)` 先于 `openSession(B)` 调用；DSH 对未 adopted 的会话 `openTabIn` 是 no-op（`ui-sidebar-right/src/client/service.ts:427-435,450-454,903-904`），B 自加载后从未渲染时仍会超时。
- **Resolution:** `857820d`：后台请求先动态 `openSession(B)`，成功后才发布目标 poll state 与 `publishPendingWorkshopRequest`（只写 pending，避免 A 面板卸载丢请求），随后用 `tabsIn`/`mounted` 观测 adoption 并有界重试 `openTabIn`（100ms × 20，已存在则不重复建 tab）；无 `openSession`/抛错时安全降级，不调用 `openTabIn`、不抢租约、请求保留。当前会话流程不变。测试使用有状态 adoption 模型（未 adopted 时 no-op，`queueMicrotask` 后 adopted）：`test/workshop-autoopen.test.mjs:204-249,615-719,721-786,788-864,866-913,915-1065`。
- **Re-review:** `final-re-review-2.md` 判 Resolved，证据 `workshop-state.ts:677-734,170-178,549-657`，无回归。

### P1-2: 每个会话一条 25s 长轮询，会话多时耗尽浏览器连接（复审新增）

- **Status:** Resolved
- **Severity:** P1
- **File:line:** 原 `src/client/workshop-state.ts:450-485`、`plugins/dsh-petit-workshop/src/host/constants.js:11`（`CLIENT_POLL_MAX_WAIT_MS = 25_000`）、`bridge.js:620-663`
- **Description:** 多会话 poller 为 `sessions.list` 每个会话各持有一个 25s 长轮询；DSH Web 在 HTTP/1.1，≥6 个会话时占满连接池，饿死主应用/iframe API。
- **Resolution:** `857820d`：改为「单 current 长轮询 + 单 background 调度器」；后台用 `wait=0` 短轮询、串行轮转、50ms 间隔、共享失败退避、切换/移除/dispose 时 abort 并清理 timer；任意时刻最多 1 条长轮询 + 1 条后台请求（总并发 ≤2）。测试 `test/workshop-autoopen.test.mjs:915-1065,1067-1199,1201-1250,1431-1598` 断言 `longMax=1`、`bgMax=1`、`totalMax<=2`、后台 `waitMs=0`、10 会话发现 <2s、stop 后 timer=0 且请求 abort。
- **Re-review:** `final-re-review-2.md` 判 Resolved，无泄漏路径。

## P2 Issues (Minor — Nice to Have)

- **P2-1** `plugins/dsh-petit-workshop/README.md:23,14` 与 `docs/adr/0011-...:24` 说 assets 未提交/root package 聚合插件，与实际不符 — Fixed `dec7e35`（README/ADR/UPSTREAM/sync 计数更新）。
- **P2-2** `test/workshop-integration.test.mjs:335-336` 的「日志默认关闭」测试先调用 `configureLogMode('silent')`，同义反复 — Fixed `dec7e35`（改断言 `configureLogMode(null)==='silent'` 且无输出）。
- **P2-3** 页面 `poll()` 未 catch `mountWorkshopOperator`/`readGuide` reject 导致轮询静默停止 — Fixed `dec7e35`（页面 patch 单入口 try/catch + 连接调用 catch，重建 assets）。
- **P2-4** `plugins/dsh-petit-workshop/src/host/routes.js:74-76` 未 `await pollWithAbort` — Fixed `dec7e35`（两个 poll 路由均 `return await`）。
- **P2-5** `map-store.js:158-163` 未类型校验 `expectedRevision` — Fixed `dec7e35`（非整数/负/字符串/null/对象 → `invalid`/422）。
- **P2-6** 页面 bridge `pagehide` teardown 无 bfcache 恢复 — Fixed `dec7e35`（`pageshow persisted` 重连）。
- **P2-7** `openTabIn` 不在 `ISidebarRight` 类型 — Fixed `dec7e35`（局部窄类型/cast）。
- **P2-8** `workshop-pane.tsx` 的 `mountedRef` 未在 mount 重置（仅 dev StrictMode） — Fixed `dec7e35`。
- **P2-9**（复审新增）`uiWorkspace` 只在 apply 时读一次且不在 inject — Fixed `857820d`（每次请求动态 `ctx.get('uiWorkspace')`/属性探测，测试覆盖 apply 后注册）。
- **P2-10**（复审新增）`test/workshop-autoopen.test.mjs` 恒真断言 `fakeTimers.count() >= 0` — Fixed `857820d`（删除并改为非恒真断言）。
- **P2-11**（复审 2）pending 消费未按 `sessionId` 过滤（`src/client/panel.tsx:101-108`、`workshop-state.ts:181-188`）；仅在 `openSession` 缺失/失败的降级路径 + 用户手动挂载另一会话面板的边界可能错会话消费 — Deferred（不抢 lease/token，低概率；后续可加会话匹配）。
- **P2-12**（复审 2）`uiWorkspace` 缺失期间首个后台请求只保留 pending，服务随后注册不会自动重试切换 — Deferred（安全降级；下一次请求触发动态读取，实际窗口极短）。
- **P2-13**（复审 2）后台 50ms 短轮询约 20 req/s — Deferred（连接数已受控；可考虑空闲退避）。
- **P2-14**（复审 2）「重复不建 tab」测试未显式断言第二次 `openTabIn` 不再调用 — Deferred（实现先查 `tabsIn`，风险低；可补 attempt 计数）。
- **P2-15**（复审 2）既有 `plugins/dsh-petit-workshop/test/bridge.test.mjs:290` 的 `Date.now() - started >= 0` 恒真（非本轮引入） — Deferred。

## Fix Commits

- `dec7e3576b5eb26f3e4d9d10a003378e699a4d1c` — `fix(workshop): resolve final review findings`（2 P0、1 P1、8 P2；重建页面 assets 到 361 文件 / 83,661,772 bytes，patch 66 文件 = 21 改 + 45 加）。
- `857820d145faee6346a7f8065add1382617059fb` — `fix(workshop): switch before opening background tab and throttle background polls`（P1-1 顺序/adoption、P1-2 连接上限、P2-9/P2-10；重建 `lib/client*.js`）。

## Re-Review Result

- 第一次复审（`.git/sdd-parallel/reports/final-re-review.md`，范围 `501bdf6..dec7e35`）：**REQUEST CHANGES** — P0-1/P0-2 Resolved；P1-1 **Not Resolved（partial）**（`openTabIn` 先于会话 adoption，后台未渲染会话仍 30s 超时）；新增 P1（每会话 25s 长轮询耗尽连接）；2 个 P2（`uiWorkspace` 只读一次、恒真断言）。
- 修复 `857820d` 后第二次复审（`.git/sdd-parallel/reports/final-re-review-2.md`，范围 `dec7e35..857820d`）：**APPROVED** — P1-1 Resolved；新 P1 Resolved；2 个 P2 Resolved；无新 P0/P1/阻断性回归。剩余 5 项为非阻断 P2/观察项（见上 P2-11..15），可 defer。
- 复审实跑：`npm test` 735/735、`npm run test:workshop` 143/143、插件 78/78、audit 361/0、临时目录重建 `lib/client.cjs.js`/`lib/client.js`/`lib/host.js` 全部 MATCH；`git status` clean。

## Acknowledged Findings Justification

None — 最终评审及两轮复审中的全部 P0/P1 均已 Resolved，无需要 Acknowledged 的 P0/P1。P2-11..15 为复审标注的非阻断 P2/观察项，已列为 Deferred，不影响通过结论。
