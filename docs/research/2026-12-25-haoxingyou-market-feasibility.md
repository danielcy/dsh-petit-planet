# 好星友市集接入可行性调研

日期：2026-12-25  
范围：国服（`hyg_cn`）  
对象：[好星友市集活动页](https://act.mihoyo.com/planet/event/e20261204market-r3pqf8/index.html?game_biz=hyg_cn)

## 结论

**技术上可行，且可以直接复用现有的米游社扫码绑定，不需要为市集另做一套账号或扫码流程。**

现有绑定已经包含米游社通行证 Cookie 和所选游戏角色 uid，只差一步官方角色绑定：用现有 Cookie 向 `/common/badge/v1/login/account` 换取 `e_hyg_token`，之后即可读取该角色自己的 `shop/home` 数据和公共 `market/list`。本机实测中，2026-12-17 建立的绑定在 2026-12-25 仍可完成换票并通过读取，返回的角色 uid 与绑定一致。

建议第一阶段只做**只读**接入：

1. 在现有账号绑定之上懒换取并缓存 `e_hyg_token`，不改变扫码主流程。
2. 先接“我的市集”：当前作物、种子、商品、价格与刷新倒计时。
3. 暂不接发布、上传、编辑等写接口；公共交易板放到第二阶段再评估。
4. 现有星布终端联机数据继续保留并保持匿名，两条数据源分开标注，不混用登录态。

需要提前接受的限制是：**这个接口不是公开承诺的开发者 API**，而是活动页前端使用的接口，活动结束或页面改版后可能变化；`e_hyg_token` 的有效期明确为 48 小时，续换依赖 `cookie_token_v2`，后者失效时必须重新扫码。

## 验证边界

- 仅验证国服、单个账号、单个角色；没有验证国际服和多角色切换。
- 只调用了只读接口和角色绑定接口，没有调用 `/market/publish` 等写入接口。
- 验证只覆盖一次短时联调；`cookie_token_v2` 的长期寿命没有做跨周验证。
- 结论以本机真实请求结果为准；活动页 bundle 的静态分析用于定位接口，社区项目 [Sonder9999/better-petit-planet](https://github.com/Sonder9999/better-petit-planet) 只用于交叉核对接口形态。

## 账号打通方式

### 现有绑定已具备的条件

当前扫码绑定保存在本机 credential seam 中，包含：

- `accountId`（米游社 uid）
- `ltoken`（扫码得到的 `ltoken_v2`）
- `cookieToken`（扫码得到的 `cookie_token_v2`）
- `mid`
- 所选角色 `uid`、`region`

相关实现见 [binding.js](../../src/host/binding.js)、[store.js](../../src/host/store.js)、[passport.js](../../src/host/passport.js)。市集换票需要的是 `cookieToken` 和角色信息，不需要 `ltoken` 参与市集请求；市集接口也不要求 URL 中的 `authkey`、DS 签名或额外的 `x-rpc-*` 请求头。

### 换票链路

```mermaid
sequenceDiagram
    participant U as 用户
    participant P as dsh-petit-planet
    participant A as 米游社通行证
    participant M as 好星友市集

    U->>P: 现有扫码绑定（Cookie + 角色 uid）
    P->>A: POST /common/badge/v1/login/account
    Note over P,A: Cookie 带 cookie_token_v2；body 带 uid、region
    A-->>P: Set-Cookie e_hyg_token（Max-Age 172800）
    P->>M: GET /event/hyg_wet_market/shop/home
    Note over P,M: 仅携带 e_hyg_token
    M-->>P: crops / seeds / goods / 倒计时 / visit_code
```

实际请求：

```http
POST https://api-takumi.mihoyo.com/common/badge/v1/login/account?game_biz=hyg_cn&lang=zh-cn
Content-Type: application/json

{"game_biz":"hyg_cn","lang":"zh-cn","region":"prod_gf_cn","uid":"<绑定的角色 uid>"}
```

响应会通过 `Set-Cookie` 下发 `e_hyg_token`，属性为 `Path=/; Domain=mihoyo.com; Max-Age=172800`。接口同时返回角色绑定信息，字段包含 `game`、`region`、`game_uid`、`game_biz`、`level`、`nickname`、`region_name`。

因此，“米游社里也能进好星友市集，账号是不是天然打通”的答案是：**是，同一通行证和角色可以打通**；插件这边需要的只是额外换取一个市集专用 token，而不是更换米游社账号或重做扫码通道。实测说明现有扫码得到的登录态即可完成换票，不需要改走另一套账号通道。

## 实测结果

测试日期 2026-12-25，日志中没有记录任何 token 值。

| 验证项 | 结果 |
| --- | --- |
| 现有绑定直接换取 `e_hyg_token` | 成功，`retcode=0` |
| 仅带 `e_hyg_token` 调 `shop/home` | 成功，返回角色数据 |
| 仅带 `e_hyg_token` 调 `market/list` | 成功，返回公共交易板 |
| 仅带 `e_hyg_token` 调 `login/info` | 成功，`game_uid` 与绑定一致 |
| `shop/home` 返回的 `player.uid` | 与绑定 uid 一致 |
| 完整 Cookie 但不带 `e_hyg_token` 调 `shop/home` | 返回 `-100` |
| 仅 `ltoken_v2` 换票 | 失败，`-100` |
| 仅用 `cookieToken`（不带 `ltoken`）换票 | 成功 |
| `e_hyg_token` + `ltoken_v2` 调市集 | 失败，`-100` |
| 无 `authkey`、无 DS、无 `x-rpc-*` 头 | 上述成功请求均未使用 |

两个容易踩的点：

1. **市场请求不要复用 `formatCookie()` 的完整 Cookie。** 现有工具会把 `ltoken_v2` 和 `ltoken` 一起拼进去；实测 `e_hyg_token` 与 `ltoken_v2` 共存时反而返回 `-100`。市场请求只带 `e_hyg_token` 最稳。
2. **换票依赖 `cookieToken`，不是 `ltoken`。** 仅用 `ltoken_v2`（即使补 `ltmid_v2`/`ltuid_v2`）换票仍失败。手动粘贴的旧 Cookie 若没有 `cookie_token`，就不能开启市集；这种情况需要提示重新扫码，而不是静默失败。

## 能拿到什么

### 个人市集首页

`GET /event/hyg_wet_market/shop/home?game_biz=hyg_cn&lang=zh-cn`

本次样本返回：

- `player`：当前角色信息；`player.uid` 与绑定一致。
- `crops`：3 项；`seeds`：3 项；`goods`：26 项。
- 每个条目含 `item_id`、`name`、`icon_url`、`price`、`category_name`、`category_l1`、`category_l2`、`price_multiplier`。
- `crop_countdown`、`seed_countdown`、`goods_countdown`、`weekly_countdown`，包含 `server_time`、`refresh_start_time`、`refresh_end_time`、`remain_seconds`、`logged_in_current_slot`。
- `visit_code`，包含 `available`、`code`、`remain_seconds`。
- `crop_price_from_muip`、`crop_price_from_market_pool` 两个布尔标记。

这说明“自己的当前作物价格 + 商店商品”可以通过一个接口完整拿到，不需要逐项查询。

### 公共交易板

`GET /event/hyg_wet_market/market/list?game_biz=hyg_cn&lang=zh-cn&type=Crop&filter_item_id=0`

`type` 可取 `Crop`、`Seed`、`Goods`。样本返回 `entries=100`、`page_size=10`，并带 `cur_batch_id`、`prev_batch_id`、`cur_refresh_end_time`。每条记录包含发布者、物品、`visit_code`、`stale_period`、`batch_id`、`publish_id`。

这部分只建议在第二阶段评估：它的语义是玩家发布的信息，不是单纯的系统行情；和现有星布终端“星海菜市”的关系、以及是否有足够的展示价值，需要先做数据对比。

## “实时”具体指什么

这里的“实时”是**按当前刷新批次读取**，不是价格每秒变化。以 2026-12-25 15:09:32 CST 的样本为例：

| 板块 | 本轮结束时间（Asia/Shanghai） |
| --- | --- |
| 作物 | 当日 20:00 |
| 种子 / 商品 | 次日 06:00 |
| 周度 | 周日 06:00 |

页面应展示“下一轮刷新还有多久”，而不是文案上暗示分钟级实时波动。刷新动作应采用“手动刷新 + 到达刷新时间后重取”的策略，不需要高频轮询。

## 推荐实现

### 1. 增加独立的市集 token 状态

新增一个本机 credential 记录（建议 `petit-planet/market-token`），保存：

- `token`：`e_hyg_token`
- `expiresAt`：按 `Max-Age` 计算
- `uid`：换票时使用的角色 uid
- `region`

不要把 `e_hyg_token` 放进 `publicAccount()` 或任何客户端返回值。登出、重新绑定、角色 uid 变化时清除这条记录。

`ensureMarketToken(ctx)` 的职责：

- 有未过期 token 时直接复用。
- 过期或首次使用时，用 `cookieToken` 调 `login/account` 换取。
- 同一时刻的多个请求做 single-flight，避免并发换票。
- 返回 auth 错误时区分“可重试的网络错误”和“必须重新扫码的 token 失效”。

现有 `bindWithCookie()` 不必被市集接口阻塞。推荐在第一次打开市集时懒换取，这样既有绑定无需重新绑定，也能避免把市集接口是否可用和账号绑定主流程耦合在一起。

### 2. host 侧封装，客户端只拿数据

活动页的 CORS 只允许 `https://act.mihoyo.com`，但 host 侧 Node 请求不受浏览器 CORS 限制。插件应保持现有结构：由 host 调官方接口，再通过本地路由把结构化数据给面板。不要在 WebView 里直接 fetch。

市场请求头按实测带上 `Accept`、`Origin: https://act.mihoyo.com`、`Referer: https://act.mihoyo.com/` 和 UA，Cookie 只放 `e_hyg_token`。代码上要当作独立客户端处理，不要直接套用现有 `formatCookie()`。

建议的 host 接口：

- `GET /petit-planet/api/market/shop`：返回归一化后的个人市集数据。
- `GET /petit-planet/api/market/list`：只在第二阶段开放。

### 3. 面板呈现

放在现有“联机”页签下新增“我的市集”区块，比另起一级页签改动小，也符合“联机”的语义；如果产品希望把它做成主入口，再独立成“市集”页签。无论哪种，都要：

- 明确标注“官方 · 好星友市集”和“需要绑定”。
- 显示数据获取时间和下一轮刷新倒计时。
- 未绑定时给出绑定入口；有绑定但没有 `cookieToken` 时提示重新扫码。
- 和星布终端数据分区展示，不把官方数据标成“玩家社区整理”。

## 风险与前置条件

| 风险 | 依据 | 影响 | 建议 |
| --- | --- | --- | --- |
| `e_hyg_token` 48 小时过期 | `Max-Age=172800` | 两天后必须续换 | 用 `cookieToken` 自动续换 |
| `cookieToken` 最终失效 | ADR-0001 记约 48 小时；但本机 12-17 绑定的 token 在 12-25 仍可换票 | 失效后用户必须重新扫码 | 把真实寿命作为上线前观测项；失败时明确引导重扫 |
| 手动 Cookie 缺少 `cookie_token` | 旧绑定/粘贴场景可能存在 | 无法换票 | 扫码绑定为主；缺少时提示 |
| 非公开活动接口变更或下线 | 接口来自活动页 bundle；无公开 API 文档/SLA | 功能随时可能失效 | host 封装、功能可降级、来源与错误状态透明 |
| 风控与频控 | 非公开接口；本次只读未触发，但无法保证 | 请求被拒 | 低频、按刷新窗口取数、复用 token，不接写接口 |
| 凭证泄露 | token 属于用户登录态 | 账号风险 | 仅本机保存、不进日志/面板/星布终端；不随请求外发 |
| 多角色错配 | `e_hyg_token` 与角色 uid 绑定 | 展示成另一个角色的数据 | 换票时使用绑定 uid；重绑时清 token |

> 说明：本机 2026-12-17 绑定的 `cookieToken` 在 2026-12-25 仍能成功换票，说明 ADR-0001 中“约 48 小时”的描述至少不是当前环境下的硬上限。但这只是一个样本，不足以承诺长期有效；上线前应继续观察，并在 token 失效时走重新扫码的兜底。

## 未决问题

1. `cookie_token_v2` 的真实寿命，以及官方是否存在不经过 App 扫码、仅用现有 `ltoken_v2` 续期的方式；目前没有找到可用链路。
2. `login/account` 的换票频率限制，连续多次换票是否触发风控。
3. 公共 `market/list` 的数据范围是否与星布终端重叠，是否值得替代部分“星海菜市”展示。
4. 活动结束后这些接口是否继续可用；需要为功能下线准备开关和降级文案。
5. 官方页面是否会对发布、上传等写操作有额外校验；本期不涉及。

## 建议的下一步

先做一个只读 MVP：新增市集 token 懒换取与缓存、`market/shop` host 路由、“我的市集”展示区，并用现有绑定做端到端验证。验收重点是：

- 旧绑定首次打开市集不要求重新扫码。
- 48 小时 token 过期后可以自动续换。
- token 失效时给出明确的重扫提示，不误报“没有数据”。
- 市场请求只带 `e_hyg_token`，不泄露 `ltoken`，不向星布终端发送任何账号凭证。

公共交易板和任何写操作暂不进入第一期。
