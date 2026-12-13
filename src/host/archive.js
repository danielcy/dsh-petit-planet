/**
 * Archive aggregation. Sections fail independently on purpose: a broken record
 * card must not blank the panel, and the UI needs to say *which* part is missing.
 */

import { MiyousheError } from './errors.js'
import { log as defaultLog } from './log.js'

/** @typedef {'profile'|'index'|'card'|'bbs'} SectionName */

/**
 * @param {string} section
 * @param {unknown} error
 */
function degrade(section, error) {
  if (error instanceof MiyousheError) {
    return { section, kind: error.kind, message: error.message }
  }
  return { section, kind: 'server', message: '这一部分暂时无法读取' }
}

/**
 * @param {object} client
 * @param {{ uid: string, mysUid: string, now: Date, account?: object }} input
 */
export async function loadArchive(client, input) {
  const { uid, mysUid, now, account: bound = {}, log = defaultLog } = input
  const startedMs = now.getTime()
  log.info('archive.load.start', { uid, hasMysUid: Boolean(mysUid) })

  const [profileResult, indexResult, cardResult, bbsResult] = await Promise.allSettled([
    client.getRoleProfile(uid),
    client.getArchiveIndex(uid),
    mysUid ? client.getRecordCard(mysUid) : Promise.resolve(null),
    mysUid ? client.getUserProfile(mysUid) : Promise.resolve(null),
  ])

  /** @type {Array<{section: SectionName, kind: string, message: string}>} */
  const degraded = []
  const take = (name, result) => {
    if (result.status === 'fulfilled') return result.value
    const reason = degrade(name, result.reason)
    degraded.push({ section: name, kind: reason.kind, message: reason.message })
    log.warn('archive.section.failed', { section: name, kind: reason.kind })
    return null
  }

  const profile = take('profile', profileResult)
  const index = take('index', indexResult)
  const card = take('card', cardResult)
  const bbs = take('bbs', bbsResult)

  const archive = {
    fetchedAt: new Date().toISOString(),
    account: {
      uid,
      nickname: profile?.nickname ?? bound.nickname,
      galaxyName: profile?.galaxyName ?? bound.galaxyName,
      treeLevel: profile?.treeLevel,
      loginDays: profile?.loginDays,
      level: bound.level,
      regionName: bound.regionName,
      avatarUrl: bbs?.avatarUrl ?? bound.avatarUrl,
    },
    companions: {
      count: index ? index.npcs.length : undefined,
      items: index ? index.npcs.slice(0, 12) : [],
    },
    codex: index?.codex ?? null,
    card,
    degraded,
  }

  log.info('archive.load.complete', {
    ms: Date.now() - startedMs,
    degraded: degraded.map(item => item.section).join(',') || 'none',
    hasCard: Boolean(card),
    companions: archive.companions.count ?? 'unknown',
  })
  return archive
}
