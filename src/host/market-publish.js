// Market publish planner + executor for 好星友市集.
//
// preview() builds an in-memory plan from a fresh home snapshot and the day
// context. publish() validates that plan, re-checks home freshness right
// before any write, then executes each selected target independently with no
// automatic retries. Writes can be partially successful and stay resumable.

import { randomUUID } from 'node:crypto'
import { log as hostLog } from './log.js'

const TARGET_ORDER = ['official-crops', 'official-seeds', 'official-goods', 'xbgdtool']
const LABELS = {
  'official-crops': '官方菜市（作物）',
  'official-seeds': '官方菜市（种子）',
  'official-goods': '官方商店（商品）',
  xbgdtool: '星布终端（菜价/种子/商店）',
}
const VALID_KINDS = new Set(['auth', 'invalid', 'not-found', 'conflict', 'unavailable', 'server'])
const DEFAULT_TTL_MS = 600000
const SEED_LIMIT = 30
const SHOP_LIMIT = 40
const FALLBACK_ACCOUNT_KEY = 'anonymous'
const STALE_MESSAGE = '无法确认当前市集数据，请稍后重试'
const FINGERPRINT_MESSAGE = '市集数据已变化，请重新预览后再发布'
const NOT_FOUND_MESSAGE = '发布计划不存在，请重新预览'
const ACCOUNT_MESSAGE = '当前绑定已变化，请重新预览'
const RETRY_WARNING = '重试可能重复发布公开数据'
const PUBLIC_WARNING = '发布到官方市集的内容会公开展示给其他玩家，请确认后再发布。'
const SYNC_WARNING = '发布到星布终端可能同步到星光小站（shareSanha 默认开启）'
const NO_CODE_REASON = '缺少可用的星空码'
const NO_CONTENT_REASON = '没有可映射的发布内容'
const FAILED_FALLBACK_MESSAGE = '发布失败，请稍后重试'

function marketError(kind, message, extra = {}) {
  const error = new Error(message)
  error.name = 'MarketError'
  error.kind = kind
  for (const [key, value] of Object.entries(extra)) {
    if (value !== undefined) error[key] = value
  }
  return error
}

function normalizeError(error) {
  if (error && error.name === 'MarketError' && VALID_KINDS.has(error.kind)) return error
  return marketError('server', '服务暂时不可用，请稍后重试')
}

function stableString(value) {
  return JSON.stringify(value)
}

function sortedItems(items) {
  return (Array.isArray(items) ? items : [])
    .map((item) => ({
      itemId: item?.itemId === undefined || item?.itemId === null ? '' : String(item.itemId),
      price: item?.price ?? null,
    }))
    .sort((left, right) => {
      const a = stableString([left.itemId, left.price])
      const b = stableString([right.itemId, right.price])
      return a < b ? -1 : a > b ? 1 : 0
    })
}

function buildFingerprint(home) {
  const countdowns = home?.countdowns ?? {}
  const visitCode = home?.visitCode
  return {
    visitCode: {
      available: visitCode?.available === true,
      code: visitCode?.code ?? null,
    },
    lastSaveTime: home?.lastSaveTime ?? null,
    cropRefreshEnd: countdowns.crop?.refreshEnd ?? null,
    seedRefreshEnd: countdowns.seed?.refreshEnd ?? null,
    goodsRefreshEnd: countdowns.goods?.refreshEnd ?? null,
    weeklyRefreshEnd: countdowns.weekly?.refreshEnd ?? null,
    crops: sortedItems(home?.crops),
    seeds: sortedItems(home?.seeds),
    goods: sortedItems(home?.goods),
  }
}

function diffFingerprints(previous, next) {
  const changed = []
  for (const key of [
    'visitCode',
    'lastSaveTime',
    'cropRefreshEnd',
    'seedRefreshEnd',
    'goodsRefreshEnd',
    'weeklyRefreshEnd',
    'crops',
    'seeds',
    'goods',
  ]) {
    if (stableString(previous[key]) !== stableString(next[key])) changed.push(key)
  }
  return changed
}

function staleHomeError(meta) {
  const warnings = Array.isArray(meta?.warnings) ? meta.warnings : []
  const authWarning = warnings.find((warning) => warning && warning.kind === 'auth')
  if (authWarning) {
    const message =
      typeof authWarning.message === 'string' && authWarning.message.trim()
        ? authWarning.message.trim()
        : '登录态已失效，请重新绑定'
    const reason =
      authWarning.reason === 'unbound' ||
      authWarning.reason === 'incomplete' ||
      authWarning.reason === 'expired'
        ? authWarning.reason
        : 'expired'
    return marketError('auth', message, { needsBinding: true, reason })
  }
  return marketError('unavailable', STALE_MESSAGE)
}

function safeStatusForSkip(status) {
  if (status === 'ambiguous') return '匹配到多个物品，已跳过'
  if (status === 'not-mapped') return '物品未映射'
  return '未找到匹配物品'
}

function evaluateLookup(result) {
  if (result?.status === 'unique') {
    if (!result.item) return { ok: false, reason: '未找到匹配物品' }
    if (result.item.available === false) return { ok: false, reason: '物品当前不可用' }
    return { ok: true, item: result.item }
  }
  return { ok: false, reason: safeStatusForSkip(result?.status) }
}

function toPayload(item, matchedName) {
  if (item?.onlineItemId === undefined || item?.onlineItemId === null || item.onlineItemId === '') {
    return null
  }
  const title = typeof item.title === 'string' && item.title.trim() ? item.title : matchedName
  return { name: title, onlineItemId: item.onlineItemId }
}

function markSeen(state, payload) {
  const idKey =
    payload.onlineItemId === undefined || payload.onlineItemId === null
      ? null
      : String(payload.onlineItemId)
  const isDuplicate =
    (idKey !== null && state.seenIds.has(idKey)) || state.seenNames.has(payload.name)
  if (idKey !== null) state.seenIds.add(idKey)
  state.seenNames.add(payload.name)
  return isDuplicate
}

function officialNames(items) {
  return (Array.isArray(items) ? items : []).map((item) =>
    typeof item?.name === 'string' ? item.name : String(item?.name ?? ''),
  )
}

function extractRemoteIds(value) {
  const ids = []
  const list = Array.isArray(value?.remoteIds) ? value.remoteIds : []
  for (const value of list) {
    if (typeof value !== 'string' && typeof value !== 'number') continue
    if (typeof value === 'number' && !Number.isFinite(value)) continue
    const text = String(value).trim()
    if (!text || ids.includes(text)) continue
    ids.push(text)
  }
  return ids
}

function normalizeWriterCounts(value, payload) {
  const raw = value?.counts
  const countOf = (candidate, fallback) =>
    Number.isInteger(candidate) && candidate >= 0 ? candidate : fallback
  return {
    prices: countOf(raw?.prices, payload.prices.length),
    seeds: countOf(raw?.seeds, payload.seeds.length),
    shop: countOf(raw?.shop, payload.shop.length),
  }
}

/**
 * @param {object} options
 * @param {{runPublish:Function,status?:Function}} options.auth
 * @param {{publishMarket:Function,publishGoods:Function}} options.source
 * @param {{home:Function}} options.service
 * @param {{resolve:Function}} options.lookup
 * @param {{publish:Function}} options.writer
 * @param {Function} options.getDayContext
 * @param {Function} [options.now]
 * @param {{info:Function,warn:Function,error:Function}} [options.log]
 * @param {number} [options.planTtlMs]
 * @param {Function} [options.generateId]
 */
export function createMarketPublisher({
  auth,
  source,
  service,
  lookup,
  writer,
  getDayContext,
  now = Date.now,
  log = hostLog,
  planTtlMs = DEFAULT_TTL_MS,
  generateId,
} = {}) {
  const logger = log ?? hostLog
  const clock = typeof now === 'function' ? now : () => Date.now()
  const getNow = () => {
    const value = Number(clock())
    return Number.isFinite(value) ? value : Date.now()
  }
  const ttlMs = Number.isFinite(planTtlMs) ? planTtlMs : DEFAULT_TTL_MS
  const plans = new Map()
  const nextPlanId = () =>
    typeof generateId === 'function' ? String(generateId()) : randomUUID()

  async function readAccountKey() {
    try {
      // auth.status() may be sync or async; `await` handles both and a
      // rejecting status read never escapes as an unhandled rejection.
      const status = typeof auth?.status === 'function' ? await auth.status() : null
      if (status && typeof status.accountKey === 'string' && status.accountKey.length > 0) {
        return status.accountKey
      }
    } catch {
      // Fall through to the constant key; a broken status read must not leak
      // or invent account identity.
    }
    return FALLBACK_ACCOUNT_KEY
  }

  function pruneExpiredPlans() {
    const current = getNow()
    for (const [planId, plan] of plans) {
      if (current >= plan.expiresAt) {
        plans.delete(planId)
        logger.warn('market.publish.plan', { outcome: 'expired', planId })
      }
    }
  }

  async function readFreshHome() {
    let response
    try {
      response = await service.home({ refresh: true })
    } catch (error) {
      // Not stale-home: the service read failed outright. Let preview's error
      // event or the publish failure carry the classification; do not
      // mislabel it as a freshness conflict.
      throw normalizeError(error)
    }
    const meta = response?.meta ?? {}
    if (meta.stale) {
      logger.warn('market.publish.conflict', { reason: 'stale-home' })
      throw staleHomeError(meta)
    }
    if (!response || !response.data || typeof response.data !== 'object') {
      throw marketError('unavailable', STALE_MESSAGE)
    }
    return response.data
  }

  async function safeResolve(name) {
    try {
      return { result: await lookup.resolve(name) }
    } catch {
      return { error: true }
    }
  }

  async function buildPreviewPlan(home, dayContextRaw) {
    const skipped = []
    const dayCrops = Array.isArray(dayContextRaw?.crops)
      ? dayContextRaw.crops.filter((name) => typeof name === 'string')
      : []
    const daySet = new Set(dayCrops)
    const rawDay = dayContextRaw?.day
    const day =
      typeof rawDay === 'string' && rawDay.trim()
        ? rawDay
        : typeof rawDay === 'number' && Number.isFinite(rawDay)
          ? String(rawDay)
          : ''
    if (!day) throw marketError('server', '无法获取今日菜市数据，请稍后重试')

    const priceOk = (price) =>
      typeof price === 'number' && Number.isInteger(price) && price >= 1 && price <= 99999

    const homeCrops = Array.isArray(home?.crops) ? home.crops : []
    const homeSeeds = Array.isArray(home?.seeds) ? home.seeds : []
    const homeGoods = Array.isArray(home?.goods) ? home.goods : []

    const cropEntries = []
    const cropSeen = { seenIds: new Set(), seenNames: new Set() }
    for (const item of homeCrops) {
      const originalName = typeof item?.name === 'string' ? item.name : String(item?.name ?? '')
      if (!daySet.has(originalName)) {
        skipped.push({ name: originalName, type: 'crop', reason: '不在星布终端今日菜市' })
        continue
      }
      if (!priceOk(item?.price)) {
        skipped.push({ name: originalName, type: 'crop', reason: '价格超出范围' })
        continue
      }
      const resolved = await safeResolve(originalName)
      if (resolved.error) {
        skipped.push({ name: originalName, type: 'crop', reason: '物品查询失败' })
        continue
      }
      const outcome = evaluateLookup(resolved.result)
      if (!outcome.ok) {
        skipped.push({ name: originalName, type: 'crop', reason: outcome.reason })
        continue
      }
      const payload = toPayload(outcome.item, originalName)
      if (!payload) {
        skipped.push({ name: originalName, type: 'crop', reason: '物品未映射' })
        continue
      }
      if (markSeen(cropSeen, payload)) continue
      cropEntries.push({ name: payload.name, onlineItemId: payload.onlineItemId, price: item.price })
    }

    const seedEntries = []
    const seedSeen = { seenIds: new Set(), seenNames: new Set() }
    for (const item of homeSeeds) {
      const originalName = typeof item?.name === 'string' ? item.name : String(item?.name ?? '')
      const attempts = originalName.endsWith('种子')
        ? [originalName]
        : [originalName, `${originalName}种子`]
      let outcome = null
      let matchedName = originalName
      let lookupFailed = false
      for (const candidate of attempts) {
        const resolved = await safeResolve(candidate)
        if (resolved.error) {
          lookupFailed = true
          break
        }
        const evaluated = evaluateLookup(resolved.result)
        if (evaluated.ok) {
          outcome = evaluated
          matchedName = candidate
          break
        }
        outcome = evaluated
      }
      if (lookupFailed) {
        skipped.push({ name: originalName, type: 'seed', reason: '物品查询失败' })
        continue
      }
      if (!outcome?.ok) {
        skipped.push({ name: originalName, type: 'seed', reason: outcome?.reason ?? '未找到匹配物品' })
        continue
      }
      const payload = toPayload(outcome.item, matchedName)
      if (!payload) {
        skipped.push({ name: originalName, type: 'seed', reason: '物品未映射' })
        continue
      }
      if (markSeen(seedSeen, payload)) continue
      if (seedEntries.length >= SEED_LIMIT) {
        skipped.push({ name: originalName, type: 'seed', reason: '超出数量上限' })
        continue
      }
      seedEntries.push(payload)
    }

    const shopEntries = []
    const shopSeen = { seenIds: new Set(), seenNames: new Set() }
    for (const item of homeGoods) {
      const originalName = typeof item?.name === 'string' ? item.name : String(item?.name ?? '')
      if (!priceOk(item?.price)) {
        skipped.push({ name: originalName, type: 'good', reason: '价格超出范围' })
        continue
      }
      const resolved = await safeResolve(originalName)
      if (resolved.error) {
        skipped.push({ name: originalName, type: 'good', reason: '物品查询失败' })
        continue
      }
      const outcome = evaluateLookup(resolved.result)
      if (!outcome.ok) {
        skipped.push({ name: originalName, type: 'good', reason: outcome.reason })
        continue
      }
      const payload = toPayload(outcome.item, originalName)
      if (!payload) {
        skipped.push({ name: originalName, type: 'good', reason: '物品未映射' })
        continue
      }
      if (markSeen(shopSeen, payload)) continue
      if (shopEntries.length >= SHOP_LIMIT) {
        skipped.push({ name: originalName, type: 'good', reason: '超出数量上限' })
        continue
      }
      shopEntries.push({ name: payload.name, onlineItemId: payload.onlineItemId, price: item.price })
    }

    const prices = cropEntries.map((entry) => ({ ...entry }))
    const seeds = seedEntries.map((entry) => ({ ...entry }))
    const shop = shopEntries.map((entry) => ({ ...entry }))

    const visitCode = home?.visitCode
    const rawCode =
      typeof visitCode?.code === 'string'
        ? visitCode.code
        : visitCode?.code === undefined || visitCode?.code === null
          ? ''
          : String(visitCode.code)
    const hasCode = rawCode.trim().length > 0
    const withVisitCode = visitCode?.available === true && hasCode
    const code = withVisitCode ? rawCode : null

    const xbgNames = [...prices.map((entry) => entry.name), ...seeds.map((entry) => entry.name), ...shop.map((entry) => entry.name)]
    const xbgAvailable = withVisitCode && xbgNames.length > 0
    const xbgReason = !withVisitCode ? NO_CODE_REASON : !xbgNames.length ? NO_CONTENT_REASON : undefined

    const cropNames = officialNames(homeCrops)
    const seedNames = officialNames(homeSeeds)
    const goodsNames = officialNames(homeGoods)

    const targets = [
      {
        id: 'official-crops',
        label: LABELS['official-crops'],
        available: true,
        count: cropNames.length,
        names: cropNames,
      },
      {
        id: 'official-seeds',
        label: LABELS['official-seeds'],
        available: true,
        count: seedNames.length,
        names: seedNames,
      },
      {
        id: 'official-goods',
        label: LABELS['official-goods'],
        available: true,
        count: goodsNames.length,
        names: goodsNames,
      },
      {
        id: 'xbgdtool',
        label: LABELS.xbgdtool,
        available: xbgAvailable,
        ...(xbgAvailable ? {} : { reason: xbgReason }),
        count: xbgNames.length,
        names: xbgNames,
        counts: { prices: prices.length, seeds: seeds.length, shop: shop.length },
      },
    ]

    return {
      targets,
      skipped,
      payloads: {
        'official-crops': { type: 'Crop', withVisitCode },
        'official-seeds': { type: 'Seed', withVisitCode },
        'official-goods': { withVisitCode },
        xbgdtool: {
          code,
          shareSanha: true,
          day,
          prices,
          seeds,
          shop,
        },
      },
      dayContext: { day, crops: [...dayCrops] },
      hasCode,
      withVisitCode,
      code,
      xbgdtoolAvailable: xbgAvailable,
    }
  }

  async function preview() {
    pruneExpiredPlans()
    try {
      const home = await readFreshHome()
      const dayContext = await getDayContext()
      const built = await buildPreviewPlan(home, dayContext)
      const planId = nextPlanId()
      const expiresAtMs = getNow() + ttlMs
      const expiresAt = new Date(expiresAtMs).toISOString()
      const preview = {
        planId,
        expiresAt,
        withVisitCode: built.withVisitCode,
        shareSanha: true,
        code: built.code,
        targets: built.targets,
        skipped: built.skipped,
        warnings: [PUBLIC_WARNING, SYNC_WARNING],
      }
      const availableTargets = built.targets.filter((target) => target.available).map((target) => target.id)
      const plan = {
        accountKey: await readAccountKey(),
        expiresAt: expiresAtMs,
        fingerprint: buildFingerprint(home),
        preview,
        availableTargets,
        payloads: built.payloads,
        dayContext: built.dayContext,
        results: {},
      }
      plans.set(planId, plan)
      logger.info('market.publish.preview', {
        outcome: 'ok',
        availableTargets: availableTargets.length,
        skipped: built.skipped.length,
        hasCode: built.hasCode,
        withVisitCode: built.withVisitCode,
        shareSanha: true,
        xbgdtoolAvailable: built.xbgdtoolAvailable,
      })
      logger.info('market.publish.plan', { outcome: 'created', planId })
      return preview
    } catch (error) {
      const failure = normalizeError(error)
      logger.warn('market.publish.preview', {
        outcome: 'error',
        availableTargets: 0,
        skipped: 0,
        hasCode: false,
        withVisitCode: false,
        shareSanha: true,
        xbgdtoolAvailable: false,
      })
      throw failure
    }
  }

  function validateTargets(plan, requested) {
    const available = plan.availableTargets
    if (requested === undefined) return [...available]
    if (!Array.isArray(requested)) return null
    if (requested.length === 0) return [...available]
    const seen = new Set()
    for (const id of requested) {
      if (typeof id !== 'string' || !available.includes(id) || seen.has(id)) return null
      seen.add(id)
    }
    return TARGET_ORDER.filter((id) => seen.has(id))
  }

  async function executeTarget(plan, id) {
    const payload = plan.payloads[id]
    if (id === 'official-crops' || id === 'official-seeds') {
      const type = id === 'official-crops' ? 'Crop' : 'Seed'
      return await auth.runPublish((token) =>
        source.publishMarket(token, { type, withVisitCode: payload.withVisitCode }),
      )
    }
    if (id === 'official-goods') {
      return await auth.runPublish((token) =>
        source.publishGoods(token, { withVisitCode: payload.withVisitCode }),
      )
    }
    if (id === 'xbgdtool') {
      return await writer.publish({
        code: payload.code,
        shareSanha: true,
        day: payload.day,
        prices: payload.prices.map((entry) => ({ ...entry })),
        seeds: payload.seeds.map((entry) => ({ ...entry })),
        shop: payload.shop.map((entry) => ({ ...entry })),
      })
    }
    throw marketError('invalid', '发布目标无效，请重新预览')
  }

  function classifyTargetFailure(error) {
    const isMarket = error && error.name === 'MarketError'
    const baseMessage =
      isMarket && typeof error.message === 'string' && error.message.trim()
        ? error.message.trim()
        : FAILED_FALLBACK_MESSAGE
    const retcode =
      error && error.retcode !== undefined && error.retcode !== null ? error.retcode : undefined
    const uncertain = error?.uncertain === true
    const isAuth = (error && error.kind === 'auth') || Number(error?.retcode) === -100
    if (isAuth) {
      return { status: 'failed', message: baseMessage, hasUncertain: uncertain, retcode }
    }
    if (uncertain) {
      const message = baseMessage.includes(RETRY_WARNING)
        ? baseMessage
        : `${baseMessage}；${RETRY_WARNING}，请先确认后再重试`
      return { status: 'unknown', message, hasUncertain: true, retcode }
    }
    return { status: 'failed', message: baseMessage, hasUncertain: false, retcode }
  }

  function successResult(plan, id, meta, value) {
    const result = {
      id,
      label: meta?.label ?? LABELS[id],
      status: 'success',
      message: '发布成功',
    }
    const remoteIds = extractRemoteIds(value)
    if (remoteIds.length > 0) result.remoteIds = remoteIds
    if (id === 'xbgdtool') {
      result.counts = normalizeWriterCounts(value, plan.payloads.xbgdtool)
      result.skipped = plan.preview.skipped.map((entry) => ({ ...entry }))
    }
    return result
  }

  function failureResult(plan, id, meta, failure) {
    return {
      id,
      label: meta?.label ?? LABELS[id],
      status: failure.status,
      message: failure.message,
    }
  }

  async function publish(input = {}) {
    const request = input && typeof input === 'object' ? input : {}
    const planId = typeof request.planId === 'string' && request.planId.length > 0 ? request.planId : null
    const plan = planId ? plans.get(planId) : null
    if (!plan) {
      logger.warn('market.publish.plan', planId ? { outcome: 'not-found', planId } : { outcome: 'not-found' })
      throw marketError('not-found', NOT_FOUND_MESSAGE)
    }
    if (getNow() >= plan.expiresAt) {
      plans.delete(planId)
      logger.warn('market.publish.plan', { outcome: 'expired', planId })
      logger.warn('market.publish.conflict', { reason: 'expired' })
      throw marketError('conflict', '发布计划已过期，请重新预览')
    }
    if ((await readAccountKey()) !== plan.accountKey) {
      logger.warn('market.publish.plan', { outcome: 'account-mismatch', planId })
      throw marketError('conflict', ACCOUNT_MESSAGE)
    }
    const selected = validateTargets(plan, request.targets)
    if (!selected) {
      logger.warn('market.publish.plan', { outcome: 'invalid-targets', planId })
      throw marketError('invalid', '发布目标无效，请重新预览')
    }

    const freshHome = await readFreshHome()
    const freshFingerprint = buildFingerprint(freshHome)
    const changed = diffFingerprints(plan.fingerprint, freshFingerprint)
    if (changed.length > 0) {
      logger.warn('market.publish.conflict', { reason: 'fingerprint', changed })
      throw marketError('conflict', FINGERPRINT_MESSAGE)
    }

    const previewTargets = new Map(plan.preview.targets.map((target) => [target.id, target]))
    const results = []
    let executed = 0
    let reused = 0
    for (const id of selected) {
      const meta = previewTargets.get(id)
      // A target already recorded as successful on this plan is never
      // re-executed for a manual retry: replay its result so retries cannot
      // duplicate a public write (especially when another target, such as an
      // unavailable xbgdtool, keeps the plan alive).
      const previous = plan.results[id]
      if (previous?.status === 'success') {
        results.push({ ...previous })
        reused += 1
        const count = typeof meta?.count === 'number' ? meta.count : 0
        logger.info('market.publish.target', {
          target: id,
          status: previous.status,
          durationMs: 0,
          count,
          hasUncertain: false,
          reused: true,
        })
        continue
      }
      executed += 1
      const started = getNow()
      let result
      let hasUncertain = false
      let retcode
      try {
        const value = await executeTarget(plan, id)
        result = successResult(plan, id, meta, value)
      } catch (error) {
        const failure = classifyTargetFailure(error)
        hasUncertain = failure.hasUncertain === true
        retcode = failure.retcode
        result = failureResult(plan, id, meta, failure)
      }
      const durationMs = Math.max(0, getNow() - started)
      const count = typeof meta?.count === 'number' ? meta.count : 0
      logger.info('market.publish.target', {
        target: id,
        status: result.status,
        durationMs,
        count,
        hasUncertain,
        reused: false,
        ...(retcode === undefined ? {} : { retcode }),
      })
      plan.results[id] = result
      results.push(result)
    }

    const allSuccess = TARGET_ORDER.every((id) => plan.results[id]?.status === 'success')
    if (allSuccess) plans.delete(planId)
    const summary = { success: 0, failed: 0, unknown: 0 }
    for (const result of results) summary[result.status] = (summary[result.status] ?? 0) + 1
    logger.info('market.publish.result', {
      planId,
      selected: selected.length,
      success: summary.success,
      failed: summary.failed,
      unknown: summary.unknown,
      executed,
      reused,
      planKept: !allSuccess,
    })
    return { results }
  }

  return { preview, publish }
}
