# ADR-0001：用米游社 Web 扫码获取登录态，不引入 stoken

- 状态：已采纳
- 日期：2026-12-13

## 背景

插件需要以用户本人身份读取星布谷地数据，但米游社没有面向第三方的 OAuth。可用的绑定路径有三条：手动粘贴 Cookie、米游社 App 扫码后走 `token/getBySToken` 或 `app/exchange`、以及 Web 扫码后从 `Set-Cookie` 取登录态。

2026-11 米哈游调整过这条链路：对 App 扫码签发的 stoken，`account/auth/api/getCookieAccountInfoBySToken` 恒返 `-464`，国服 `token/getBySToken` 直接 404（gsuid_core #323，已 closed）。社区当前的共识是走 Web 扫码的 `Set-Cookie`。

实测：`POST https://passport-api.miyoushe.com/account/ma-cn-passport/web/createQRLogin` 带 `x-rpc-app_id: bll8iq97cem8` 返回 200 与 ticket，无需 DS 签名。

## 决策

以 Web 扫码为主路径，手动粘贴 Cookie 作为兜底入口；首版不实现 stoken 获取与 App 端 exchange。

扫码确认后从 `queryQRLoginStatus` 的响应头取 `account_id`/`mid`/`ltoken_v2`/`cookie_token_v2`，其中 `ltoken_v2` 有效期约一年，足以覆盖记录类接口的读取。凭证本地保存，不上传。

## 后果

- 用户第一次绑定只需要手机扫一下，不需要打开开发者工具。
- 拿不到 stoken，因此首版无法做米游币相关操作、签到、以及“用 stoken 刷新 Cookie”的续期链路；`cookie_token_v2` 只有约 48 小时，但记录接口依赖的是 `ltoken_v2`，暂不构成阻塞。
- 如果将来要加签到等写操作，需要补 App 扫码 + `app/exchange`（DS salt 已知），这是一次独立的增量，不推翻本决策。

## 备选方案

- **只做手动粘贴 Cookie**：实现最省，但把门槛转嫁给每个用户，演示与传播都差。
- **App 扫码 + exchange**：能拿 stoken，但链路刚被改过、失败率高，且首版用不上 stoken 的能力。
