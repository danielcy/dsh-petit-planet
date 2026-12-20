# dsh-petit-workshop

《星布谷地》工坊的**宿主插件**：提供页面静态资源、客户端/页面桥接通道、地图文件存储，以及两个给 Agent 使用的工具：

- `planet_workshop_run_script`（写入）：在工坊页面中执行操作脚本，失败会自动回滚。
- `planet_workshop_guide`（只读）：读取 `script` / `rules` / `traits` / `catalog` / `skills` / `tools` / `capabilities` 指南。

本包只包含宿主端（`index.js` → `lib/host.js`），**没有** `dsh.client`、客户端 bundle 或侧边栏标签页。工坊面板由同仓库的 `dsh-petit-planet` 客户端承载，它通过本插件的 HTTP 接口获取页面地址并轮询状态。

## 安装

把本目录作为独立插件包 `dsh-petit-workshop` 安装到 DSH profile，与 `dsh-petit-planet` 并列；DSH 会读取 `cordis.patch.yml` 挂载宿主插件：

```text
<profile>/plugins/dsh-petit-workshop/
<profile>/plugins/dsh-petit-planet/
```

仓库根目录的 `package.json` 提供 `build:workshop` 与 `test:workshop` 聚合脚本，但它不是 npm workspace，也不把 `plugins/` 打进根包；两个插件需分别安装到 profile。安装后重启 DSH，或重新加载插件即可。

## 页面资源

页面资源**随本仓库提交**在以下目录，由页面构建任务（`tools/petit-workshop/build-page.mjs` 与 `plugins/dsh-petit-workshop/build.mjs`）生成和更新：

```text
plugins/dsh-petit-workshop/assets/page/
  index.html
  assets/...
```

宿主只在请求到来时懒读取这些文件，启动时不会触碰该目录。访问地址：

- 页面：`/petit-workshop/?session=<sid>&token=<token>`
- 静态资源：`/petit-workshop/<path>`（如 `/petit-workshop/assets/app-abc12345.js`）

资源目录或 `index.html` 不存在时，页面请求返回 `503` 与文本 `工坊页面资源未安装`；其余缺失文件返回 `404`。所有静态响应带 CSP 与 `X-Content-Type-Options: nosniff`；`index.html` 使用 `Cache-Control: no-cache`，带内容哈希的文件名使用 `public, max-age=31536000, immutable`。

页面通过 `POST /api/page/connect` 上报 `pageVersion`（当前为 `0.1.0`）与 `protocol: 1`。版本不匹配时返回 `409 version_mismatch`，不会消耗令牌。

## 接口摘要

前缀：`/petit-workshop`。JSON 响应均为 `application/json`。

| 方法 | 路径 | 用途 |
| --- | --- | --- |
| GET | `/api/client/entry?session=` | 签发页面令牌并返回 `{url}`（不入队 open） |
| GET | `/api/client/poll?session=&wait=` | 长轮询客户端请求（`open`/`focus`）与状态 |
| POST | `/api/page/connect` | 页面连接并取得租约（全局单页面） |
| GET | `/api/page/poll?session=&token=&wait=` | 页面长轮询脚本/指南调用并刷新心跳 |
| POST | `/api/page/result` | 页面回传调用结果 |
| POST | `/api/page/disconnect` | 页面断开并释放租约 |
| GET | `/api/page/map?session=&token=` | 读取工坊地图 |
| POST | `/api/page/map` | 保存工坊地图（`expectedRevision` 乐观锁） |
| POST | `/api/page/map/restore` | 保留损坏文件后恢复 `map.prev.json` 上一版（无备份 `404 no_backup`） |

租约 30 秒无心跳自动释放；同一会话重连会替换旧页面并使旧令牌失效；其他会话占用时返回 `409 busy`，不会抢占。同一会话已有活跃租约时，发给客户端的 `focus` 请求不携带 URL 或令牌；没有 live 页面的窗口只显示占用提示，不会抢租约。

## 地图存储

地图保存在：

```text
$DSH_HOME/petit_workshop/map.save.json
$DSH_HOME/petit_workshop/map.prev.json
```

未设置 `DSH_HOME` 时回退到 `~/.dsh/petit_workshop/`。保存使用同目录临时文件 + 原子重命名，并保留上一版备份；最大 32 MiB，仅接受外层为 JSON 对象的地图文档。文件损坏时读取返回 `422 corrupt` 且不修改文件，响应附带 `backupAvailable`；页面提示损坏原文件会被保留，并在有备份时提供「恢复上一版」，恢复前把损坏文件复制为 `map.save.corrupt-*.json`、再用 `map.prev.json` 恢复并可继续自动保存；无备份时提示手工导入路径，不会删除损坏文件。保存遇到损坏/不可读文件返回 `500 write_failed`，不会覆盖原文件。

## 日志

日志**默认关闭**，单行结构化输出：

```text
[petit-workshop] event=bridge.page.connect sessionId=s1 pageVersion=0.1.0 protocol=1 accepted=true
```

开关（与 `dsh-petit-planet` 一致）：

| 环境变量 | 效果 |
| --- | --- |
| `PETIT_WORKSHOP_LOG=1`（或 `on`/`true`/`verbose`/`debug`） | 打开 |
| `PETIT_WORKSHOP_LOG=0`（或 `off`/`false`/`silent`） | 强制静默，优先于 `NODE_ENV=development` |
| `DSH_PETIT_WORKSHOP_LOG` | `PETIT_WORKSHOP_LOG` 的别名 |
| `NODE_ENV=development` | 未显式设置开关时打开 |
| `NODE_ENV=production` | 未显式设置开关时静默 |

日志只记录事件名、会话 ID、调用 ID、长度与耗时等字段；**不会**记录页面令牌、地图内容、凭据或完整脚本源码（只记录 `codeLength`）。

## 开发

```bash
# 运行本插件全部测试
node --test plugins/dsh-petit-workshop/test/*.test.mjs

# 构建宿主 bundle（src/host/index.js -> lib/host.js）
node plugins/dsh-petit-workshop/build.mjs
```

构建产物 `lib/host.js` 需要随插件一起提交；`index.js` 直接导出该产物。
