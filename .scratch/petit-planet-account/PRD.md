# PRD：星布谷地账号绑定与星球档案

Status: needs-triage
Feature-Slug: petit-planet-account

## Problem Statement

在 DSH 里工作时，我想确认自己的星布谷地角色状态（今天入住第几天、露卡树几级、万象收藏收了多少、来了哪些友邻），但现有路径很别扭：要切到米游社 App，进「我的 → 战绩卡」，信息散在几屏里，而且只能看到四个汇总数字，看不到收藏分类和友邻名单。

如果想把这件事做成插件，第一道门槛是账号：米游社没有对第三方开放的 OAuth，社区里的方案要么让人去浏览器 F12 里翻 Cookie，要么依赖一条最近刚被米哈游改坏的 stoken 链路。大多数用户卡在这一步就放弃了。

同时，星布谷地的视觉是它体验的一部分——手绘星空、奶油金、圆角贴纸。如果插件只是把接口数据平铺成表格，它会像一张监控面板，而不是这个游戏的一部分。

## Solution

在 DSH 会话右上角放一个 28×28 的圆形星布谷地图标按钮，点击拉出右侧栏，里面是「星球档案」：

- **没绑定时**：一块星空头图 + 奶油卡片，卡片里是米游社二维码，旁边三步说明；手机扫一下确认，卡片翻转成档案。扫码不可用时，下方折叠着「手动粘贴 Cookie」的兜底入口。
- **绑定后**：拱门头像（米游社头像 + 奶白粗描边 + 金色细环）压在雪景头图上，下面是昵称、星系名、UID 与服务器；紧接着四枚数据胶囊（入住天数 / 露卡树 / 友邻 / 房屋评分）；再往下是万象收藏的环形总分与分类进度条；最后是友邻头像贴纸墙。
- **数据不完整时**：逐级降级——角色主页 → 战绩卡 → 空状态；每个分区单独标注来源、单独显示占位，不拖垮整个面板。顶部永远显示「更新于 xx:xx」，失败时保留上一次成功的数据并标灰。

所有凭证只存在本机，只发往米哈游域名，不经过任何第三方。

## User Stories

1. 作为 DSH 用户，我想在会话右上角看到一个星布谷地图标按钮，这样我不用切窗口就能进入我的星球。
2. 作为 DSH 用户，我想让这个按钮和已有的插件按钮并排且高度一致，这样工具区不会显得参差。
3. 作为 DSH 用户，我想点击按钮后右侧栏直接打开并展示星布谷地界面，这样我不需要再找入口。
4. 作为第一次使用的用户，我想在面板里直接看到米游社二维码，这样我不用打开开发者工具找 Cookie。
5. 作为第一次使用的用户，我想看到「打开米游社 App → 扫一扫 → 确认登录」的三步说明，这样我知道下一步做什么。
6. 作为第一次使用的用户，我想在扫码后几秒内看到面板自动变成档案，这样我不用手动点「我已扫码」。
7. 作为第一次使用的用户，我想在二维码过期时看到明确提示和一键刷新，这样我不会对着死码发呆。
8. 作为第一次使用的用户，我想在扫码失败时看到一个折叠的「手动粘贴 Cookie」入口，这样我还有兜底路径。
9. 作为手动粘贴 Cookie 的用户，我想在粘贴后立刻知道是否有效，这样我不用猜绑定有没有成功。
10. 作为已绑定的用户，我想在面板顶部看到自己的米游社头像，这样我知道当前是哪个账号。
11. 作为已绑定的用户，我想看到昵称、星系名、UID 与服务器，这样我能确认数据对应的是正确的角色。
12. 作为已绑定的用户，我想看到入住天数、露卡树等级、友邻数量、房屋评分四个数字，这样我一眼就知道角色状态。
13. 作为已绑定的用户，我想看到万象收藏的总分与整体完成度，这样我知道自己离全收集还有多远。
14. 作为已绑定的用户，我想看到万象收藏各分类的进度条，这样我知道该补哪一类。
15. 作为已绑定的用户，我想看到友邻的头像与名字，这样我能想起还有谁没遇到。
16. 作为已绑定的用户，我想知道每块数据来自角色主页还是战绩卡，这样数据对不上时我知道该信哪个。
17. 作为已绑定的用户，我想看到「更新于」时间，这样我知道数据是不是刚拉的。
18. 作为已绑定的用户，我想点一下就刷新，这样我做完任务回来能看到新进度。
19. 作为已绑定的用户，我想在刷新失败时仍看到上一次的数据（标灰），这样面板不会突然空白。
20. 作为已绑定的用户，我想在某个分区没有数据时只看到该分区占位，这样其他数据仍然可读。
21. 作为登录态过期的用户，我想看到「登录已失效，请重新绑定」而不是一句冷冰冰的错误码，这样我知道该怎么办。
22. 作为登录态过期的用户，我想一键重新扫码，这样不用先解绑再绑。
23. 作为已绑定的用户，我想在设置里解绑，这样我能换一个米游社账号。
24. 作为已绑定的用户，我想在解绑时被二次确认，这样我不会误触清掉登录态。
25. 作为注重隐私的用户，我想知道凭证只存在本机、只发给米哈游，这样我敢扫码。
26. 作为注重隐私的用户，我想在界面上看不到完整的 Cookie 值，这样截图分享时不会泄露。
27. 作为深色主题用户，我想面板在深色模式下仍然可读，这样夜晚使用不刺眼。
28. 作为浅色主题用户，我想面板在浅色模式下仍然保持星布谷地的奶油金质感，这样它不像外来组件。
29. 作为窄屏用户，我想面板内容跟随侧栏宽度自适应，这样不会出现横向滚动。
30. 作为使用键盘的用户，我想能用 Tab 聚焦入口按钮并用 Enter 打开面板，这样我不必用鼠标。
31. 作为使用读屏的用户，我想入口按钮有「星布谷地」的可访问名称，这样我知道它是什么。
32. 作为演示者，我想在没绑定时也能看到完整的视觉设计（头图、卡片、按钮状态），这样我能展示插件。
33. 作为开发者，我想在数据接口不可用时看到可复制的诊断信息（retcode / message / 时间），这样我能判断是账号问题还是接口问题。
34. 作为开发者，我想在面板打开时只发一次聚合请求，这样不会触发米游社频控。
35. 作为开发者，我想在日志里看到的 Cookie 是脱敏的，这样排查问题不会泄露凭证。

## Implementation Decisions

### 模块划分

按「深模块」拆分：接口小、内部复杂、可脱离 UI 单测。

1. **passport（扫码会话状态机）**：只管二维码与登录态的生命周期，不认识游戏数据。
   - `startQrLogin()` → `{ ticket, qrPayload, expiresAt }`
   - `pollQrLogin(ticket)` → `{ state: 'pending' | 'scanned' | 'confirmed' | 'expired', credentials? }`
   - `loadCredentials()` / `saveCredentials(creds)` / `clearCredentials()`
   - 状态迁移是纯函数，时间通过参数注入，便于测试过期与轮询边界。

2. **miyoushe（签名与请求归一化）**：唯一知道米哈游 URL、DS 签名、retcode 语义的模块。
   - `createMiyousheClient({ cookie, device, region })`
   - `getGameRoles()`、`getRoleProfile(uid)`、`getArchiveIndex(uid)`、`getRecordCard()`、`getUserProfile(uid)`
   - 失败统一抛 `MiyousheError { kind: 'auth' | 'empty' | 'network' | 'server', retcode, message }`，`kind` 由 retcode 映射（`-100` → `auth`，`data` 为空 → `empty`）。
   - DS：国服用 salt `xV8v4Qu54lUKrEYFZkJhB8cuOh9Asafs`、`x-rpc-client_type: 2`、`x-rpc-app_version: 2.118.1`；战绩卡走 web 签名 `salt=7a047e46eadd8693f09513e55bdf6bd8&t&r`。签名函数接受固定 `t/r`，签名结果可断言。

3. **archive（聚合与降级）**：把三个接口拼成一份可渲染的档案，并决定每段的来源与状态。
   - `loadArchive(client, { now })` → `{ identity, metrics, codex, neighbors, sources, fetchedAt, issues[] }`
   - 降级顺序：角色主页成功 → `source: 'profile'`；失败则试战绩卡 → `source: 'card'`；都失败 → 对应 section `status: 'unavailable'`。
   - 不做缓存，也不做轮询；调用方（面板）决定何时调用。

4. **panel（客户端界面）**：三个顶层状态 `binding | ready | degraded`，内部按「头图 / 数据胶囊 / 收藏进度 / 友邻贴纸墙」分区；每个分区自带 `source` 标注与失败占位。

5. **entry（入口按钮）**：`conversation.session.header.utilities` slot 里的 28×28 圆形图标按钮，点击 `sidebarRight.openTab('petit-planet')`。

### 接口契约

| 用途 | 端点 | 关键参数 |
|---|---|---|
| 扫码创建 | `POST https://passport-api.miyoushe.com/account/ma-cn-passport/web/createQRLogin` | header `x-rpc-app_id: bll8iq97cem8`、`x-rpc-device_id` |
| 扫码轮询 | `GET .../account/ma-cn-passport/web/queryQRLoginStatus` | `ticket`、`app_id` |
| 角色列表 | `GET https://api-takumi.mihoyo.com/binding/api/getUserGameRolesByCookie` | `game_biz=hyg_cn` |
| 角色主页 | `GET https://api-takumi.mihoyo.com/event/game_record_hyg/api/hyg/role/basicInfo` | `uid`、`region=prod_gf_cn` |
| 收藏与友邻 | `GET https://api-takumi.mihoyo.com/event/game_record_hyg/api/hyg/index` | `uid`、`region=prod_gf_cn` |
| 战绩卡 | `GET https://api-takumi-record.mihoyo.com/game_record/app/card/wapi/getGameRecordCard` | `uid`（米游社 UID） |
| 米游社资料 | `GET https://bbs-api.miyoushe.com/user/wapi/getUserFullInfo` | `uid`，可免 DS |

- 扫码确认后从 `queryQRLoginStatus` 的响应头取 `account_id`、`mid`、`ltoken_v2`、`cookie_token_v2`，组装 Cookie；`ltoken_v2` 是记录接口的主要凭证。
- 记录接口请求头统一带 `Cookie`、`DS`、`x-rpc-client_type: 2`、`x-rpc-app_version`、`Referer: https://act.mihoyo.com/`。
- 字段映射：`nickname`、`galaxy_name`、`planet_tree_level`、`cumulative_login_days`；`npc_list` → 友邻数；`codex.codex_score`、`codex.total_progress{cur,total,percent}`、`codex.list[{name,cur,total}]`；战绩卡统计项取「房屋评分」。
- 所有请求超时 10 秒；HTTP 非 2xx 与 retcode 非 0 都归一到 `MiyousheError`。

### 存储与安全

- 凭证走 DSH 的 credentials 服务，key `petit-planet`，字段 `accountId`、`mid`、`ltokenV2`、`cookieTokenV2`、`ltuidV2`、`boundAt`。
- 不写进 profile 配置文件，不写日志明文；错误日志只保留 `retcode` 与脱敏后的 UID。
- Host 路由前缀 `/petit-planet/api`，每个请求都走 DSH 的连接鉴权；只接受本机来源。

### 界面

- 入口按钮 28×28，圆形裁切官方 icon（去掉底部 miHoYo 条），hover 时金色描边 + 1px 上浮，focus-visible 用 DSH 焦点环。
- 面板 tab 标题「星布谷地」，图标沿用圆形图标；打开时自动拉取一次。
- 色板：星空底 `#1B2B4A` / `#12233C`，奶白 `#FBF3E2`，金 `#F5C84B` / `#D3BC8E`，暖橙棕 `#B57731`，蓝 `#8FD3E8` / `#556AD0`。
- 圆角：卡片 20–24px，胶囊 999px，按钮 14px；描边 1.5px；阴影柔和、低对比。
- 字体：标题用圆润粗体（系统可用字体兜底：`"PingFang SC"` 600/700），数字用等宽或圆体，不引入外部字体文件。
- 头图使用官方雪景 KV 的裁切/虚化版本；未绑定时降低不透明度作为背景。
- 动效克制：绑定成功时卡片翻转一次，数据加载用骨架屏，不做持续动画。

### 素材

官方字标、雪景 KV、App 图标打包进插件；仅用于个人展示，若后续公开发布需换成自制或授权素材。

## Testing Decisions

好测试的标准：只断言外部行为——给定 HTTP 响应或给定凭证，模块返回什么、界面进入什么状态；不断言内部函数调用顺序，不 mock 私有实现。

- **passport 状态机**：pending → scanned → confirmed 的正常迁移；过期；轮询期间网络失败不改变状态；确认后凭证完整。
- **DS 签名**：固定 `t`、`r`（和 body/query）时输出固定字符串；两种 salt 各一条；缺失参数时抛错。
- **miyoushe 客户端**：`-100` → `auth`；`data: null` → `empty`；超时 → `network`；正常响应 → 归一化后的领域对象（昵称、天数、分类列表）。
- **archive 降级矩阵**：主页成功；主页失败 + 战绩卡成功；两者都失败；收藏接口单独失败但主页成功。断言每段的 `source` 与 `status`。
- **格式化**：天数、百分比、UID 脱敏的纯函数用例。
- **组件测试**：未绑定 / 扫码中 / 已绑定 / 降级四种面板状态；分区占位不遮挡其他分区；按钮的可访问名称。
- **集成测试**：本地起一个假 passport + 假记录接口（fixture JSON），跑「创建二维码 → 轮询确认 → 拉档案 → 渲染」整条链路，不打真实米游社。
- 不把真实账号 Cookie 放进任何测试或 CI。

## Out of Scope

- 国际服（`hyg_global`、HoYoLAB 域名与另一套 app_id）。
- 多账号切换；换号只做解绑重绑。
- 签到、米游币、兑换码等任何写操作。
- 米游社社区内容（帖子、动态、关注）。
- 图鉴每一件物品的明细列表，只做分类进度。
- 定时轮询、后台推送、桌面通知。
- 移动端专门布局（跟随侧栏宽度自适应即可）。
- 战绩卡分享图导出。

## Further Notes

- 三个记录接口都实测存在且要求登录（伪造 Cookie 返回 `-100`），但字段完整度只有真实账号能验证；这正是分层降级存在的原因。首个实现里程碑应先跑一次真机扫码，确认 `queryQRLoginStatus` 是否稳定下发 `ltoken_v2`。
- 米游社在 2026-11 调整过 stoken 链路（`getCookieAccountInfoBySToken` 恒返 `-464`），本方案刻意绕开；若将来要做签到，需要另立 ADR 走 App 扫码 + exchange。
- 接口事实参考自开源社区插件 Planet-Plugin（AGPL-3.0），仅用于确认端点、参数与字段名；实现代码从零编写，不复制其源码。
- 官方素材（字标、KV、icon）版权归米哈游；插件若公开发布，需要替换素材或取得授权。
- 相关文档：`CONTEXT.md`（术语）、`docs/adr/0001-miyoushe-web-qr-login.md`（绑定方式决策）。
