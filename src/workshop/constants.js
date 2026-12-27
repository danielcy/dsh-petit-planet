/** Shared constants for the workshop host plugin. */

export const PLUGIN_ID = 'dsh-petit-planet'
export const PLUGIN_VERSION = '0.2.0'
/** Version handshake of the vendored workshop page, independent of plugin semver. */
export const WORKSHOP_PAGE_VERSION = '0.1.0'
export const ROUTE_PREFIX = '/petit-workshop'
export const PAGE_PROTOCOL = 1

export const LEASE_TTL_MS = 30_000
export const CONNECT_TIMEOUT_MS = 30_000
export const CALL_TIMEOUT_MS = 30_000
export const CLIENT_POLL_MAX_WAIT_MS = 25_000
export const PAGE_POLL_MAX_WAIT_MS = 10_000
export const MAX_MAP_BYTES = 32 * 1024 * 1024
export const MAX_JSON_BODY_BYTES = 1024 * 1024
export const MAX_TOKEN_RECORDS = 512

export const PAGE_CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval' blob:",
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "media-src 'self' blob:",
  "connect-src 'self'",
  "frame-ancestors 'self'",
  "object-src 'none'",
  "base-uri 'self'",
].join('; ')

export const GUIDE_SECTIONS = ['script', 'rules', 'traits', 'catalog', 'skills', 'tools', 'capabilities']

export const RUN_SCRIPT_TOOL = 'planet_workshop_run_script'
export const GUIDE_TOOL = 'planet_workshop_guide'

export const MESSAGES = {
  occupied: '工坊正在另一个会话中使用，请先关闭另一个工坊页面后再试。',
  notReady: '工坊页面未打开或未就绪，请重试。',
  busy: '工坊正在执行上一条操作，请稍后再试',
  pageClosed: '工坊页面已关闭，请重新打开后重试',
  versionMismatch: '工坊页面版本与插件不匹配，请刷新页面或升级工坊插件。',
  scriptTimeout: '工坊脚本执行超时（20 秒），请重试。',
  callTimeout: '工坊页面响应超时，请重试。',
  scriptFailedPrefix: '脚本执行失败：',
  guideFailedPrefix: '工坊指南读取失败：',
  missingAssets: '工坊页面资源未安装',
  invalidCode: '请提供要执行的脚本代码（code 为非空字符串）。',
  invalidSection: `section 必须是以下之一：${GUIDE_SECTIONS.join('、')}。`,
  invalidSession: '无法确定当前会话，无法打开工坊页面。',
  internal: '工坊操作失败，请重试。',
}
