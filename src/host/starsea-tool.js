/**
 * Model-facing tool over the 星海旅行 (starsea) snapshot.
 *
 * Rules, rates and island data all come from the committed snapshot through
 * `src/shared/starsea-query.js`, so the tool never re-implements selection or
 * state logic. The plain-object tool contract avoids a `@deepseek-ai/dsh-tools`
 * import because the plugin ships as a standalone host bundle.
 */

import { log as hostLog } from './log.js'
import {
  STATE_IDS,
  defaultSelection,
  findIsland,
  findZone,
  nextSelection,
  buildIslandView,
  buildThreeStateView,
  buildZoneView,
  rateForZone,
} from '../shared/starsea-query.js'

const SOURCE_NOTE = '数据来自社区攻略整理，版本与数值可能变化。'
const CODEX_HINT = '具体物品资料请用 planet_codex_search / planet_codex_entry 查询图鉴。'
const MISSING_TEXT = '星海旅行数据暂时不可用（starsea 快照未加载），请稍后再试'

const SECTIONS = ['unlock', 'states', 'vitality', 'drift', 'companions', 'gates', 'checklist', 'islands', 'sources']
const NON_ISLAND_SECTIONS = ['unlock', 'states', 'vitality', 'drift', 'companions', 'gates', 'checklist', 'sources']

/** @param {unknown} value */
function oneLine(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim()
}

/** @param {unknown} value */
function list(value) {
  return Array.isArray(value) ? value : []
}

/** @param {unknown} value */
function nameOf(value) {
  if (typeof value === 'string') return oneLine(value)
  return oneLine(value?.name)
}

/** @param {string[]} lines */
function finish(lines) {
  return [...lines, SOURCE_NOTE, CODEX_HINT].join('\n')
}

/** @param {any} zone */
function commonText(zone) {
  return list(zone?.common).map(nameOf).filter(Boolean).join(' / ')
}

/** @param {any[]} zones */
function zoneHint(zones) {
  return zones.map((zone) => `${oneLine(zone?.name)} ${oneLine(zone?.id)}/${oneLine(zone?.code)}`).join('、')
}

/** @param {any} snapshot @param {any} zone */
function rateLines(snapshot, zone) {
  const rate = rateForZone(snapshot, zone?.id)
  if (!rate) return []
  const tiers = list(rate.tiers)
  const tierText = tiers
    .map((tier) => `${oneLine(tier?.label)} ${tier?.percent}%${tier?.included === false ? '（本期未收录）' : ''}`)
    .join(' / ')
  const lines = [`概率：${tierText}`]
  if (oneLine(rate.note)) lines.push(`概率说明：${oneLine(rate.note)}`)
  for (const tier of tiers) {
    if (tier?.included === false) {
      lines.push(`脚注：${oneLine(tier.label)} ${tier.percent}% 本期未收录（不产生物品层）。`)
    }
  }
  return lines
}

/** @param {any} snapshot @param {any} zone */
function conflictLines(snapshot, zone) {
  const conflicts = list(buildZoneView(snapshot, zone?.id)?.conflicts)
  return conflicts.map((conflict) => {
    const source = oneLine(conflict?.source) || '社区'
    return `冲突（${source}）：${oneLine(conflict?.note)}`
  })
}

/** @param {any} state */
function mechanismLines(state) {
  const label = oneLine(state?.label)
  const lines = [`机制（${label}）：`]
  for (const entry of list(state?.mechanism)) {
    const source = oneLine(entry?.source)
    lines.push(`- ${oneLine(entry?.text)}${source ? `（来源：${source}）` : ''}`)
  }
  return lines
}

/** @param {any} item @param {string} badge */
function itemText(item, badge) {
  const name = oneLine(item?.name)
  if (!item?.added) return name
  return `+${name}${badge ? `（${badge}）` : ''}`
}

/** @param {any[]} groups @param {string} badge @param {{ onlyAdded?: boolean }} [options] */
function groupLines(groups, badge, options = {}) {
  const lines = []
  for (const group of list(groups)) {
    const items = list(group?.items).filter((item) => !options.onlyAdded || item?.added)
    if (items.length === 0) continue
    lines.push(`${oneLine(group?.category)}：${items.map((item) => itemText(item, badge)).join(' / ')}`)
  }
  return lines
}

/** @param {any} snapshot @param {any} zone @param {any} island */
function islandHeader(snapshot, zone, island) {
  const lines = [`星海旅行 · ${oneLine(island?.name)}（${oneLine(island?.id)}）· ${oneLine(zone?.name)} ${oneLine(zone?.code)}`]
  lines.push(`通用产出：${commonText(zone)}`)
  if (oneLine(zone?.commonNote)) lines.push(`通用说明：${oneLine(zone.commonNote)}`)
  if (oneLine(island?.unlockNote)) lines.push(`解锁说明：${oneLine(island.unlockNote)}`)
  lines.push(...rateLines(snapshot, zone))
  lines.push(...conflictLines(snapshot, zone))
  return lines
}

/** @param {any} snapshot @param {any} view */
function renderIslandState(snapshot, view) {
  const { zone, island, state } = view
  const lines = islandHeader(snapshot, zone, island)
  const label = oneLine(state?.label) || view.stateId
  const title = view.stateId === 'normal'
    ? '普通'
    : (oneLine(state?.fullLabel) ? `${label} · ${oneLine(state.fullLabel)}` : label)
  lines.push(`产出（${title}）：`)
  if (oneLine(state?.hint)) lines.push(`状态说明：${oneLine(state.hint)}`)
  lines.push(...groupLines(view.groups, oneLine(state?.badge)))
  if (view.stateId !== 'normal') {
    if (!view.hasAdditions && view.emptyAdditionText) lines.push(`空态：${view.emptyAdditionText}`)
    lines.push(...mechanismLines(state))
  }
  return lines
}

/** @param {any} snapshot @param {any} three */
function renderThreeState(snapshot, three) {
  const { zone, island } = three
  const lines = islandHeader(snapshot, zone, island)
  lines.push('三态摘要（普通 / 丰富 / 丰饶）：')
  lines.push('普通产出：')
  lines.push(...groupLines(three.normal.groups, oneLine(three.normal.state?.badge)))
  for (const stateId of ['rich', 'bounty']) {
    const view = three[stateId]
    const label = oneLine(view.state?.label)
    lines.push(`${label}追加（普通产出同上）：`)
    if (!view.hasAdditions) {
      lines.push(`- ${view.emptyAdditionText}`)
    } else {
      lines.push(...groupLines(view.groups, oneLine(view.state?.badge), { onlyAdded: true }))
    }
    lines.push(...mechanismLines(view.state))
  }
  return lines
}

/** @param {any} snapshot @param {any} zone @param {{ stateGiven?: boolean }} [options] */
function renderZone(snapshot, zone, options = {}) {
  const view = buildZoneView(snapshot, zone.id)
  const islands = list(view?.islands ?? zone?.islands)
  const lines = [`星海旅行 · ${oneLine(zone?.name)}（${oneLine(zone?.id)} / ${oneLine(zone?.code)}）`]
  lines.push(`通用产出：${commonText(zone)}`)
  if (oneLine(zone?.commonNote)) lines.push(`通用说明：${oneLine(zone.commonNote)}`)
  if (oneLine(zone?.unlockNote)) lines.push(`解锁说明：${oneLine(zone.unlockNote)}`)
  lines.push(...rateLines(snapshot, zone))
  lines.push(...conflictLines(snapshot, zone))
  if (options.stateGiven) lines.push('提示：state 只用于岛屿产出查询，需同时提供 island。')
  lines.push(`星屿（${islands.length}）：`)
  for (const island of islands) {
    const unlock = oneLine(island?.unlockNote)
    lines.push(`- ${oneLine(island?.no)}. ${oneLine(island?.name)}（${oneLine(island?.id)}）${unlock ? `｜${unlock}` : ''}`)
  }
  return lines
}

/** @param {any} snapshot */
function renderOverview(snapshot) {
  const zones = list(snapshot?.zones)
  const lines = ['星海旅行 · 概览', '地区与产出摘要：']
  for (const zone of zones) {
    lines.push(`- ${oneLine(zone?.name)}（${oneLine(zone?.id)} / ${oneLine(zone?.code)}）：${list(zone?.islands).length} 座星屿；通用产出：${commonText(zone)}`)
  }
  lines.push(`可用分区：${SECTIONS.join(' / ')}`)
  lines.push('用法：用 section 查看规则分区；用 zone 查看地区摘要；用 island（可加 zone、state）查询岛屿三态产出或单一状态产出。')
  return lines
}

/** @param {any} snapshot @param {string} id */
function renderSection(snapshot, id) {
  if (id === 'checklist') {
    const checklist = snapshot?.guide?.checklist
    const lines = ['星海旅行 · 清单', '每日清单：']
    for (const entry of list(checklist?.daily)) lines.push(`- ${oneLine(entry)}`)
    lines.push('每次出行清单：')
    for (const entry of list(checklist?.trip)) lines.push(`- ${oneLine(entry)}`)
    return lines
  }
  if (id === 'sources') {
    const lines = ['星海旅行 · 来源与版本']
    for (const source of list(snapshot?.sources)) {
      lines.push(`- ${oneLine(source?.label)}｜${oneLine(source?.url)}｜${oneLine(source?.date)}`)
    }
    lines.push(`说明：${oneLine(snapshot?.sourceNote)}`)
    lines.push(`生成日期：${oneLine(snapshot?.generatedAt)}`)
    return lines
  }
  const section = list(snapshot?.guide?.sections).find((entry) => entry?.id === id)
  if (!section) return [`星海旅行 · ${id}`, '该分区暂无内容。']
  const lines = [`星海旅行 · ${oneLine(section.title)}`]
  if (oneLine(section.summary)) lines.push(`摘要：${oneLine(section.summary)}`)
  if (list(section.points).length > 0) {
    lines.push('要点：')
    for (const point of list(section.points)) {
      const measured = point?.measured ? '（实测）' : ''
      const source = oneLine(point?.source)
      lines.push(`- ${oneLine(point?.text)}${measured}${source ? `（来源：${source}）` : ''}`)
    }
  }
  return lines
}

/** @param {string} raw */
function resolveStateId(snapshot, raw) {
  const key = oneLine(raw)
  const lower = key.toLowerCase()
  if (STATE_IDS.includes(lower)) return lower
  const states = snapshot?.states
  for (const id of STATE_IDS) {
    const state = states?.[id]
    if (!state) continue
    if (oneLine(state.label) === key || oneLine(state.fullLabel) === key) return id
  }
  return null
}

/** @param {any} snapshot @param {string} raw */
function unknownSectionLines(raw) {
  return [`没有找到这个分区「${raw}」，可用：${SECTIONS.join(' / ')}`]
}

/** @param {any} snapshot @param {string} raw */
function zoneUnknownLines(snapshot, raw) {
  return [`未知地区「${raw}」，可用地区：${zoneHint(list(snapshot?.zones))}`]
}

/** @param {any} zone */
function islandList(zone) {
  return list(zone?.islands).map((island) => `${oneLine(island?.name)}（${oneLine(island?.id)}）`).join(' / ')
}

/** @param {any} snapshot */
function allIslandLines(snapshot) {
  return list(snapshot?.zones).map((zone) => `- ${oneLine(zone?.name)} ${oneLine(zone?.code)}：${islandList(zone)}`)
}

/** @param {any} snapshot @param {any[]} candidates */
function candidateLines(snapshot, candidates) {
  const lines = [`星屿「${oneLine(candidates[0]?.islandName)}」在多个地区存在，请用 zone 指定地区：`]
  for (const candidate of candidates) {
    const zone = findZone(snapshot, candidate?.zoneId)
    const label = zone ? `${oneLine(zone.name)} ${oneLine(zone.code)}` : oneLine(candidate?.zoneName)
    lines.push(`- ${label}：${oneLine(candidate?.islandName)}（${oneLine(candidate?.islandId)}）`)
  }
  return lines
}

/**
 * @param {{ store?: { get: () => Promise<any> }, log?: { info: Function, warn?: Function, error?: Function } }} [deps]
 */
export function createStarseaTools(deps = {}) {
  const log = deps?.log ?? hostLog
  const store = deps?.store
  let loadedSnapshot = null

  async function getSnapshot() {
    if (!store || typeof store.get !== 'function') {
      log.info('tool.starsea.missing', { reason: 'no-snapshot' })
      return null
    }
    let snapshot
    try {
      snapshot = await store.get()
    } catch (error) {
      log.error('tool.starsea.failed', { reason: error?.message ?? 'unknown' })
      return null
    }
    if (!snapshot) {
      log.info('tool.starsea.missing', { reason: 'no-snapshot' })
      return null
    }
    if (snapshot !== loadedSnapshot) {
      loadedSnapshot = snapshot
      log.info('tool.starsea.load', {
        version: snapshot?.version ?? null,
        zones: list(snapshot?.zones).length,
        islands: list(snapshot?.zones).reduce((sum, zone) => sum + list(zone?.islands).length, 0),
      })
    }
    return snapshot
  }

  async function execute(args = {}) {
    const snapshot = await getSnapshot()
    if (!snapshot) return MISSING_TEXT

    const sectionRaw = oneLine(args?.section)
    const zoneRaw = oneLine(args?.zone)
    const islandRaw = oneLine(args?.island)
    const stateRaw = oneLine(args?.state)
    const zones = list(snapshot?.zones)

    const emit = (kind, ok, fields = {}) => {
      log.info('tool.starsea.query', {
        section: sectionRaw || null,
        zone: zoneRaw || null,
        island: islandRaw || null,
        state: stateRaw || null,
        kind,
        ok,
        zoneId: fields.zoneId ?? null,
        islandId: fields.islandId ?? null,
        stateId: fields.stateId ?? null,
        error: fields.error ?? null,
        unknown: fields.unknown ?? null,
        candidates: fields.candidates ?? null,
      })
    }

    if (sectionRaw && sectionRaw !== 'islands') {
      if (!NON_ISLAND_SECTIONS.includes(sectionRaw)) {
        emit('section-unknown', false, { error: 'section', unknown: sectionRaw })
        return finish(unknownSectionLines(sectionRaw))
      }
      emit('section', true)
      return finish(renderSection(snapshot, sectionRaw))
    }

    const queryPath = sectionRaw === 'islands' || zoneRaw !== '' || islandRaw !== '' || stateRaw !== ''
    if (queryPath) {
      let zone = null
      if (zoneRaw) {
        zone = findZone(snapshot, zoneRaw)
        if (!zone) {
          emit('zone-unknown', false, { error: 'zone', unknown: zoneRaw })
          return finish(zoneUnknownLines(snapshot, zoneRaw))
        }
      }

      if (islandRaw) {
        const found = findIsland(snapshot, islandRaw, zone ? { zoneId: zone.id } : {})
        if (!found) {
          const lines = [`没有找到星屿「${islandRaw}」，可用星屿${zone ? `（${oneLine(zone.name)} ${oneLine(zone.code)}）` : '：'}`]
          if (zone) {
            lines[0] = `没有找到星屿「${islandRaw}」，可用星屿（${oneLine(zone.name)} ${oneLine(zone.code)}）：${islandList(zone)}`
          } else {
            lines.push(...allIslandLines(snapshot))
          }
          emit('island-not-found', false, {
            zoneId: zone?.id ?? null,
            error: 'island-not-found',
            unknown: islandRaw,
          })
          return finish(lines)
        }
        if ('candidates' in found) {
          const candidates = list(found.candidates)
          emit('island-candidates', false, {
            error: 'ambiguous-island',
            unknown: islandRaw,
            candidates: candidates.map((candidate) => `${candidate.zoneId}/${candidate.islandId}`).join(','),
          })
          return finish(candidateLines(snapshot, candidates))
        }

        let stateId = null
        if (stateRaw) {
          stateId = resolveStateId(snapshot, stateRaw)
          if (!stateId) {
            emit('island-state', false, {
              zoneId: found.zone.id,
              islandId: found.island.id,
              error: 'state',
              unknown: stateRaw,
            })
            return finish([`未知状态「${stateRaw}」，可用状态：${STATE_IDS.join(' / ')}`])
          }
        }

        const base = defaultSelection(snapshot) ?? { zoneId: found.zone.id, islandId: found.island.id, stateId: 'normal' }
        const selection = nextSelection(
          snapshot,
          { ...base, zoneId: found.zone.id, islandId: found.island.id },
          { zoneId: found.zone.id, islandId: found.island.id, ...(stateId ? { stateId } : {}) },
        )
        const zoneId = selection?.zoneId ?? found.zone.id
        const islandId = selection?.islandId ?? found.island.id

        if (stateId) {
          const view = buildIslandView(snapshot, { zoneId, islandId, stateId })
          if (!view) return MISSING_TEXT
          emit('island-state', true, { zoneId: view.zone.id, islandId: view.island.id, stateId: view.stateId })
          return finish(renderIslandState(snapshot, view))
        }

        const three = buildThreeStateView(snapshot, { zoneId, islandId })
        if (!three) return MISSING_TEXT
        emit('island-three', true, { zoneId: three.zone.id, islandId: three.island.id })
        return finish(renderThreeState(snapshot, three))
      }

      if (zone) {
        const stateId = stateRaw ? resolveStateId(snapshot, stateRaw) : null
        emit('zone', true, { zoneId: zone.id, stateId })
        return finish(renderZone(snapshot, zone, { stateGiven: stateRaw !== '' }))
      }

      if (stateRaw) {
        emit('state-needs-island', false, { error: 'island-required' })
        return finish(['state 只用于岛屿产出查询，请同时提供 island（星屿名称或 id）。'])
      }
    }

    emit('overview', true)
    return finish(renderOverview(snapshot))
  }

  return [
    {
      name: 'planet_starsea_guide',
      description: '查询《星布谷地》星海旅行的规则、分区说明、地区摘要与星屿三态产出（星海旅行攻略；具体物品资料请用 planet_codex_search / planet_codex_entry 查图鉴）。',
      parameters: {
        type: 'object',
        properties: {
          section: {
            type: 'string',
            enum: SECTIONS,
            description: '要查看的分区：unlock/states/vitality/drift/companions/gates/checklist/islands/sources。',
          },
          zone: {
            type: 'string',
            description: '地区名称、id 或代码：塔法 t31/T31、禾夏 h83/H83、沐雪季 h84/H84。',
          },
          island: {
            type: 'string',
            description: '星屿名称或 id；可与 zone 搭配限定地区。',
          },
          state: {
            type: 'string',
            enum: ['normal', 'rich', 'bounty'],
            description: '岛屿状态：normal 普通、rich 丰富、bounty 丰饶；需与 island 一起使用。',
          },
        },
        additionalProperties: false,
      },
      output: {
        schema: { type: 'string' },
        render: (_args, value) => [{ type: 'text', text: String(value) }],
      },
      execute,
    },
  ]
}

/**
 * @param {any} ctx
 * @param {any} [deps]
 */
export function registerStarseaTools(ctx, deps = {}) {
  const tools = createStarseaTools(deps)
  const disposers = tools.map((tool) => ctx.tools.register(tool))
  const log = deps?.log ?? hostLog
  log.info('starsea.tools.registered', {
    count: tools.length,
    names: tools.map((tool) => tool.name).join(','),
  })
  return () => {
    for (const dispose of disposers.reverse()) dispose()
  }
}
