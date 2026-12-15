# 可行性报告：谷地助理工作区

Status: draft
Feature-Slug: petit-planet-assistant-workspace
评估对象: DSH 0.3.0-rc.1（checkout `/Users/yangcao/Private/Codes/deepseek-harness`）+ dsh-petit-planet 0.1.0

## 一句话结论

三项需求里，**「固定在 $DSH_HOME/planet_assistant」和「会话默认聚焦星布谷地」都能用 DSH 原生能力实现**（前者走 `ctx.workspaceRegistry`，后者走工作区内的 `AGENTS.md`）；**「工作区行图标换成星布谷地 logo」没有原生接口**，只能做客户端 CSS 装饰（非官方、升级需回归）或退一步用标题 emoji，其余两条不需要任何 hack。总工作量约 2～3 天，其中图标一项占一半维护成本。

## 决策记录（2026-12-15 grill 结果）

以下为逐题确认的结论；与后文分析有出入时，以本节为准。

1. **会话身份**：工作区里的会话保持通用 agent；默认游戏语境只靠工作区根的 `AGENTS.md` 承载；v1 不做专用 agent preset。
2. **说明文件**：插件维护 `AGENTS.md` 里一个带标记的托管区块，每次加载时更新该区块；区块外内容归用户；文件缺失则重建。
3. **图标**：客户端按工作区 id 注入 CSS 换行图标；只在拿不到工作区 id 这类可检测失效时降级为标题 emoji；不探测 CSS 是否静默失效。
4. **标题**：默认「谷地助理」；用户改名后插件不再改标题；emoji 降级/恢复只作用于仍是默认标题的记录。
5. **删除**：用户删除工作区后，下次加载重建，并按 cwd 挂回所有匹配会话（含已归档）。
6. **停用/卸载**：保留工作区记录、目录与 `AGENTS.md`，不清理。
7. **全新安装**：先让 DSH 建立自己的默认工作区，再创建「谷地助理」；`workspaceController` 缺失或失败时退回直接创建。
8. **排序**：首次创建排在最前；此后尊重用户排序，不强制拉回。
9. **离题**：不拒绝非游戏问题，照常回答。
10. **失败可见性**：创建或登记失败时在插件面板显示可重试提示，不阻塞其他功能。

## 判定表

| # | 需求 | 判定 | 依赖 | 风险 |
|---|---|---|---|---|
| 1 | 插件启用时自动存在一个工作区，路径固定 `$DSH_HOME/planet_assistant` | ✅ 原生可行 | host 服务 `workspaceRegistry` | 低。非 Web profile 没有该服务，需软失败 |
| 2 | 工作区行前的图标换成星布谷地 logo | ⚠️ 无官方接口 | 客户端 `workspaces` 快照 + 注入 CSS | 中高。依赖 DSH 内部 DOM，随版本可能失效 |
| 3 | 该工作区里的会话默认聚焦星布谷地 | ✅ 原生可行（推荐 AGENTS.md） | `agent-instructions`（dsh-base 默认挂载） | 低。软约束，不是强制 |
| 3b | （可选）更强的助手人格/工具集 | ✅ 可行但**不能按工作区自动生效** | 新增一个 agent preset | 中。需要用户手选，或改成全局默认（影响所有会话） |

## 1. 自动创建固定工作区

### 依据

工作区是宿主侧的一等对象：`ctx.workspaceRegistry` 提供 `create(path, title)`，按 `realpath` 幂等（同一目录再调返回已有记录、不改标题），新建的工作区会被插到列表最前；GUI 通过 `domain/changed` 事件订阅变更，因此插件在运行中创建也会立刻出现在侧边栏。

- 服务与 API：`packages/workspace/workspace/src/index.ts:254,341`；服务名 `workspaceRegistry`（同文件 `:297`，类型声明 `:141`）
- 记录形态：`packages/workspace/workspace/src/spec.ts`（只有 `path/title/sessionIds/createdAt/updatedAt`）
- GUI 实时刷新：`packages/api/workspace-controller/src/feed.ts:66`
- 目录必须先存在：`create()` 对不存在/非目录路径直接拒绝
- `$DSH_HOME` 解析：`packages/util/home-paths/src/index.ts:135`（显式配置 > `$DSH_HOME` > `~/.dsh`；本机 `DSH_HOME=/Users/yangcao/.bluefatfish`）

### 实现要点

1. 用**软依赖**取服务：`ctx.get('workspaceRegistry')` 或 `ctx.inject([...])`，不要写进 `export const inject`。否则在没有 workspace 包的 profile（CLI/headless）里，整个插件会因为依赖不满足而不激活。
2. 路径用同一套解析：`process.env.DSH_HOME`（trim 后非空）→ 否则 `~/.dsh`，再 `path.join(home, 'planet_assistant')`；`mkdir(dir, { recursive: true })` 后再 `registry.create(dir, '谷地助理')`。
3. **只在不存在时写标题**：先按 realpath 在 `registry.list()` 里找同一个 path；有则复用、绝不 `setTitle`（否则用户改名会被覆盖）。`create()` 源码里有一条「`title` 参数可能被移除」的 TODO，所以实现上不要假设标题一定被采用：新建后读回 `workspace.title`，不一致时（仅限刚创建的那条记录）再 `setTitle`。
4. 目录里写 `AGENTS.md`（见第 3 节），**已存在就不覆盖**——它是用户可编辑的说明书。
5. 失败要静默降级：目录建不了、registry 不在、存储未就绪，都只记日志，不影响插件其余功能（面板、工具、路由）。
6. 卸载/禁用时不删记录、不删目录：工作区只是「目录的分组记录」，删掉会把已有会话变成 Ungrouped，且 DSH 的删除不可撤销。文件里的 `AGENTS.md` 保留也无害。

### 「固定」这个词的边界

| 语义 | 支持情况 | 建议 |
|---|---|---|
| 每次插件加载都保证它存在（删了下次启动会重建） | ✅ 天然成立 | 做 |
| 首次创建排在列表最前 | ✅ 新建即置顶 | 做 |
| 用户拖动后仍强制置顶 | ⚠️ 只能用 `insertWorkspaceBefore` 反复纠正，会和用户操作对抗 | 不做 |
| 不可删除（点删就立刻重建） | ⚠️ 没有保护标记；监听 `domain/changed` 立刻重建虽然能做，但会产生新 id、旧会话失去分组，体验更差 | 不做；接受「下次加载重建」 |

注意重建的代价：`create()` 返回的是新记录（新 `WorkspaceId`），之前挂在该工作区下的会话会退化成 Ungrouped；目录和会话日志都还在。这一点要写进用户文档。

## 2. 工作区图标

### 现状：没有这个接口

- 工作区记录里没有 icon 字段（`spec.ts` 的 `workspaceRecord`、`WorkspaceView` 都是 path/title/sessionIds/时间戳）。
- 侧边栏行的图标是写死的：`row.expanded ? <IconFolderOpenRegular /> : <IconFolderCloseRegular />`（`packages/client/ui-workspace/src/client/rows/Rows.tsx:233-238`）。
- slot 表里没有「工作区行 leading」：`packages/client/ui-workspace/src/client/contract/slots.ts:144` 起只有 `sidebar.workspaces`（整块浏览区的 single hole）、会话行 leading/trailing/hover、会话菜单项。
- 选择器弹层里的每个工作区也用同一个文件夹图标（`WorkspacePicker.tsx:148`），且菜单项没有暴露 workspace id 的 DOM 属性。
- DSH 的插件规范要求「不要读别的插件的 DOM、样式或组件源码来估算摆放，选一个已分配空间的 slot」（`dsh-doc/references/ui-plugin.md`）。这里是为装饰而非摆放，但仍属规范外的灰色地带。

### 可选路线

**A. 客户端 CSS 装饰（能做出效果，非官方支持）**

工作区行带有 `data-row-key="workspace:<WorkspaceId>"`（`Rows.tsx:215`），第一个子元素就是图标槽。客户端插件拿到 id 后注入一段样式即可：

```css
[data-row-key="workspace:<id>"] > span:first-child > svg { display: none; }
[data-row-key="workspace:<id>"] > span:first-child {
  background: url(<logo>) center / 14px 14px no-repeat;
}
```

id 有两条来源，都不需要读别人的 DOM 文本：

1. **插件自己的 HTTP 路由**（零耦合，首选）：host 半在创建后把 `{ id, path, title }` 通过已有的 `/petit-planet/api/*` 暴露给浏览器半；
2. 客户端 Cordis 服务 `workspaces`（`getSnapshot()/subscribe()`，`packages/api/workspace-controller/src/client/service.ts`，DSH 的 ui-workspace 注册）。按名字取服务是 DSH 的常规互操作方式，但依赖它的方法与快照形状，属于事实耦合。

按 `path` 匹配（而不是标题）拿 id，用户改名不受影响。

- 稳定性：`data-row-key` 是 DSH 自己的行标识，`AnimatedRows` 和 e2e 都在依赖，比 class 名稳；但「第一个子元素是图标槽」是布局事实，未来加状态点就会错位。
- 覆盖范围：只有侧边栏树。选择器弹层、「Add workspace」等位置仍是文件夹图标。
- 细节：hover 时 `.folder` 会被整体隐藏（`Rows.module.css:161`），装饰会跟着消失，和原生行为一致；收起/展开都生效。
- 生命周期：用 `ctx.effect` 挂 `<style>` 并在 dispose 时移除；工作区被删除后要按新 id 重新注入（订阅快照即可）。
- 结论：**能做出用户看到的效果，但要接受「非官方 + 每次 DSH 大版本回归」**。

**B. 标题前缀 emoji（零风险折中）**

把标题设成 `🌳 谷地助理`。视觉上能一眼区分，但严格说没有「替换 icon」，且不满足设计意图。

**C. 给 DSH 提上游需求（最干净）**

两个等价诉求，任选其一：`Workspace` 记录加 `icon`（或 badge 资源引用）；或给 `sidebar.workspaces` 增加一个工作区行 `leading` slot。做了之后第三方插件零 hack。这个要排期，不在我们控制内。

**建议**：先按 A 打样（0.5～1 天，含在 GUI 里截图验收），同时把 B 作为降级开关（拿不到 `workspaces` 快照时用标题前缀）；C 作为长期方案记进 ADR。

## 3. 会话默认聚焦星布谷地

### 关键事实

- 在该工作区新建的会话，cwd 就是工作区目录：浏览器侧只传 `workspaceId`（`packages/client/ui-workspace/src/client/navigation.ts:251-266`），Host 在 `packages/api/session-controller/src/commands.ts:124-137` 把 `cwd` 解析成 `workspace.path` 并把会话 attach 回该工作区。
- DSH 会为该会话自动加载「项目指令链」：从项目根（默认标记 `.git`，**找不到时就用当前 cwd**）一路到 cwd 的 `AGENTS.md` / `CLAUDE.md`，外加用户级 `$DSH_HOME/AGENTS.md`。所以 `$DSH_HOME/planet_assistant/AGENTS.md` 只对该目录的会话生效，不需要任何代码（`packages/context/agent-instructions/src/config.ts`、`files.ts:276-293`；dsh-base 默认挂载）。
- **没有「按工作区默认的 agent preset」**：默认 preset 是全局设置（`agent-preset-registry` 的 `default` / `selectedDefault`）；工作区的 New Session 按钮传的是 `startSession(workspaceId)`，不带 preset（`WorkspaceBrowser.tsx:346`）；composer 上的临时选择是内存态、全局、用一次就清（`ui-agent-preset/src/client/seat-store.ts`）。
- 插件现有的 `planet_*` 工具是宿主级注册，**所有会话都能用**，与工作区无关（本会话的工具列表里就能看到它们）。

### 方案对比

| 方案 | 自动生效 | 强度 | 成本 | 评价 |
|---|---|---|---|---|
| **AGENTS.md**（工作区根） | ✅ 每个会话首个请求即加载 | 软约束（指令） | 极低：写一个文件 | **推荐做默认聚焦** |
| 新增 agent preset「谷地助理」 | ❌ 需要用户手选（或设为全局默认） | 中：人格 + 精选工具 + 专属 skill | 中：bundle patch 加一条 preset 行 | 做「可选强化」，不做默认 |
| 工作区本地 skill `.dsh/skills` | ⚠️ 会自动出现在该目录会话的技能目录里，但要模型主动加载 | 中 | 低 | 可选：把「赚大钱/钓鱼」等攻略做成 skill |
| host 侧 `agent/created` + `agent.ctx.systemPrompt.section` 按 cwd 注入 | ✅ | 软约束，且对用户不可见 | 中高：多一套生命周期，还得和 AGENTS.md 去重 | 不推荐，除非要「不可编辑的强制提示」 |
| 客户端 monkey-patch `startSession` 强塞 preset | ✅ | 中 | 低 | 不推荐：改别人的服务实现，升级必炸 |

### 推荐：AGENTS.md 承担「默认聚焦」，preset 承担「可选强化」

`$DSH_HOME/planet_assistant/AGENTS.md` 草稿（正文落在插件维护的托管区块里；区块外用户内容保留）：

```markdown
# 谷地助理（星布谷地）

你在这个工作区里的默认身份是《星布谷地》的谷地助理。用户的问题绝大多数与这款游戏有关。

- 先查再答：图鉴内容（动物/植物/菜肴/家具/服饰/发型/露卡果实/杂物/友邻）先用 planet_codex_search、
  planet_codex_entry 查证；玩法与收益先查 planet_dough_guide / planet_fishing_guide / planet_flower_guide。
  不要凭印象编造条目、价格或机制。
- 分清两类问题：「游戏里有什么」（查图鉴，不依赖绑定）与「我的角色怎么样」（插件面板的档案数据）。
  未绑定时直说没绑定，引导扫码，不要拿空数据当结论。
- 社区实测数字（刷新时间、闪光鱼概率等）标注「实测，可能随版本变化」；官方口径优先。
- 回答用中文，先结论后依据；价格只给量级与倍率，具体物品让用户在图鉴里查。
- 不确定就说不确定。
```

为什么不用 preset 做默认：

1. DSH 没有「工作区 → 默认 preset」的连接点，唯一能自动的办法是把它设成全局默认，会污染用户所有会话；
2. AGENTS.md 是官方加载路径，用户能看见、能改，且对「从侧边栏、从选择器、从快捷键」开的会话一视同仁；
3. preset 的价值主要在人格与工具集，而工具已经全局可用，收益递减。

如果用户明确要「更强的助手人格」，再加 preset：在插件 `cordis.patch.yml` 里 `insert` 一条 `@deepseek-ai/dsh-agent-preset` 行（形状照 `packages/bundle/web-app/presets/standard.patch.yml`：`persona` + 选定的工具 + `skill-filesystem`），id 形如 `petit-planet-assistant`。**记得在 AGENTS.md 里写一句「想要更强约束时在预设芯片选择谷地助理」**，否则没人知道它存在。

如果希望它连「coding agent」这层身份都不是（去掉 plan mode、只留游戏相关工具），那就只能靠 preset——而 preset 恰好无法按工作区默认生效，这是 DSH 当前的结构性缺口。折中做法：插件在侧边栏提供一个自己的入口，调用客户端服务 `uiWorkspace.startSession(workspaceId, { agentPreset: 'petit-planet-assistant' })`（服务名与接口见 `packages/client/ui-workspace/src/client/navigation.ts:175-208`），让「从插件入口开」的会话跑强预设；工作区自己的 New Session 仍走默认。这样不改 DSH、也不影响别处，代价是多一个入口概念。

### 关于「强制」

即使用 AGENTS.md，模型仍可能跑偏；若要做硬约束，只有两条路：(a) 把预设设成全局默认（影响面大）；(b) host 端按 cwd 注入 system prompt 段（对用户不可见、和 AGENTS.md 内容重复）。建议先用软约束观察，不建议一上来就上强制。

## 4. 落地顺序与工作量

| 阶段 | 内容 | 估时 |
|---|---|---|
| P0 | host：解析 DSH_HOME → mkdir → 幂等 create（不覆盖标题）→ 首建时写 AGENTS.md；`ctx.effect` + 软依赖；单测（mock ctx：registry 缺失/已存在/新建/写文件失败） | 0.5～1 天 |
| P0 验收 | 重启 GUI 看工作区出现在最前；在该工作区新开会话问「今天先做什么/青百合怎么出」，确认先调工具、不编造 | 0.5 天 |
| P1 | 可选 preset「谷地助理」+ AGENTS.md 里的使用提示 | 0.5 天 |
| P2 | 图标装饰（客户端注入 CSS，从插件自己的 API 取 id，dispose 清理；客户端半要在启动时就 apply，必要时声明 `dsh.client.immediately`）+ emoji 降级开关 + 截图验收 | 0.5～1 天 |
| P3（可选） | 工作区本地 skill（`.dsh/skills/...`）把攻略收进来 | 0.5 天 |
| 长期 | 向 DSH 提 workspace icon / leading slot / per-workspace preset | — |

## 5. 风险清单

1. **图标依赖内部 DOM**：`data-row-key` + 子元素顺序不是公开契约；DSH 改侧边栏行结构就失效（失效表现是「图标不换」，不会崩）。
2. **图标覆盖不全**：选择器弹层、添加目录流程里的条目仍是文件夹；用户若从那里选，观感不一致。
3. **工作区删除/重建**：新 id 使 CSS 选择器指向旧记录；必须订阅快照重注入，否则图标丢。重建后按 cwd 挂回旧会话，挂回失败时它们留在 Ungrouped。
4. **profile 差异**：非 Web/无 workspace 包的 profile 下插件不能因此不激活；`workspaceRegistry` 必须软取。
5. **`$DSH_HOME` 不固定**：不同部署（本机是 `~/.bluefatfish`）必须走运行时解析，不能写死 `~/.dsh`。
6. **AGENTS.md 归属**：插件拥有带标记的托管区块并随版本更新；用户在区块内手改的内容会被覆盖，区块外不受影响；文件或标记被删后下次加载会重新补上。与用户已有 `~/.agents/AGENTS.md`、`$DSH_HOME/AGENTS.md` 并存，内容去重由 DSH 做。
7. **软约束不是强制**：模型仍可能不查工具就答；需要在验收里用几个典型问题压测。
8. **升级回归**：插件声明 `engines.dsh >= 0.3.0-rc.1`；`workspaceRegistry.create` 的 `title` 参数上游已标记可能移除（源码 TODO），实现里要做「创建后确认标题」而不是假设。
9. **卸载后残留**：工作区记录、目录、AGENTS.md 都会留下；这是有意为之（不破坏用户数据），文档里要说明。

## 6. 验收清单（实现后跑一遍）

- [ ] 全新 profile 启用插件 → 侧边栏出现「谷地助理」，位置在列表最前，路径为 `$DSH_HOME/planet_assistant`
- [ ] 在该工作区新建会话 → 系统提示里出现 `Instructions from: AGENTS.md`；项目指令链只有该目录这一份（用户级 `$DSH_HOME/AGENTS.md`、`~/.agents/AGENTS.md` 另算）
- [ ] 提问「星布谷地今天上线先做什么」→ 先调 `planet_dough_guide`，回答里的数字能对得上快照
- [ ] 提问「青百合怎么杂交出紫霞百合」→ 先调 `planet_flower_guide`，不编造配方
- [ ] 重命名工作区 → 标题和图标都不受影响（路径未变）
- [ ] 改 AGENTS.md 托管区块外的内容 → 重启后保留；改区块内内容 → 被插件默认说明替换
- [ ] 删除工作区 → 下次启动重建，并按 cwd 挂回旧会话（含已归档），图标仍正确
- [ ] 卸载/禁用插件 → 工作区与会话不受影响，插件其余界面正常消失
- [ ] 非 Web profile（无 workspaceRegistry）→ 插件其余功能不报错
- [ ] 视觉：侧边栏行图标是星布谷地 logo；hover 时与原生行为一致（图标让位给展开箭头）

## 7. 已拍板事项

1. **图标**：A（CSS 装饰）+ 可检测失效时降级为标题 emoji。
2. **「固定」**：删除后下次加载重建并挂回旧会话，不做删除拦截。
3. **聚焦强度**：先用 AGENTS.md 软约束，v1 不做「谷地助理预设」。

## 附：证据索引（均在 DSH checkout）

- 工作区服务/记录：`packages/workspace/workspace/src/index.ts`（254、297、341）、`spec.ts`、`types.ts`
- GUI 工作区订阅：`packages/api/workspace-controller/src/feed.ts:66`、`src/client/service.ts`
- 工作区行渲染与行标识：`packages/client/ui-workspace/src/client/rows/Rows.tsx:215,233-238`
- 工作区 slot 表：`packages/client/ui-workspace/src/client/contract/slots.ts:144`
- 新建会话的 cwd 与 preset 传递：`packages/client/ui-workspace/src/client/navigation.ts:38,251-266`、`rows/WorkspaceBrowser.tsx:346`
- 指令文件加载：`packages/context/agent-instructions/src/config.ts`、`files.ts:276-293`
- 预设声明与默认：`packages/preset/agent-preset-registry/README.md`、`packages/bundle/web-app/presets/standard.patch.yml`
- 用户级/项目级技能根：`packages/skill/skill-filesystem/README.md`（项目根同 `.git` 规则，无 `.git` 用 cwd）
- 按 agent 注入提示段的接口：`packages/core/system-prompt/src/index.ts:595`、`packages/core/agent/src/runtime-types.ts:291`
- DSH_HOME 解析：`packages/util/home-paths/src/index.ts:135`
