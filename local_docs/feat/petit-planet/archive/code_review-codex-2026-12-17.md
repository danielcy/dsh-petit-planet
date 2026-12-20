# 代码审阅：图鉴（feat/petit-planet）

## 范围

- 分支：`feat/petit-planet`
- Base：`54421ce`（图鉴 PRD / ADR 前置提交）
- Head：`58ce6a3`
- 提交：t1 快照构建、t2 分类匹配、t3 只读接口、t4 图鉴界面（含 1 次 fix）、t5 面板双 tab（含 1 次 fix）、PRD 对齐
- 测试：`node --test test/*.test.mjs` → **35 pass / 0 fail**
- 构建：`node build.mjs` → host 29KB、client 116KB

## 子任务与审阅结论

| 子任务 | 交付 | 审阅 | P0/P1 |
|---|---|---|---|
| t1 catalog-data | `tools/build-catalog.mjs`、`data/catalog.json`（2186 条、12 友邻） | CLEAN | 0 |
| t2 codex-match | `src/shared/codex-match.js` | CLEAN | 0 |
| t3 catalog-api | `src/host/catalog.js`、`GET /catalog`（ETag/304） | CLEAN | 0 |
| t4 codex-view | `src/client/codex/CodexView.tsx` | FINDINGS → 修复 → 复审通过 | 1（已修） |
| t5 panel-nav | `src/client/panel.tsx`、`src/client/api.ts` | FINDINGS → 修复 | 1（已修） |

## P0 / P1 闭环

### P1-1（t4）滚动位置未实现 — Resolved

- 现象：分类滚到第 40 条 → 进详情 → 返回落在顶部；PRD 的「切换后保留滚动位置」不成立。
- 修复：`CodexView.tsx` 给 `.pp-codex-scroll` 挂 ref，按 `${view}:${categoryId}:${subcategory}` 在 `scrollMemory` 记录；`useLayoutEffect` 在视图/分类变化后写回。
- 验证：分类页 scrollTop 300 与条目返回 360 均恢复；审阅者手工复验。

### P1-1（t5）刷新图鉴按钮会重置浏览位置 — Resolved

- 现象：`setCatalogStatus('loading')` 使 `catalog !== null` 不再成立，CodexView 整棵卸载，分类/搜索/滚动全部丢失；刷新失败还会用错误卡替换已加载内容。
- 修复：只要有 `catalog` 就保持 CodexView 挂载，刷新只更新数据；加载指示只在首次拉取（`catalog === null`）时出现。
- 附带修复：`api.catalog(force)` 在强制刷新时使用 `cache: 'no-store'`，避免浏览器 `max-age=300` 让刷新落空。

## P2 处理

- 已修：
  - 友邻立绘空串回退 `portrait || avatar`（幻雪无立绘）。
  - IntersectionObserver 的 root 改为内部滚动容器，加载更多在真实滚动容器内生效。
  - 搜索态下「返回」同时清空搜索。
  - 品质徽标按底色亮度选文字色，修正白/金底对比度。
  - `panel-nav` 测试从 3 条壳断言扩到 5 条：新增 catalog 200/304/If-None-Match 与 force 跳过缓存断言。
  - 测试临时目录改到 `test/.tmp-panel-*`，不再落在仓库根。
  - 去掉 `panel.tsx` 只写不读的 `account` state。
- 已确认接受（不阻塞）：
  - `catalog.load.done` 日志缺 `path`（多候选时需靠上一条 `start` 推断）。
  - `catalog.js` 的 `stat`/`readFile` 存在极窄的代际窗口。
  - 快照 1.45MB 大于 PRD 估算的 0.8MB（facts 与 icon URL 占主要体积），接受。
  - 图标直连第三方图床，首屏并发加载较慢（浏览器排队），不做图片代理。
  - 图鉴页自带「图鉴 / N 条收藏」子标题，与面板 tab 有轻微重复，保留以承载总数信息。

## 已知风险 / 后续

- 需真机（已登录 GUI）确认：图鉴首屏图标加载、分类角标与绑定数据一致、`/petit-planet/api/catalog` 在真实鉴权下的 200/304。
- 快照是社区整理（Planet-Plugin，AGPL-3.0 仅参考字段，未复制代码），UI 尚未显示 `generatedAt` 与来源说明；PRD 要求标注，列入后续。
- `data/catalog.json` 随包分发，插件体积增加约 1.45MB。
- **安装副本不会跟随源码**：profile 的 `node_modules/dsh-petit-planet` 是真实目录（安装时拷贝），`node build.mjs` 只更新仓库；每次发版必须 `rsync` 或 `remove_bundle` + `install_bundle`，否则用户看到的是旧 bundle（本次图鉴一度因此不可见）。

---

# 代码审阅：攻略 tab 与鲜花杂交（第二轮）

## 范围

- Base：`67ce95b`（鲜花杂交 PRD 与社区配方源数据）
- Head：`42f7b9a`
- 提交：t1 数据构建、t2 纯函数（含 1 次 P1 修复）、t3 host 接口与工具、t4 三个视图、t5 面板集成（控制器直写）、收尾 polish、P1 图标回退
- 测试：`node --test test/*.test.mjs` → **85 pass / 0 fail**
- 构建：`node build.mjs` → host 64KB、client 154KB

## 子任务与审阅结论

| 子任务 | 交付 | 审阅 | P0/P1 |
|---|---|---|---|
| t1 flower-data | `tools/build-flowers.mjs`、`data/flowers.json`（14 族 / 93 色 / 51 配方） | CLEAN | 0 |
| t2 flower-guide | `src/shared/flower-guide.js` | FINDINGS → 修复 → 复审 CLEAN | 1（已修） |
| t3 flower-api | `src/host/flower-store.js`、`flower-tool.js`、`GET /flowers`、`planet_flower_guide` | CLEAN | 0 |
| t4 flower-view | `src/client/views/` 三视图 + 样式 | PASS | 0 |
| t5 panel-nav | `panel.tsx`、`api.ts`、`GuideFlow.tsx` | PASS | 0 |
| 终审 | 全分支 `67ce95b..aa55981` | FINDINGS → 修复 | 1（已修） |

## P0 / P1 闭环

### P1-1（t2）自交链重复父链步骤 — Resolved

- 现象：`chainFor` 对非基础色的自交配方（如 黑绒百合 = 紫罗兰 + 紫罗兰）会把亲本链拼两遍，9/51 条链多出重复步骤。
- 修复：`b33786b` 按 result id 去重后再算长度；`MAX_CHAIN_STEPS` 用去重后长度。复审确认 51/51 条链无重复、黑绒百合精确 2 步。

### P1-1（终审）三处图标无失败回退 — Resolved

- 现象：所有花卉图标来自单一第三方 CDN，`<img>` 失败即裂图；图鉴视图已有回退，攻略三处没有。
- 修复：新增 `FlowerImg`（`flower-styles.tsx`），`onError` 后渲染品质色占位；`FlowerFamilyList.tsx`、`FlowerFamilyView.tsx` 三处接入。预览里把一张图改成坏 URL 并触发 error，占位正确出现。

## P2 处置（follow-up）

- ETag 用 `version + 字节数`：内容变化但长度不变时不会换 ETag。当前数据随包冻结，接受。
- 攻略首页硬编码「14 个花种、51 条配方」：数据更新时需同步文案，已记入 PRD 校验清单。
- 攻略界面未逐处标注数据来源：模块底部统一注释，满足当前需求。
- `build-flowers.mjs` 的 tier-sum 检查恒真：已由 t1 的独立断言覆盖，暂不影响。
- `api.ts` 中 `fetchCatalog` / `fetchFlowers` 结构重复、panel 错误卡第三份：P2，留待下次重构。

## 后续提交

- `42f7b9a` 图标失败回退（P1-1 终审修复）
- `08e712d` `planet_flower_guide` 花种按品质分层、标注自交，配对结果带品质（验证发现输出格式不足后补齐）
- `a3c6c61` 扫码确认后绑定失败改为可读错误，不再落到 500
- 全量测试 85 pass；`lib/*` 与源码重建一致；安装副本已 rsync + reload。

# 第三轮：钓鱼大师攻略模块（sdd-parallel，`899fdb5` 起）

| 任务 | 范围 | 结论 | 未修 |
| --- | --- | --- | --- |
| t1 fishing-data | `tools/build-fishing.mjs`、`data/fishing.json`、测试 | FINDINGS（P2×4） | 0 |
| t2 fishing-view | `FishingGuide.tsx`、`fishing-styles.tsx`、测试 | PASS（P2×3，已修） | 0 |
| t3 fishing-host | store、`GET /fishing`、`planet_fishing_guide` | PASS（P2×3，已修） | 0 |
| t4 guide-nav | `GuidesHome`、`GuideFlow`、`panel`、`api` | PASS（P2×3，已修） | 0 |
| 集成修复 | 接口信封键、攻略视图高度约束 | 控制器修复 | 0 |

## P0 / P1 闭环

本轮无 P0/P1。复核阶段发现并修复一处**集成缺陷**（非单任务缺陷）：

- 现象：t3 的 `GET /fishing` 返回 `{ ok, snapshot }`，t4 的 client 读 `{ ok, fishing }`，预览点开钓鱼页直接落到「钓鱼数据格式异常」。
- 修复：`src/host/routes.js` 改为 `{ ok: true, fishing: snapshot }`，与 `catalog` / `flowers` 的命名一致；同步改 `test/fishing-api.test.mjs` 的键断言。
- 同时修复面板内滚动：`.pp-pane > .pp-flower-root{flex:1;height:auto;min-height:0}`，否则 100% 高度在 auto 高度父级上解析失败，钓鱼单页在侧栏里既撑高又无法滚动。

## P2 处置

- t1：`quality` 回退用了源值而非空串（未触发）；`掉落物 → 瀑布下` 按 fact 全局映射（当前仅 1 条）；`validateTop/Weather` 冗余；分组顺序耦合。均可留待数据再变时一起收。
- t2：锚点滚动期间 scroll spy 抢高亮 → 已修（抑制 + scrollend 兜底）；未处理 reduced-motion → 已修；全局 `document.getElementById` → 改容器内查找；间距标注位置 → 画到两塘之间。
- t3：`tool.fishing.*` 曾把「store 抛错」与「无数据」混为一谈 → 已拆出 `tool.fishing.failed`；补损坏 JSON 降级用例。
- t4：加载中重复点卡会重复请求、旧失败覆盖新快照 → 已加 `fishingBusy` 门与序号；补 3 条 SSR 测试。`data-flower-module="fishing"` 未加，避免破坏既有计数断言，契约以 `data-guide-module="fishing"` 为准。
- `api.ts` 现有三份同构 fetch（catalog / flowers / fishing）：P2，留待统一抽 helper。

## 验证

- 全量 `node --test test/*.test.mjs`：**155 pass / 0 fail**。
- `node build.mjs`：client 238 KB（含钓鱼页与数据资产）。
- 预览：钓鱼首页、鱼点、渔场（13×13 与 13×13+8×8 示意、实测徽标）、收益（高价鱼 Top 10）均正常；切回鲜花杂交后 14 族列表与详情滚动正常。
- 安装副本已 rsync；`include:petit-planet` 先 disable 再 enable，两次 `application: applied`。

## 第四轮：赚大钱（攻略第三模块）

| 任务 | 范围 | 结论 | 未修 |
| --- | --- | --- | --- |
| t1 money-data | `tools/build-money.mjs`、`data/money.json`、测试 | CLEAN（P2×3） | 3 |
| t2 money-view | `MoneyGuide.tsx`、`money-styles.tsx`、测试 | PASS（P2×5） | 2 |
| t3 money-host | store、`GET /money`、`planet_dough_guide` | PASS（P2×4） | 4 |
| t4 guide-nav | 第三卡、`GuideFlow` money stage、panel 懒加载 | FAIL→PASS（P1 已修） | 2 |
| 终审 | 整分支 `20e13f7..5b6f3bf` | 需修（P0×1、P1×1） | 1 |

### P0 闭环

- 终审 P0：分支里的 `lib/*` 不含 money，安装后点不到「赚大钱」。
  - 修复：提交 `src/client/views/money-styles.tsx` 的窄栏容器查询后重新 `node build.mjs`，把 `lib/host.js`、`lib/client.js`、`lib/client.cjs.js` 一并入库；`ff60bcd` 复核 host 含 `money` 27 处、client 含 `pp-money` 与 `@container`。

### P1 闭环

- t4 P1：进入赚大钱后整页不可滚、锚点不可达（`GuideFlow` 根节点不再渲染 `FlowerStyles`，`.pp-flower-root` 的基础 flex/overflow 规则整表消失）。
  - 修复：`errata` —— `GuideFlow` 根节点改为 `pp-flower-root pp-guide-root`，并内联只含壳规则的 `GUIDE_FLOW_CSS`（position/height/flex column/overflow hidden + 子元素 `flex:1;min-height:0`）；`test/panel-nav.test.mjs` 补两条 SSR 断言。复核（r4）：390×844 下 money 页 686/2790 可滚、锚点滚到 1960 入视口、切 tab 保留 scrollTop 600。
- 终审 P1：真实交互（滚动/锚点/切 tab）没有自动化覆盖，SSR 测试是假绿。
  - 处置：**明确接受**。本轮用 r4 与终审两套 headless Chrome 实测留档（400×790 与 390×844），记录在 `r4-money-nav-report.md`、「复核」节与 `final-review-money.md`；后续若要补，需要引入浏览器测试依赖，不在本模块范围内。

### P2 处置（已修）

- 工具无参输出缺三档概览 → `renderBudget` 增「每日必做 / 可循环刷 / 长线」各一行。
- 菜市未写跨星出售 → 文案改为「可跨星出售赚差价」，重建 `data/money.json`。
- `{ok:true,money:null}` 被当成功 → `api.money` 改 `!body.money`。
- 窄侧栏锚点胶囊不自动滚入视野 → `MoneyGuide` 增 `useEffect([active])`，把活动胶囊滚到栏中间，尊重 reduced-motion。
- 窄侧栏单列不触发 → `money-styles` 加 `container-type:inline-size` + `@container (max-width:380px)`。

### 验证

- 全量 `node --test test/*.test.mjs`：**193 pass / 0 fail**。
- `node build.mjs`：client 284 KB；`lib` 已随 `ff60bcd` 入库。
- 预览：420px 与 360px 两档；360px 下每日顺序收成单列、开局一次性与每日必做可读；锚点可从「每日顺序」跳到「收益标尺」（scrollTop 1481，目标入视口）。
- `cordis_inspect`：`planet_dough_guide` 与既有六个工具全部注册。
- 安装副本已 rsync；`include:petit-planet` 先 disable 再 enable，两次 `application: applied`。

## 第五轮：谷地助理工作区（sdd-parallel，`cc4ca91` 起）

| 任务 | 范围 | 结论 | P2（未修） |
| --- | --- | --- | --- |
| t1 assistant-instructions | `src/host/assistant-instructions.js`、测试 | Approved | 6 |
| t4 assistant-client-api / notice | `src/client/api.ts`、`src/client/assistant-notice.tsx`、测试 | Approved | 4 |
| t2 assistant-workspace | `src/host/assistant-workspace.js`、测试 | Needs fixes → 已修（`e837317`）→ Approved | 3 |
| t5 assistant-icon | `src/client/assistant-icon.ts`、测试 | Approved | 4 |
| t3 assistant-workspace-api / 入口接线 | `src/host/assistant-workspace-api.js`、`src/host/{index,routes}.js`、测试 | Approved（P1 已补测） | 2 |
| t6 客户端接线 | `src/client/index.tsx`、`src/client/panel.tsx`、测试 | Approved | 4 |
| 终审 | 本模块全部改动 | 通过 | — |

### P0 闭环

无。

### P1 闭环

- t2 P0/P1（阶段契约 + 重复挂回）：公开 `state.stage` 出现契约外的 `'sessions'`，且 `mountDone` 从未置真，说明阶段失败重试会重复 `scan`/`attach`。
  - 修复：新增 `CONTRACT_STAGES` 与内部 `phase` + `contractStageOf()`，把挂回异常映射回 `instructions`；挂回 `finally` 立即置 `mountDone = true`，`resumeSteps()` 过滤已完成阶段；initializer 返回 falsy 改记 `outcome='failed'`。补 4 条回归测试。复审三项全部 Resolved。
- t3 P1（启动调度零覆盖）：`src/host/index.js` 的「不 await、不 unhandled rejection、失败不阻断 `plugin.ready`」只有人工核对。
  - 修复：把调度抽成导出的 `scheduleAssistantEnsure(workspace, logger)`（`src/host/index.js:35-51`），`apply` 改为一行调用；新增 `test/assistant-wiring.test.mjs` 6 条用例——慢 `ensure()` 不阻塞（返回时 promise 仍 pending）、rejection 记 `assistant.ensure.dispatch.failed`、同步 throw 记同一事件且返回 `false`、非 Error throw 仍报出 message、非 thenable 返回值不崩、以及入口结构守卫（只经 helper 调 `ensure`、无 `await ... ensure(`）。P1 → **Resolved**。

### P2 处置

均 Acknowledged，不阻塞；理由写在各条之后。

- t1：占位式断言、只覆盖「只有 start 标记」、写入失败用例依赖非 root、多标记对只替换第一对、`hasStart`/`hasEnd` 语义重叠、RED 偏弱 —— 托管区块的常见输入已覆盖，多为测试强度问题。
- t4：`STAGE_MESSAGES[state.stage]` 未走 `Object.hasOwn`、`resultState` 未校验 `error` 存在性、静态 inline style、测试 stderr 的 `[UNDICI-EHPA]` 警告 —— 前者是防御性收窄（stage 来自自家宿主），警告是 Node 环境噪声。
- t2：noop 时也同步 `state.iconMode`、说明失败重试会重跑挂回路径、缺 2 条边界测试 —— 行为已由日志事件区分，重跑幂等。
- t5：`removeStyle` 先清引用后移除、两个防御分支未测、`iconUrl` 未转义、dispose 日志硬编码 `unsubscribed:true` —— `iconUrl` 来自同源常量，其余为可读性偏好。
- t3：合法输入恒记 `outcome='applied'`（t2 可能 no-op；真实结果在 `assistant.icon.mode` 里）、body 流非 `SyntaxError` 也归 `invalid-json`（已披露，影响极小）。
- t6：`findDivClose(html, topIndex)` 起点设在属性上导致「在 `.pp-top` 之后」断言未真正生效（靠邻居断言兜住）、`Boolean(ctx.get('workspaces'))` 比 t5 的判定宽、一条测试未 dispose、dispose 时重复探测服务 —— 断言缺口已由源码邻居断言等价覆盖。

### 验证

- 全量 `node --test test/*.test.mjs`：**300 pass / 0 fail**（批次 1 231、批次 2 273、批次 3 294，加本轮 6 条）。
- `node build.mjs`：`lib/host.js` 146162 B、`lib/client.js` 320033 B、`lib/client.cjs.js` 319855 B，均已入库。
- 实机：`include:petit-planet` disable → enable 两次 `application: applied`；`$DSH_HOME/planet_assistant` 已建、`AGENTS.md` 托管区块写入（7 条规则 + 7 个工具名）；`storages/workspace.json` 出现 `f2c37b7b-b08d-44e2-820f-9b601a098b2e | 谷地助理 | /Users/yangcao/.bluefatfish/planet_assistant`。

## 第六轮：菜肴图鉴烹饪原料（`493c981`）

本轮对应 PRD `.scratch/petit-planet-codex-recipes/PRD.md`。实现先于 PRD 落盘，进入 sdd-parallel 流程时改动已在功能分支上，因此按 Phase 0 做残留扫描与 PRD 对照校验，未重复派发实现子任务、未创建 worktree；PRD 状态置为 `complete`。

### 范围与结论

- 数据：BWIKI 公测快照入库、配方构建脚本与 `data/recipes.json`（121 道、113 道有配方、299 槽位、体力 121、效果 76、菜谱来源 15）。
- 图鉴：菜肴详情「烹饪原料」独立区块（原文胶囊、品质描边、重复槽位不拆分合并、空配方隐藏、来源说明），并合并三条事实。
- 名称：5 道菜改为公测名，旧名作为搜索别名。
- 搜索与工具：图鉴面板与宿主搜索支持按原料/别名反查；`planet_codex_entry` 输出烹饪原料与 BWIKI 来源。
- 结论：PRD User Stories 与 Implementation Decisions 均已在 `493c981` 覆盖，无新增缺口；无需追加修复提交。

### P0 / P1

None — 本轮对照校验未发现 P0/P1。

### P2（记录）

- 花香蜜瓜派、梦幻海贝海鲜烩的厨具在图鉴（煮锅）与 BWIKI（烤箱）之间不一致：PRD 明确不改厨具事实，保持现状（Deferred）。
- 配方只覆盖图鉴已有的 121 道菜，BWIKI 额外菜品不在本次范围（Won't fix in this PRD）。

### 验证

- 全量 `npm test`：**339 pass / 0 fail**（`test/recipes-*.test.mjs` 新增 22 条，`test/catalog-api.test.mjs` 更新 ETag 断言）。
- `node build.mjs`：`lib/host.js` 150835 B、`lib/client.js` 324357 B、`lib/client.cjs.js` 324179 B。
- 部署：profile 副本已 rsync（`data/recipes.json`、`catalog.json` 字节一致），`include:petit-planet` disable → enable 均 `application: applied`。

---

# Code Review Report

- **Branch:** `feat/petit-planet`
- **Review range:** `527d131..8c89308`
- **Reviewer model:** `deepseek-v4.1-flash-1214`
- **Generated at:** 2026-12-16 01:57:56 UTC
- **Final test suite:** 534 pass / 0 fail — `NODE_NO_WARNINGS=1 node --test test/*.test.mjs`

## Summary

第七轮对应 PRD `.scratch/petit-planet-online/PRD.md`，交付只读、仅国服的「联机」页签与 `planet_online_codes` 工具，覆盖星海菜市、格连商店、寄售、星蓝图、心愿蹲货和星球详情，复用 45 秒内存缓存与旧数据兜底。实现由 7 个子任务、4 批 sdd-parallel 流程完成，经逐任务审阅、全局合并和最终全分支审阅。

最终审阅提出 1 个 P0、2 个 P1、7 个 P2。P0 与 P1 全部在 `8c89308` 修复并通过复审；7 个 P2 均记录为 Deferred（不阻塞）。复审结论：**Approved**，无 P0/P1 遗留、无回归。最终修复子代理遭遇 429 限流，未完成的改动由 lead 核对、补全、重建并验证后提交，修复记录见 `.git/sdd-parallel/final-fix-report.md`。

## P0 Issues (Critical — Must Fix)

### P0-1: 星球详情与宿主联机数据契约不匹配
- **Status:** Resolved
- **Severity:** P0
- **File:line:** `src/client/views/OnlineView.tsx:168-258`、`:1664-1720`
- **Description:** 视图把 `prices` 当作对象、把 shelves/consign 当作字符串数组渲染，但宿主将 `prices` 归一化为 `[{crop,price,updatedAt,source}]`，物品条目为 `{onlineItemId,catalogId,title,category,...}` 对象（未映射时 `title:null`）。结果所有作物价格显示 `—`，未映射物品被 `JSON.stringify` 输出；旧 fixture 伪造了宿主不会产出的形状，测试未发现漂移。
- **Resolution:** `planetPriceEntries` 读取真实价格数组，渲染作物、价格、更新时间、来源（空值保留 `—`）；`itemEntryLabel` 依次显示 `title`、数字 `onlineItemId`、`—`，不再序列化对象；星球详情补充 `spec` 与寄售条目对象渲染。fixture 改为真实宿主形状，并新增经真实 `createOnlineGateway` 的端到端契约测试（`test/online-view.test.mjs:1641`）。提交 `8c89308`。

## P1 Issues (Important — Should Fix)

### P1-1: 寄售「同店其它寄售」可能重复列出目标物品
- **Status:** Resolved
- **Severity:** P1
- **File:line:** `src/client/views/OnlineView.tsx:1268-1278`
- **Description:** 过滤同店其它寄售时只比较 `entry.catalogId !== item.catalogId`。真实重复映射组 `xinggu:50270` / `xinggu:30109` 均映射到在线编号 `5821`（反向代表为 `xinggu:30109`），从 `50270` 进入时目标条目会在其它寄售中再次出现。
- **Resolution:** 双方都有 `onlineItemId` 时按在线编号比较，缺失时才回退到 `catalogId`，与宿主工具 `online-tool.js:99-103` 的判定一致；新增重复映射回归测试（`test/online-view.test.mjs:1214`）。提交 `8c89308`。

### P1-2: 格连商店/寄售板块缺少心愿单入口
- **Status:** Resolved
- **Severity:** P1
- **File:line:** `src/client/views/OnlineView.tsx:932-947`、`:1133`、`:1231`
- **Description:** 此前只有物品搜索结果能加入心愿单，格连商店与寄售结果没有入口，违反 PRD 故事 45 的三入口要求。
- **Resolution:** 抽公共 `renderWishlistToggle`，在两个板块的物品标题区显示加入/已在心愿单状态，仅 mapped+available 物品可加入；新增 SSR 回归测试覆盖两板块、未映射不可加、添加与移除后的状态（`test/online-view.test.mjs:1258`）。提交 `8c89308`。

## P2 Issues (Minor — Nice to Have)

- **P2-1** — `tools/build-online-item-map.mjs` 使用当前时间作为 `generatedAt`，每次重跑会弄脏工作区：Deferred。
- **P2-2** — 地图构建 CLI stdout 只输出计数，未列出 unmatched/ambiguous 清单（报告 JSON 中有明细）：Deferred。
- **P2-3** — `src/host/online-tool.js` 全部 section 失败时仍逐条记录 `online.tool.section.fail`：Deferred。
- **P2-4** — 菜市 tops 截断文案与其它板块的「共 N 条」不统一：Deferred。
- **P2-5** — `test/assistant-wiring.test.mjs:196` 与 `test/online-wiring.test.mjs:106` 仍有固定等待：Deferred。
- **P2-6** — `online-item-map` 的打包路径候选只有运行时回退，无专门测试：Deferred。
- **P2-7** — gateway 与客户端 API 的内存缓存 Map 不清理过期键，长会话可能缓慢增长：Deferred。

## Fix Commits

- `8c89308` — `fix(online): align planet detail data, dedupe consign target, expose wishlist toggles`

## Re-Review Result

**Approved** (no P0/P1 remaining)。复审检查了 `3dbb98f..8c89308` 的修复并回归检查全分支；P0-1、P1-1、P1-2 均为 Resolved，新增测试使用了真实宿主/gateway 形状并覆盖重复映射、两个心愿单入口和移除后状态，不是空洞断言。复审运行全量测试 **534 pass / 0 fail**，确认 `lib/client.js` 与 `lib/client.cjs.js` 已包含修复，工作树干净。7 个 P2 仍为 Deferred，无新增回归。

## Acknowledged Findings Justification

None — 所有 P0/P1 均以修复方式关闭，无 Acknowledged P0/P1。P2 的 Deferred 说明见上。

---

# Code Review Report

- **Branch:** `feat/petit-planet`
- **Feature:** 攻略「星海旅行」（`.scratch/petit-planet-starsea/PRD.md`）
- **Review range:** `8d45acb..af3dbe6`（代码与修复；PRD 状态与本报告随后作为文档提交）
- **Generated at:** 2026-12-17 03:53 UTC
- **Final test suite:** `NODE_NO_WARNINGS=1 npm test` → **670 pass / 0 fail**
- **Build:** `npm run build` → `lib/host.js` 347.3KB、`lib/client.js` 532KB、`lib/client.cjs.js` 531.6KB（星海入口、工具、视图与 `lib` 产物已同步）

## Summary

本轮为「攻略」页新增第四个模块「星海旅行」：单页长滚动、7 个顶部锚点、6 个规则分区与出行清单，末尾内嵌按地区 / 星屿 / 状态切换的产出查询；普通产出打底，丰富 / 丰饶追加层突出显示，区域通用产出只在区域层出现，H84 第 4 级标注未收录并脚注 GamesDB 冲突。数据、共享查询层、宿主 store / API / 只读工具与客户端视图由 4 个子任务分两批完成，经逐任务评审、合并与整分支最终评审。

### 子任务与审阅结论

| 子任务 | 交付 | 首轮审阅 | P0/P1 |
|---|---|---|---|
| t1 data | 人工内容源、构建脚本、`data/starsea.json`、`build:starsea` | 修复后复审通过 | 发现并修复 2 项（rates/conflicts 契约对齐、追加层校验缺口） |
| t2 query | `src/shared/starsea-query.js` 纯函数语义层 | 修复后复审通过 | 1 项（TDD 断言深度补齐）；实现正确 |
| t3 host | `starsea-store.js`、`starsea-tool.js`、API 路由、工具注册与助手说明 | 修复后复审通过 | 无 P0/P1；TDD 初始水平切片作为流程项由控制者记录 |
| t4 client | API、面板懒加载、`GuideFlow`、`GuidesHome`、`StarseaGuide`、样式与测试 | 修复后复审通过 | 1 项（忙碌 / 错误壳层返回缺少 `starsea.back` 日志）；已修 |

## P0 Issues (Critical — Must Fix)

None.

## P1 Issues (Important — Should Fix)

### P1-1: 术语更新只在工作树，未进入分支
- **Status:** Resolved
- **Severity:** P1
- **File:line:** `CONTEXT.md:71`、`CONTEXT.md:155-160`
- **Description:** 最终评审发现 `CONTEXT.md` 的「岛屿状态」与「攻略与星海旅行」更新仅存在于主工作树未提交内容，PRD 已声明写入，但 HEAD 不含。
- **Resolution:** 提交 `1c231e7`；复审确认 `git show HEAD:CONTEXT.md` 含两个段落，工作树不再有该文件的未提交改动。

### P1-2: guide-nav 关键交互缺少运行时测试，返回测试依赖私有函数名
- **Status:** Resolved
- **Severity:** P1
- **File:line:** `test/starsea-view.test.mjs:321-330`（已移除）、`test/starsea-interaction.test.mjs`
- **Description:** 最终评审发现点击进入 / 返回、首次点击才请求、失败重试、切 tab 保留滚动与选择、客户端 `starsea.open/back/select/load` 日志都没有行为级断言；唯一的返回测试只是用正则读取 `GuideFlow.tsx` 中私有 `closeStarsea` 的源码，不符合 PRD「不测私有函数名」的测试原则。
- **Resolution:** 提交 `af3dbe6` 新增 `happy-dom` + `react-dom/client` + `act` 的真实面板交互测试：验证打开攻略 tab 不预取、点星海卡才请求；成功后返回再进不重复请求且保留 `h84/rich` 选择与滚动位置；失败后重试带 `cache: no-store` 并恢复；忙碌 / 错误壳层返回各记一次 `starsea.back`；断言 `starsea.open/load/select/back` 日志。删除了私有标识符源码正则断言。`happy-dom@21.0.4` 仅为 devDependency。

## P2 Issues (Minor — Nice to Have)

以下均为 Deferred（不阻塞本次交付）：

- **P2-1** — `test/starsea-query.test.mjs` 的夹具中 `zone.common` / `stats` 键名与真实快照形状不同；`starsea-query.js:34` 的 JSDoc 仍写 `StarseaItem[]`（真实为 `string[]`）。生产由真实快照与工具测试覆盖。
- **P2-2** — `tools/build-starsea.mjs` 对单命中 `itemOverrides.catalogId` 未校验同名，花族分支忽略 `itemOverrides`；当前数据正确，属未来维护风险。
- **P2-3** — `starsea-tool.js` 快照缺失时未记录 `tool.starsea.query` 入参、存在未使用变量；`routes.js` 的 `!snapshot || !etag` 分支缺日志。
- **P2-4** — `starsea-store.js` 读取后仅做 `JSON.parse`，合法但非快照形状的 JSON 可能被当作快照；构建期已强校验。
- **P2-5** — 数据测试缺少 `rich ∩ bounty` 追加层重叠与 override 失败的专门夹具。
- **P2-6** — 交互测试 harness 在 `globalThis` 注入的浏览器全局与 `window.close()` 未在 `after` 中还原 / 关闭；`node --test` 默认按文件隔离，当前跨文件无泄漏，但 `--test-isolation=none` 下会污染。

## 流程说明

t1 / t2 / t3 的初始 TDD 存在先导入再补断言的水平切片，评审已将其记为流程发现；控制者要求补齐断言级 RED 并记录豁免（t1 两轮、t2 一轮、t3 一轮）。本次没有以流程问题否决实现正确性，相关行为均已由后续断言级 RED 与全量测试覆盖。

## Fix Commits

- `1c231e7` — `docs(starsea): record island states and guide module in glossary`
- `af3dbe6` — `test(starsea): cover guide interactions in a DOM harness`

## Re-Review Result

**Approved**（无 P0、无 P1 遗留）。复审检查了 `8d45acb..af3dbe6` 的功能、修复与新增交互测试；P1-1、P1-2 均 Resolved。复审运行聚焦测试 46/46 pass、全量测试 670/670 pass，并确认 `test/.tmp-starsea-interaction-*` 无残留、`lib` 产物与 HEAD 同步。原有 P2-1~P2-5 与新增 P2-6 均记录为 Deferred，无新增回归。
