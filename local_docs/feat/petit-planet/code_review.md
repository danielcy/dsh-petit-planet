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
