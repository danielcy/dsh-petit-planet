# ADR-0011：工坊页面以固定上游版本 vendoring，宿主插件承载单份地图存储与桥接

## 状态

已采纳（2026-12-20）

## 背景

侧边栏面板需要新增第五个分区「工坊（谷地工坊）」，用于编辑《星布谷地》的星球布置，并允许谷地助理会话通过 DSH 工具直接操作工坊页面。上游开源项目 PetitMaker 已经提供完整的编辑器、存档格式与迁移、目录与模型数据以及 3D 预览，重新实现成本高且会偏离上游的存档兼容性。

工坊页面本身是浏览器应用，而 DSH 的会话、工具与长期存储都在宿主进程里；页面与宿主之间需要一个同源、无额外监听端口的通道，让工具调用能到达页面，页面里的地图读写能落到本机文件。上游还包含大量 DSH 不需要的能力（模型目录、自带助理、登录、应用安装、分享、审核、直播链接等），这些能力会引入额外网络请求与资源体积，必须在构建期移除，并以审计脚本防止回退。

本决策还受 ADR-0003 约束：Agent 工具是普通对象，不引入新的 `@deepseek-ai/dsh-*` 依赖；也不改动 DSH 核心。

## 决策

1. **固定上游版本，只 vendoring 产物**：上游锁定为 PetitMaker `v2.5.882`（commit `b334d02681a93476af30f55582883b2c6470b141`）。仓库不提交上游源码树；`vendor/petitmaker/` 只保留 `LICENSE`、`NOTICE` 与来源说明 `UPSTREAM.md`。`tools/petit-workshop/patches/dsh-edition.patch` 保存全部 DSH 修改（66 个文件：21 个修改、45 个新增），`tools/petit-workshop/build-page.mjs` 会在非该 commit 时拒绝构建。
2. **DSH edition 在构建期裁剪能力**：`src/platform/build/web-hosts.ts` 增加 `dsh` 宿主；`edition.ts` 关闭助理、应用安装、登录、外部 Agent、巡览、生成、风格化、星球扫描、分享、图片审核及派生图片/信件/视频导入位，保留编辑核心、目录与模型数据、SaveFile v3 与迁移、本地文本检查、技能与全部语言。`vite.config.ts` 的 `DSH_ALIASES` 把模型目录、适配器、提供商连接、凭据存储、直播链接、应用安装检查、审核/OCR/风格化等模块替换为占位实现；帮助页、设置项、命令与相关 UI 被折叠。`web-host-build.mts` 生成不带 `Content-Security-Policy` meta 的 `index.html`，CSP 完全由宿主响应头决定。不提供 Lite/TapTap/离线宿主，也不发起任何模型、目录或云同步请求。
3. **宿主侧单份 SaveFile v3 存储**：工坊插件在 `$DSH_HOME/petit_workshop/`（未设置时 `~/.dsh/petit_workshop/`）保存唯一一份 `map.save.json` 与上一版备份 `map.prev.json`。读取返回 `{revision, document}`；保存必须以 `expectedRevision` 做乐观锁（非整数或负数返回 `422 invalid`），不匹配返回 `409 conflict`，成功时递增 `revision`、同目录临时文件落盘、`fsync` 后原子重命名并备份旧版本。地图最大 32 MiB，只接受外层为 JSON 对象的文档，非法或过大分别返回 `422 invalid` / `413 too_large`；文件损坏时读取返回 `422 corrupt` 且不修改文件，并在响应中附带 `backupAvailable`。损坏后的恢复入口为 `POST /api/page/map/restore`：若 `map.prev.json` 可用，先把损坏原文件复制保留为 `map.save.corrupt-*.json`，再恢复上一版并返回 `{ok, revision}`；无可用备份返回 `404 no_backup`。页面在损坏时显示明确的导入/恢复提示与「恢复上一版」按钮，恢复后重新加载地图并继续自动保存；页面不做 localStorage 回退，所有加载与自动保存都走宿主接口。
4. **单插件承载宿主模块**：工坊宿主模块放在根插件的 `src/workshop/`，由根 `src/host/index.js` 在原有工具与路由之后挂载；`src/workshop/index.js` 导出 `apply`、`inject`、`name`（`dsh-petit-planet`）与 `resolveAssetsDir()`，页面资源位于根包 `assets/workshop/page/`。它通过 `ctx.webServer.register({kind:'prefix', path:'/petit-workshop'})` 挂载同源前缀，静态提供页面资源，并提供客户端与页面两组 API；宿主模块不单独提供 `dsh.client`、客户端 bundle 或侧边栏标签页（这些仍由根插件的 `src/client/` 提供），因此不需要安装第二个插件。根插件不创建任何本地监听端口，不使用 `node:http`/`node:net` 服务器，也不做云端同步。资源懒读取，缺失时页面返回 `503` 与「工坊页面资源未安装」。合并后根 `build.mjs` 仍只产出一份 `lib/host.js`，其中包含工坊宿主模块。
5. **同源长轮询桥接与单页面租约**：客户端插件 `dsh-petit-planet` 的第五个「工坊」标签页获得焦点时（或工具第一次调用时）通过 `/petit-workshop/api/client/entry` 取得带令牌的页面地址。客户端从 DSH 会话列表发现全部会话并分别以 `/api/client/poll` 长轮询 `open`/`focus` 请求与 `{pageConnected, busy, occupiedByOther}` 状态；收到某会话的请求时经 `sidebarRight.openTabIn(sessionId, 'planet')` 打开该会话的面板，若该会话不是当前主视图会话，再经 `ctx.uiWorkspace.openSession(sessionId)` 切换过去，使面板挂载并连接。面板以同源 iframe 承载页面。页面以 `pageVersion` 与 `protocol: 1` 调用 `/api/page/connect` 换取租约，再以 `/api/page/poll` 长轮询 `run_script`/`guide` 调用并刷新心跳，通过 `/api/page/result` 回传结果、`/api/page/disconnect` 主动释放；页面隐藏（`pagehide`）时主动断开，`pageshow(persisted)` 时重新连接。全局只有一个页面租约：不同会话连接返回 `409 busy`，同会话重连替换旧令牌；同一会话已有活跃租约时发送的 `focus` 请求不携带 URL 或令牌，收到 `focus` 的客户端若没有 live iframe（另一窗口或面板重挂载）只显示同会话占用提示，不抢租约，待租约释放后才重新取 entry；30 秒无心跳自动释放；单次调用超时、页面断开、版本不匹配都有可读错误和日志事件。工具调用时页面必须保持打开。
6. **普通对象工具与日志**：只注册 `planet_workshop_run_script`（写入，执行失败自动回滚）与 `planet_workshop_guide`（只读，`script`/`rules`/`traits`/`catalog`/`skills`/`tools`/`capabilities`）两个工具，定义为带 `name`/`description`/`parameters`/`output`/`execute` 的普通对象，通过 `ctx.tools.register` 注册，不依赖 `@deepseek-ai/dsh-tools` 或其他新的 DSH 包。会话取 `exec.agent.id`；工具始终返回可读字符串而非抛错。日志默认关闭：宿主通过 `PETIT_WORKSHOP_LOG=1` 或 `DSH_PETIT_WORKSHOP_LOG=1` 打开，客户端通过 `localStorage['petit-planet:log']='1'` 打开，页面侧通过 `globalThis.__PETIT_WORKSHOP_LOG__ = true` 或 `localStorage['petit-workshop:log'] = '1'` 打开；打开后宿主、客户端与页面输出 `[petit-workshop] event=... k=v ...` / `[petit-planet] event=... k=v ...`，令牌、脚本源码、地图文档与 URL 均不落日志。上游 `vite.config.ts` 的生产 minify 原本会对所有 host 启用 `dropConsole: true`；DSH 补丁把该行限定为 `dropConsole: WEB_HOST?.id !== 'dsh'`，同时保留 `dropDebugger: true` 与其他压缩行为，因此已安装的页面压缩产物保留受开关控制的 `console.info` 日志调用，打开日志开关后页面侧的 `workshop.bridge.connect`、`workshop.call.complete`、`workshop.map.save` 可在生产构建输出。页面日志的行为断言在上游源码 Vitest 中运行，见同步文档的页面侧日志点门禁。
7. **许可边界**：上游按 FSL-1.1-ALv2 授权，允许为许可目的使用、修改和再分发，但禁止 **Competing Use**（提供竞争产品/服务）；每个版本发布满两周年后转为 Apache-2.0（`v2.0.916` 及更早版本已经是 Apache-2.0）。PetitMaker 名称、logo 与原始美术不在此许可内，第三方组件保留各自许可。`vendor/petitmaker/LICENSE` 与 `NOTICE` 原样保留；本仓库只作为《星布谷地》的非官方辅助工具使用该页面，不将其包装为竞争性的地图编辑器服务。
8. **单插件打包**：工坊宿主模块与客户端 UI 同属根插件 `dsh-petit-planet`，一次安装、一次重载即可使用。根 `package.json` 保留 `npm run build:workshop`（与 `build` 相同，重建根 `lib/host.js`）与 `npm run test:workshop`（运行工坊测试）两个聚合脚本；它不是 npm workspace，产品代码与页面资源都在根包 `files` 中。页面与宿主通过 `/petit-workshop` HTTP 契约和版本握手解耦内部实现；若工坊服务不可用，客户端进入不可用状态并提示重启 DSH 后重试。

## 后果

- 仓库新增约 83,661,772 字节（361 个文件，约 79.8 MB）的构建后页面资源，来自上游约 160 MB 基线并移除了审核/OCR 模型、视频与 source map；git 克隆与插件包体积显著增大，重建资产会产生大体积 diff。
- 每次同步上游都要重新应用 66 个文件的补丁、处理内部 API（runner/tool host、edition surfaces、autosave、帮助目录）冲突、重跑 `tsc` 与上游 DSH Vitest 子集、重建页面并审计，成本集中在 DSH edition 的适配层；不修改上游核心编辑逻辑、存档格式、迁移、目录或模型数据。
- 能力裁剪依赖上游模块边界与审计脚本：`tools/petit-workshop/audit-page-assets.mjs` 必须保持 0 findings，禁止目录/扩展名/代码标记（模型目录、适配器、直播链接、审核、应用安装等）一旦回流就会让测试失败。
- 地图只有一份宿主文件，多个会话不会各自持有副本；并发保存靠 `expectedRevision` 拒绝陈旧写入，页面在不同窗口编辑前必须刷新到最新修订，冲突时保留旧地图并提示刷新。
- 桥接只支持一个活跃工坊页面；另一会话占用时需要在原会话关闭页面或等待租约超时。页面刷新、标签页隐藏或网络中断超过租约/调用超时都会让当前编辑操作失败，已提交的 `run_script` 由页面侧自动回滚。
- 契约（路由前缀、JSON 字段、错误码、`pageVersion`/`protocol`）成为宿主模块、客户端与页面之间的冻结边界；修改它需要同时更新 `src/workshop/`、客户端、页面补丁与集成测试。升级页面版本时需把补丁中的 `PAGE_VERSION` 与 `src/workshop/constants.js` 的 `WORKSHOP_PAGE_VERSION` 一起改动；`PLUGIN_VERSION` 跟随 npm 包版本独立更新，不参与页面握手。
- 日志默认关闭，排障需显式打开 `PETIT_WORKSHOP_LOG=1` / `DSH_PETIT_WORKSHOP_LOG=1`、客户端 `localStorage['petit-planet:log']='1'`、页面 `globalThis.__PETIT_WORKSHOP_LOG__=true` 或 `localStorage['petit-workshop:log']='1'`。宿主与客户端日志默认静默及打开后的事件序列由 `test/workshop-integration.test.mjs`、`test/workshop-client-integration.test.mjs` 行为断言；页面侧 3 个日志事件（`workshop.bridge.connect`、`workshop.call.complete`、`workshop.map.save`）只在页面构建产物中发出，打开开关后在生产压缩产物中也可输出（DSH 补丁对 `dsh` 关闭了 `dropConsole`）。t4 集成测试通过 HTTP 驱动页面而不执行页面代码，因此其覆盖是 `test/workshop-build-audit.test.mjs` 的**静态守卫**（断言构建产物保留 3 个事件字面量、页面日志开关与受开关控制的 `console.info` 日志调用，防改名/删除与 `dropConsole` 回归，只证明存在、不是运行时行为覆盖）加上合并上游同步前必须运行的上游 Vitest 页面测试（见 `docs/workshop-upstream-sync.md` 的页面侧日志点门禁）。

## 后续更新

- 上游同步步骤、审计与测试命令见 [workshop-upstream-sync.md](../workshop-upstream-sync.md)。
- 首次落地（2026-12-20）：固定 `v2.5.882`，补丁 66 个文件，页面资源 361 个文件 / 83,661,772 字节；审计输出 `files: 361 reachable: 361 (79.8 MB of 79.8 MB)`、`unreachable files: 0`、`findings: 0 — OK`；跨包集成、客户端集成、构建审计与文档守卫测试见 `test/workshop-integration.test.mjs`、`test/workshop-client-integration.test.mjs`、`test/workshop-build-audit.test.mjs`、`test/workshop-docs.test.mjs`；根脚本为 `build:workshop`、`test:workshop`。2026-12-20 晚些时候将原 `dsh-petit-workshop` 宿主插件并入根插件（`src/workshop/` 与 `assets/workshop/page/`），单插件即可安装使用。
