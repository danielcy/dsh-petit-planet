/**
 * Static page assets for the workshop pane.
 *
 * Assets are read lazily on every request so a missing or updated page never
 * affects host startup. Paths are resolved and realpath-checked inside the
 * assets directory before any bytes are sent.
 */

import { readFile, realpath } from 'node:fs/promises'
import { isAbsolute, relative, resolve, sep } from 'node:path'

import { MESSAGES, PAGE_CSP, ROUTE_PREFIX } from './constants.js'
import { log as hostLog } from './log.js'

const MIME_TYPES = {
  html: 'text/html; charset=utf-8',
  htm: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  mjs: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  json: 'application/json; charset=utf-8',
  map: 'application/json; charset=utf-8',
  wasm: 'application/wasm',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  ico: 'image/x-icon',
  woff: 'font/woff',
  woff2: 'font/woff2',
  ttf: 'font/ttf',
  otf: 'font/otf',
  bin: 'application/octet-stream',
  glb: 'model/gltf-binary',
  gltf: 'model/gltf+json',
  txt: 'text/plain; charset=utf-8',
  xml: 'application/xml',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  mp4: 'video/mp4',
  webm: 'video/webm',
}

const NOT_FOUND_TEXT = '未找到页面资源'

/** @param {string} relPath */
function mimeTypeFor(relPath) {
  const name = relPath.split('/').pop() ?? ''
  const dot = name.lastIndexOf('.')
  if (dot < 0) return 'application/octet-stream'
  return MIME_TYPES[name.slice(dot + 1).toLowerCase()] ?? 'application/octet-stream'
}

/**
 * Content-hashed asset names (e.g. app-abc12345.js, app.1234abcd.js) are safe
 * to cache forever; everything else revalidates.
 * @param {string} relPath
 */
function isHashed(relPath) {
  const name = relPath.split('/').pop() ?? ''
  return /[-.][A-Za-z0-9_-]{8,}\.[A-Za-z0-9]+$/.test(name)
}

function baseSecurityHeaders(extra = {}) {
  return {
    'Content-Security-Policy': PAGE_CSP,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-cache',
    ...extra,
  }
}

/**
 * @param {{ assetsDir: string, log?: { info: Function, warn: Function, error: Function } }} options
 */
export function createStaticAssets({ assetsDir, log = hostLog }) {
  const base = resolve(assetsDir)

  function resolveRelative(pathname) {
    let rest = pathname.startsWith(ROUTE_PREFIX) ? pathname.slice(ROUTE_PREFIX.length) : pathname
    if (pathname === ROUTE_PREFIX) rest = '/'
    if (rest === '' || rest === '/') return 'index.html'
    if (!rest.startsWith('/')) return null
    let decoded
    try {
      decoded = decodeURIComponent(rest.slice(1))
    } catch {
      return null
    }
    if (decoded === '' || decoded.includes('\0')) return null
    if (decoded.split(/[\\/]/).some((part) => part === '..')) return null
    return decoded
  }

  function send(req, res, status, body, headers) {
    res.statusCode = status
    const buffer = body === null ? null : Buffer.isBuffer(body) ? body : Buffer.from(body, 'utf8')
    for (const [key, value] of Object.entries(headers)) res.setHeader(key, value)
    if (buffer !== null) res.setHeader('Content-Length', String(buffer.length))
    if (req.method === 'HEAD' || buffer === null) res.end()
    else res.end(buffer)
    return buffer ? buffer.length : 0
  }

  async function serve(req, res, pathname) {
    const fail = (status, text, source = 'missing') => {
      const bytes = send(req, res, status, text, {
        ...baseSecurityHeaders(),
        'Content-Type': 'text/plain; charset=utf-8',
      })
      log.warn('routes.static.serve', { path: pathname, status, bytes, source })
    }

    const relPath = resolveRelative(pathname)
    if (relPath === null) {
      fail(404, NOT_FOUND_TEXT)
      return
    }
    const target = resolve(base, relPath)
    const rel = relative(base, target)
    if (rel === '' || rel.startsWith('..') || isAbsolute(rel)) {
      fail(404, NOT_FOUND_TEXT)
      return
    }

    let baseReal
    try {
      baseReal = await realpath(base)
    } catch {
      fail(503, MESSAGES.missingAssets)
      return
    }

    let bytes
    try {
      const targetReal = await realpath(target)
      if (targetReal !== baseReal && !targetReal.startsWith(baseReal + sep)) {
        fail(404, NOT_FOUND_TEXT)
        return
      }
      bytes = await readFile(targetReal)
    } catch {
      // Missing assets directory (or missing index) means the page is not installed.
      const status = relPath === 'index.html' ? 503 : 404
      fail(status, status === 503 ? MESSAGES.missingAssets : NOT_FOUND_TEXT)
      return
    }

    const isIndex = relPath === 'index.html'
    const headers = baseSecurityHeaders({
      'Content-Type': mimeTypeFor(relPath),
      'Cache-Control': isIndex ? 'no-cache' : isHashed(relPath) ? 'public, max-age=31536000, immutable' : 'no-cache',
    })
    const written = send(req, res, 200, bytes, headers)
    log.info('routes.static.serve', {
      path: pathname,
      status: 200,
      bytes: written,
      source: isIndex ? 'index' : 'asset',
    })
  }

  return { assetsDir: base, serve }
}
