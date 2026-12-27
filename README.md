# dsh-petit-planet

[DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 的《星布谷地》插件。

[English](README.en.md) | 简体中文

> 把《星布谷地》的档案、图鉴、攻略、市集和工坊地图装进 DSH 右侧栏；再配一个「谷地助理」工作区，让 Agent 用工具直接查资料、看行情、改地图。

![谷地助理交互](images/assistant-chat.png)

## 亮点：谷地助理

启用插件后，DSH 会自动准备一个名为 **谷地助理** 的工作区（`$DSH_HOME/planet_assistant`），并在其中的 `AGENTS.md` 写入一段托管的使用说明。它仍然是一个通用 Agent 会话，只是默认带着《星布谷地》的语境，知道什么时候该用哪些工具。

- **直接查图鉴与 wiki**：搜索 3051 条图鉴、读取条目详情、按分类浏览，或刷新本地图鉴快照。
- **直接读攻略**：鲜花杂交、钓鱼大师、赚大钱、星海旅行，问答与面板页面使用同一份数据。
- **直接看星海联机信息**：按物品名查询星海菜市、格连商店、寄售与蓝图里的公开星空码和价格。
- **直接用对话改工坊地图**：Agent 通过工具在 PetitMaker 编辑器中执行操作脚本，调用时自动打开工坊页面；页面保持打开即可继续编辑，脚本失败会自动回滚。
- **12 个 Agent 工具**：图鉴、攻略、联机、工坊能力全部开放为 `planet_*` 工具，不只服务于侧边栏 UI。

在「谷地助理」里可以直接这样问：

- 「帮我查一下现在哪些星球在寄售龙血木」
- 「渔场怎么建更高效？」
- 「在车站门口设计一个格连商店和周边广场，并更新到工坊地图上」

### 攻略问答联动

![攻略问答](images/guide-qa.png)

### 用自然语言改工坊地图

![谷地工坊](images/workshop.png)

### 图鉴与市集

<img src="images/codex.png" alt="图鉴" width="360"> <img src="images/online.png" alt="市集" width="360">

## 功能

插件在 DSH 右侧栏提供一个面板，分为五个页签：

### 档案

- 通过米游社 App 扫码绑定账号，扫码不可用时支持手动粘贴 Cookie。
- 展示入住天数、露卡树等级、友邻、房屋评分与万象收藏进度，以及友邻名册。
- 单个分区失败不会拖垮整个面板；绑定失效时会引导重新绑定。
- 一个 DSH 安装只持有一份绑定；登录态只保存在本机。星海联机查询不需要绑定账号，好星友市集复用这份绑定。

### 图鉴

- 随包基线包含 3051 条图鉴（3033 条物品与 18 位友邻），分为家具、服饰、妆容、发型、生物、植物、菜肴、露卡果实、杂物、种植材料、友邻共 11 个分类。
- 支持关键词搜索、分类/子类筛选、条目详情，包括烹饪原料、购买价与售价、采集分布、友邻喜好等字段。
- 数据由 `planet_wiki` 公测图鉴、BWIKI 星布谷地图鉴与游戏数据合并；可通过面板或 `planet_codex_refresh` 工具刷新本地覆盖快照，也可以清空覆盖回到随包基线。
- 图鉴只回答「游戏里有什么」，不需要绑定账号；「我的角色怎么样」由档案回答。

### 攻略

包含四个模块，数据与 Agent 工具共用：

- **鲜花杂交**：14 个花种的花色阶梯、配方、自交、培育链与摆法。
- **钓鱼大师**：解锁链路、五类水域鱼点、渔场搭建参数、高价鱼与料理增益。
- **赚大钱**：每日顺序、一次性开局收入、循环收益与长线收益路线。
- **星海旅行**：解锁、分区、地区与星屿，以及星屿在普通/丰富/丰饶三态下的产出。

### 市集

- **好星友市集**（默认）：复用档案页的米游社绑定，展示自己当前的作物、种子和格连商店商品，下方是官方菜市看板、商店看板与刷新倒计时。
- **一键上架**：预览确认后，可把当前整板的作物、种子和商店商品同时发布到好星友市集与星布终端；两边分别返回结果，失败或结果未知时不会自动重试。
- **星海菜市 / 格连商店 / 寄售 / 星蓝图 / 心愿蹲货**：只读查看星布终端（[xbgdtool.com](https://xbgdtool.com)）的公开数据；支持按 8 位星空码或物品名称搜索，查看当前有货的星球、价格、留言与更新时间。
- 心愿蹲货是本机心愿单：标记物品后，在打开市集页或手动刷新时查询格连商店与寄售是否有货。
- 好星友市集来自米游社活动页的非公开接口，可能随官方调整变化；发布内容会公开可见，请先预览确认。星布终端数据由玩家社区整理，非官方；星空码可能已被主人关闭或失效。当前只覆盖国服。

### 工坊

- 基于开源项目 [PetitMaker](https://github.com/Stry233/PetitMaker) 的 DSH 版地图编辑器，支持 2D/3D 查看与编辑星球布置。
- 与侧边栏的档案、图鉴、攻略、市集并列，是面板的第五个分区。
- 谷地助理可以通过 `planet_workshop_guide` 与 `planet_workshop_run_script` 读写地图；脚本只能编辑地图，不能调用应用动作或命令，失败自动回滚。

## Agent 工具

启用插件后，DSH 会注册以下 12 个工具：

| 工具 | 用途 |
| --- | --- |
| `planet_codex_search` | 按关键词、分类或子类搜索图鉴条目；菜肴可以按原料或旧名反查 |
| `planet_codex_entry` | 读取单个图鉴条目的完整资料（含烹饪原料、价格、分布、友邻喜好等） |
| `planet_codex_catalog` | 列出图鉴分类、每类条目数、子类与快照版本 |
| `planet_codex_refresh` | `start` 开始后台刷新本地图鉴，`status` 查询进度，`reset` 清空本地覆盖 |
| `planet_flower_guide` | 查询花种配方、花色培育链，或两株花色配出的结果 |
| `planet_flower_rules` | 查询鲜花杂交通用规则与五种摆法 |
| `planet_fishing_guide` | 查询钓鱼解锁、水域鱼点、渔场参数、高价鱼、收集里程碑 |
| `planet_dough_guide` | 查询「赚大钱」的每日顺序、一次性收入、循环与长线路线 |
| `planet_starsea_guide` | 查询星海旅行规则、地区摘要与星屿三态产出 |
| `planet_online_codes` | 按物品名查询格连商店、寄售与星海菜市的星空码与行情 |
| `planet_workshop_guide` | 读取工坊脚本语法、规则、能力目录等指南 |
| `planet_workshop_run_script` | 在工坊地图编辑器中执行操作脚本（失败自动回滚） |

「谷地助理」工作区的 `AGENTS.md` 会说明这些工具的用途与注意事项。其他会话同样可以调用这些工具；具体权限由 DSH 的 Agent 工具设置决定。

## 安装

要求：

- DeepSeek Harness `>=0.3.0-rc.1`（声明在 `engines.dsh`）
- Node.js `>=20`
- 支持右侧栏的 Web profile

从 npm 安装：

```sh
dsh plugin add dsh-petit-planet
```

插件版本发布时间不足 24 小时时，DSH 可能不会自动选择它，请显式指定版本：

```sh
dsh plugin add dsh-petit-planet@0.2.0
```

也可以直接从 GitHub 安装（仓库已提交构建产物 `lib/`）：

```sh
dsh plugin add github:danielcy/dsh-petit-planet
```

本地开发安装：

```sh
git clone https://github.com/danielcy/dsh-petit-planet.git
cd dsh-petit-planet
npm install
npm run build
dsh plugin add .
```

安装后在 DSH 右侧栏打开「星布谷地」面板；工作区列表里会出现「谷地助理」。首次执行工坊工具时，DSH 会自动打开工坊页面。

## 数据来源与声明

- 本项目是非官方玩家工具，与米哈游、《星布谷地》官方无关；游戏内名称、图片等版权归其权利人所有。
- 图鉴数据来自 `planet_wiki` 公测图鉴、BWIKI 星布谷地图鉴与游戏数据；攻略配方、渔场参数与价格来自社区整理或玩家实测，可能随版本变化，请以游戏内为准。
- 好星友市集来自米游社活动页的非公开接口，复用现有绑定换取短期活动登录态；活动登录态只保存在宿主内存。
- 星海联机数据来自星布终端（xbgdtool.com），由玩家社区维护，非官方。
- 发布到好星友市集会以你的账号公开内容，请在预览确认后再提交；星布终端发布为匿名公开写入。
- 角色数据通过米游社接口读取，登录态只保存在本机；插件不会上传你的凭证。

## 开发

```sh
npm install
npm run build      # 构建 lib/host.js、lib/client.js 与工坊页面
npm test           # 运行 node:test 测试
```

- 领域词汇见 [CONTEXT.md](CONTEXT.md)，架构决策见 [docs/adr/](docs/adr/)。
- 工坊页面的构建说明见 [tools/petit-workshop/README.md](tools/petit-workshop/README.md)。

## 许可证

本项目代码采用 [MIT](LICENSE)。

工坊页面包含基于 [PetitMaker](https://github.com/Stry233/PetitMaker) 的资源，按 FSL-1.1-ALv2 授权并保留上游声明；详见 [vendor/petitmaker/LICENSE](vendor/petitmaker/LICENSE) 与 [vendor/petitmaker/NOTICE](vendor/petitmaker/NOTICE)。
