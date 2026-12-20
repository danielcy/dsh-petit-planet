# 同步工坊上游 PetitMaker

本仓库的工坊页面来自上游 [PetitMaker](https://github.com/Stry233/PetitMaker) 的固定版本。上游源码**不**提交进本仓库；我们维护一个补丁系列，重新构建页面产物并安装到 `plugins/dsh-petit-workshop/assets/page/`。设计理由与许可边界见 [ADR-0011](adr/0011-workshop-vendoring-and-host-storage.md)。

当前锁定：

- 上游 tag `v2.5.882`，commit `b334d02681a93476af30f55582883b2c6470b141`
- 补丁 `tools/petit-workshop/patches/dsh-edition.patch`（65 个文件：21 个修改、44 个新增）
- 页面 `361` 个文件 / `83,659,364` 字节（约 79.8 MB）
- 页面版本 `PAGE_VERSION=0.1.0`，协议 `1`；宿主插件版本 `0.1.0`

## 何时需要同步

上游发布新版本、修复存档兼容/编辑逻辑缺陷，或上游许可/资产要求变化时。只更新补丁中的 DSH 适配层问题而不升级上游时，直接改 `/tmp/petit-workshop-build` 中的工作树并重新生成补丁即可，不必改 `TAG`/`COMMIT`。不要手工编辑 `assets/page/` 下的构建产物，也不要绕过审计脚本。

## 1. 评估新版本与许可

1. 查看新 tag 的 changelog、`LICENSE`、`NOTICE` 与 `docs/ASSET_LICENSES.md`，确认 FSL-1.1-ALv2 条款与两周年转 Apache-2.0 的日期仍适用；如有变化，先更新 ADR-0011 再继续。
2. 检查上游是否有新的模型/审核/直播链接/应用安装等能力进入构建，以决定是否需要新增 `DSH_ALIASES` 占位与审计标记。

## 2. 准备并应用补丁

```sh
git clone https://github.com/Stry233/PetitMaker.git /tmp/petit-workshop-build
cd /tmp/petit-workshop-build
git checkout v2.5.882   # 新版本时替换为对应 tag
npm ci
git apply --3way /path/to/dsh-petit-planet/tools/petit-workshop/patches/dsh-edition.patch
```

解决冲突时保持 DSH edition 的边界：

- `src/dsh/**` 的桥接客户端、地图存储适配、无模型 operator、帮助/巡览/命令折叠与占位实现；
- `src/platform/build/web-hosts.ts` 与 `edition.ts` 的能力位；
- `vite.config.ts` 的 `DSH_ALIASES`、仅对 `dsh` 关闭 `dropConsole`（`dropConsole: WEB_HOST?.id !== 'dsh'`，保留 `dropDebugger` 与其余压缩设置）与 `web-host-build.mts` 去掉 CSP meta；
- 不修改上游核心编辑逻辑、SaveFile v3 存档格式、迁移、目录与模型数据。如需改上游内部 API 调用点，只改 `src/dsh/**` 适配层。
- 若上游新增了本仓库明确不支持的模块（模型目录、适配器、直播链接、审核、应用安装等），在 `DSH_ALIASES` 加占位，并在 `tools/petit-workshop/audit-page-assets.mjs` 增加对应禁止标记后，给审计脚本补一个能失败的 fixture 测试。

验证补丁后的源码：

```sh
PETIT_WEB_HOST=dsh npx tsc -p tsconfig.json --noEmit
npx vitest run --project 'unit-*' \
  src/__tests__/dsh \
  src/__tests__/platform/build/dsh-edition.test.ts \
  src/__tests__/platform/build/lite-hosts.test.ts \
  src/__tests__/platform/build/web-hosts.test.ts \
  src/__tests__/platform/storage/prefs.test.ts
```

当前基线是 7 个文件、44 个测试通过（其中 DSH 新增 19 个）。同步期间**不需要**在常规流程里运行上游完整 Vitest 套件；只有怀疑补丁影响上游核心行为时才额外运行 `npx vitest run --project 'unit-*'`，并与干净 tag 的失败集合对比，记录差异。

### 页面侧日志点门禁（合并同步分支前必须运行）

宿主与客户端的日志事件及事件序列由根仓库的 `test/workshop-integration.test.mjs` 与 `test/workshop-client-integration.test.mjs` 行为断言。以下 3 个事件只在页面构建产物（`plugins/dsh-petit-workshop/assets/page/`）里发出，本仓库的集成测试用 HTTP 伪造页面、不执行页面代码：

- `workshop.bridge.connect`
- `workshop.call.complete`
- `workshop.map.save`

因此每次同步上游（以及改动补丁里的 `src/dsh/**` 或 `src/__tests__/dsh/**`）后，合并前必须单独运行上游页面测试：

```sh
npx vitest run --project 'unit-*' \
  src/__tests__/dsh/bridge.test.ts \
  src/__tests__/dsh/map-autosave.test.ts \
  src/__tests__/dsh/operator.test.ts
```

这些是页面侧日志点及相关桥接/自动保存行为的**行为覆盖**：`map-autosave.test.ts` 直接断言 `workshop.map.save`（含 `outcome=conflict` 与页面日志开关），`bridge.test.ts` 覆盖 connect、poll 收调用、result 回传与断开流程（不逐条断言日志行）。另外 `test/workshop-build-audit.test.mjs` 有静态守卫，断言构建产物仍保留这 3 个事件字面量、页面日志开关（`globalThis.__PETIT_WORKSHOP_LOG__`、`localStorage['petit-workshop:log']==='1'`）与受开关控制的 `console.info` 日志调用；它只证明这些内容存在于产物中，不证明运行时真的输出日志，也不能替代上述行为测试。上游页面测试失败时不得合并同步分支。

生产页面日志：上游 `vite.config.ts` 的生产 minify 原本对所有 host 启用 `dropConsole: true`；DSH 补丁将其改为 `dropConsole: WEB_HOST?.id !== 'dsh'`，保留 `dropDebugger: true` 与其他压缩行为，因此 DSH 生产构建保留受开关控制的 `console.info` 页面日志（开关打开后输出 `[petit-workshop] event=...`）。同步上游时若 `vite.config.ts` 的 minify 行冲突，必须保留这一针对 `dsh` 的例外；如果未来上游改变了 minify 配置导致该例外失效，`test/workshop-build-audit.test.mjs` 的静态守卫会因缺少 console 输出路径而失败。静态守卫只检查产物内容，运行时行为仍由上面的上游 Vitest 门禁覆盖。

## 3. 更新版本号与冻结契约

如果页面版本或协议发生变化：

- 修改补丁中的 `src/dsh/bridge.ts` 的 `PAGE_VERSION`（当前 `0.1.0`）与连接时的 `protocol`（当前 `1`）；
- 同步修改 `plugins/dsh-petit-workshop/src/host/constants.js` 的 `PLUGIN_VERSION` / `PAGE_PROTOCOL`，以及 `plugins/dsh-petit-workshop/README.md`、根集成测试中固定为 `0.1.0` 的版本断言；
- 页面会向父窗口发送 `petit-workshop:version-mismatch`，宿主对不匹配返回 `409 version_mismatch`；修改握手字段时必须同时更新 `test/workshop-integration.test.mjs`、`test/workshop-client-integration.test.mjs` 与插件测试。
- 重建宿主 bundle：`npm run build:workshop`（`node plugins/dsh-petit-workshop/build.mjs`，写入 `plugins/dsh-petit-workshop/lib/host.js`，需随提交更新）。

路由前缀 `/petit-workshop`、`/api/client/*`、`/api/page/*` 的 JSON 字段与错误码是冻结契约，变更它需要先更新 PRD/ADR 与两边的集成测试。

## 4. 重新生成补丁

在补丁后的上游工作树中把新增文件纳入 diff，再导出到本仓库：

```sh
git add -N .
git diff b334d02681a93476af30f55582883b2c6470b141 > /path/to/dsh-petit-planet/tools/petit-workshop/patches/dsh-edition.patch
```

新版本时把基准提交换成新 tag 的 commit。确认补丁中没有 `node_modules/`、`dist*/`、测试缓存或构建日志；在本仓库运行 `git apply --stat tools/petit-workshop/patches/dsh-edition.patch` 检查文件数变化（不会应用补丁）。

## 5. 重建并审计页面

先更新 `tools/petit-workshop/build-page.mjs` 顶部的 `TAG` 与 `COMMIT`，再执行：

旧工作树提示：`--reuse` 只校验工作树里的提交，**不**校验补丁是否与当前 `dsh-edition.patch` 一致；上一次同步残留的补丁可能仍留在 `/tmp/petit-workshop-build`。换版本或重新应用补丁前先清理该目录，或在其中执行 `git reset -q HEAD && git checkout -- . && git clean -fd`（先取消补丁新增文件的 intent-to-add 状态；`--force` 只丢弃跟踪文件下的本地改动），再去掉 `--reuse` 或使用 `--force` 重建。

```sh
# 首次或全新版本（需要网络克隆上游）
node tools/petit-workshop/build-page.mjs --force
# 已有 /tmp/petit-workshop-build 工作树时复用（校验锁定 commit）
node tools/petit-workshop/build-page.mjs --reuse
# 已经运行过 Vite、只想重新安装 dist-dsh
node tools/petit-workshop/build-page.mjs --reuse --skip-build

node tools/petit-workshop/audit-page-assets.mjs
node tools/petit-workshop/audit-page-assets.mjs --json   # 需要机器可读统计时
```

要求：

- `build-page.mjs` 成功把页面装入 `plugins/dsh-petit-workshop/assets/page/`，不修改共享基线 `/tmp/petit-repo`，并拒绝非锁定 commit。
- 审计必须退出码 0，文本摘要为 `findings: 0` 且 `unreachable files: 0`。脚本检查禁止目录/扩展名/文件名、非占位的禁用功能 chunk、模型/适配器/直播链接/审核/应用安装等代码标记、`index.html` 的 CSP meta 与 `install-offer.js`。失败时修补丁或在审计脚本中补明确定义，**不要**降低审计标准或删除检查。
- 记录新的 `files`/`reachable`/`reachableBytes`/`allBytes` 统计。

## 6. 更新来源记录与文档

提交以下更新，保证数字一致：

- `vendor/petitmaker/UPSTREAM.md`：新 tag、commit、补丁文件数、裁剪清单与同步备注；若许可文件变化，同步替换 `vendor/petitmaker/LICENSE` 与 `NOTICE`。
- `tools/petit-workshop/README.md`：页面文件数/字节数、补丁统计、上游测试结果（文件数与通过数）、审计输出。
- `plugins/dsh-petit-workshop/README.md`（若页面版本、接口或行为有变化）。
- `docs/adr/0011-workshop-vendoring-and-host-storage.md` 的「后续更新」或后果，若体积、许可或补丁规模显著变化。
- `test/workshop-build-audit.test.mjs` 与 `test/workshop-docs.test.mjs` 中若硬编码了文件数/字节数/版本号，按新产物更新前后保持事实一致；不要删除「审计 0 findings」「无 `dsh.client`」「无 `@deepseek-ai/dsh-tools`」「仅两个工具」「无本地监听端口」这些约束断言。

## 7. 测试与提交

```sh
node plugins/dsh-petit-workshop/build.mjs      # 或 npm run build:workshop
node --test plugins/dsh-petit-workshop/test/*.test.mjs
npm run test:workshop                          # 插件测试 + test/workshop-*.test.mjs
npm test                                       # 全仓库测试
node tools/petit-workshop/audit-page-assets.mjs
```

`test/workshop-build-audit.test.mjs` 会在临时目录中重跑根 `build.mjs` 与插件 `build.mjs`，并断言产物与已提交的 `lib/`、`plugins/dsh-petit-workshop/lib/host.js` 逐字节一致；若上游同步改变了构建入口或输出，需要在该测试中确认其临时构建布局仍成立。

最后检查 `git status --short`，只应出现补丁、页面资源、构建产物、来源记录、文档与测试的预期改动；确认没有提交 `/tmp/petit-workshop-build`、`node_modules`、上游源码树或本机地图文件（`map.save.json`、`map.prev.json`）。

## 回退

同步失败或新版本引入审计/测试回归时，把 `TAG`/`COMMIT` 恢复为上一锁定值，还原 `tools/petit-workshop/patches/dsh-edition.patch`、`plugins/dsh-petit-workshop/assets/page/`、`lib/` 与相关来源文档后重新运行审计与测试；不要保留一半的构建产物。
