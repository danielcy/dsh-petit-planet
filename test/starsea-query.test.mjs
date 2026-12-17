import assert from 'node:assert/strict'
import test from 'node:test'

import {
  CATEGORY_ORDER,
  STATE_IDS,
  buildIslandView,
  buildThreeStateView,
  buildZoneView,
  defaultSelection,
  findIsland,
  findZone,
  nextSelection,
  rateForZone,
} from '../src/shared/starsea-query.js'

const COMMON_NAMES = ['露芽', '树胶', '漂流星']

function item(name, category, extra = {}) {
  return { name, category, ...extra }
}

function makeFixture() {
  return {
    version: 'test-1',
    generatedAt: '2026-12-17T00:00:00.000Z',
    sourceNote: '社区整理，版本差异以游戏内为准',
    stats: { zones: 3, islands: 5, rawItems: 15, richFlowers: 1, bountyFlowers: 1, sections: 7 },
    guide: { sections: [], checklist: { daily: [], trip: [] } },
    states: {
      normal: {
        label: '普通',
        badge: '',
        hint: '普通之屿提示',
        mechanism: [],
      },
      rich: {
        label: '丰富',
        fullLabel: '物产丰富之屿',
        badge: '仅在丰富之屿出现',
        hint: '丰富之屿提示',
        mechanism: [{ text: '岛上资源数量更多，具体多哪些、多多少未查到', source: 'TapTap' }],
      },
      bounty: {
        label: '丰饶',
        fullLabel: '物产丰饶之屿',
        badge: '仅在丰饶之屿出现',
        hint: '丰饶之屿提示',
        mechanism: [{ text: '会出现蓝黄色稀有箱子，具体内容未查到', source: 'TapTap' }],
      },
    },
    zones: [
      {
        id: 't31',
        name: '塔法',
        code: 'T31',
        common: [item('露芽', '其他'), item('树胶', '其他'), item('漂流星', '其他')],
        commonNote: '漂流星每区 14 个，个别岛 3 颗',
        islands: [
          {
            id: 't31-1',
            no: 1,
            name: '椰林屿',
            base: [
              item('椰子树', '树', { catalogId: 'tree-1' }),
              item('白百合', '花'),
              item('椰果', '果实与作物'),
              item('铁矿', '矿石与材料'),
              item('海鱼', '鱼'),
              item('甲虫', '昆虫'),
              item('螃蟹', '赶海物'),
              item('贝壳', '其他'),
            ],
            additions: {
              rich: [item('红冰凌花', '花', { state: 'rich' })],
              bounty: [item('橙冰凌花', '花', { state: 'bounty' }), item('蓝黄箱子', '其他')],
            },
          },
          {
            id: 't31-2',
            no: 2,
            name: '沙洲屿',
            unlockNote: '到访 8 座不同星屿后解锁',
            base: [item('沙树', '树')],
            additions: { rich: [], bounty: [] },
          },
        ],
      },
      {
        id: 'h83',
        name: '禾夏',
        code: 'H83',
        common: [item('露芽', '其他'), item('树胶', '其他'), item('漂流星', '其他')],
        commonNote: '漂流星每区 14 个',
        islands: [
          {
            id: 'h83-1',
            no: 1,
            name: '风铃屿',
            base: [item('风铃草', '花', { season: '夏' })],
            additions: { rich: [], bounty: [] },
          },
        ],
      },
      {
        id: 'h84',
        name: '沐雪季',
        code: 'H84',
        common: [item('露芽', '其他'), item('树胶', '其他'), item('漂流星', '其他')],
        commonNote: '漂流星每区 14 个',
        unlockNote: '经禾夏 H83 的沐雪星门进入',
        islands: [
          {
            id: 'h84-1',
            no: 1,
            name: '双生屿',
            base: [item('雪松', '树')],
            additions: { rich: [], bounty: [] },
          },
          {
            id: 'h84-2',
            no: 2,
            name: '椰林屿',
            base: [item('雪草', '花')],
            additions: { rich: [], bounty: [] },
          },
        ],
      },
    ],
    rates: [
      {
        zoneId: 't31',
        zoneName: '塔法',
        code: 'T31',
        tiers: [
          { stateId: 'normal', label: '普通', percent: 55, included: true },
          { stateId: 'rich', label: '丰富', percent: 35, included: true },
          { stateId: 'bounty', label: '丰饶', percent: 10, included: true },
        ],
        note: '每 7 次登陆保底一次丰饶',
      },
      {
        zoneId: 'h83',
        zoneName: '禾夏',
        code: 'H83',
        tiers: [
          { stateId: 'normal', label: '普通', percent: 55, included: true },
          { stateId: 'rich', label: '丰富', percent: 35, included: true },
          { stateId: 'bounty', label: '丰饶', percent: 10, included: true },
        ],
        note: '每 7 次登陆保底一次丰饶',
      },
      {
        zoneId: 'h84',
        zoneName: '沐雪季',
        code: 'H84',
        tiers: [
          { stateId: 'normal', label: '普通', percent: 55, included: true },
          { stateId: 'rich', label: '丰富', percent: 35, included: true },
          { stateId: 'bounty', label: '丰饶', percent: 8, included: true },
          { label: '第 4 级', percent: 2, included: false },
        ],
        note: '第 4 级本期不收录；丰饶 7 次保底',
      },
    ],
    conflicts: [
      {
        zoneId: 'h84',
        note: 'GamesDB 记为 55/35/10 且每 7 次保底第 3 级，与木木 55/35/8 不一致，以游戏内为准',
        source: 'GamesDB',
      },
    ],
    sources: [{ label: '木木', url: 'https://example.test/mumu', date: '2026-12-01' }],
  }
}

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const key of Object.keys(value)) deepFreeze(value[key])
    Object.freeze(value)
  }
  return value
}

test('exports the fixed category order and state ids', () => {
  assert.deepEqual(CATEGORY_ORDER, ['树', '花', '果实与作物', '矿石与材料', '鱼', '昆虫', '赶海物', '其他'])
  assert.deepEqual(STATE_IDS, ['normal', 'rich', 'bounty'])
})

test('findZone resolves by id, code (case-insensitive) and name (trimmed)', () => {
  const snapshot = deepFreeze(makeFixture())
  const [t31, h83, h84] = snapshot.zones
  assert.equal(findZone(snapshot, 't31'), t31)
  assert.equal(findZone(snapshot, ' T31 '), t31)
  assert.equal(findZone(snapshot, '塔法'), t31)
  assert.equal(findZone(snapshot, ' 塔法 '), t31)
  assert.equal(findZone(snapshot, 'h83'), h83)
  assert.equal(findZone(snapshot, 'H83'), h83)
  assert.equal(findZone(snapshot, '沐雪季'), h84)
  assert.equal(findZone(snapshot, 'H84'), h84)
  assert.equal(findZone(snapshot, '不存在'), null)
  assert.equal(findZone(snapshot, ''), null)
  assert.equal(findZone(snapshot, '   '), null)
  assert.equal(findZone(snapshot, null), null)
  assert.equal(findZone(snapshot, undefined), null)
  assert.equal(findZone(null, 't31'), null)
  assert.equal(findZone({}, 't31'), null)
})

test('findIsland resolves unique islands, reports duplicate-name candidates, and honors zoneId', () => {
  const snapshot = deepFreeze(makeFixture())
  const [t31, h83, h84] = snapshot.zones

  const unique = findIsland(snapshot, 't31-1')
  assert.equal(unique.zone, t31)
  assert.equal(unique.island, t31.islands[0])

  const byName = findIsland(snapshot, ' 风铃屿 ')
  assert.equal(byName.zone, h83)
  assert.equal(byName.island, h83.islands[0])

  const scoped = findIsland(snapshot, '椰林屿', { zoneId: 'h84' })
  assert.equal(scoped.zone, h84)
  assert.equal(scoped.island, h84.islands[1])

  const scopedByCode = findIsland(snapshot, '椰林屿', { zoneId: 'T31' })
  assert.equal(scopedByCode.zone, t31)
  assert.equal(scopedByCode.island, t31.islands[0])

  const scopedByName = findIsland(snapshot, 'h84-1', { zoneId: '沐雪季' })
  assert.equal(scopedByName.zone, h84)
  assert.equal(scopedByName.island, h84.islands[0])

  const ambiguous = findIsland(snapshot, '椰林屿')
  assert.deepEqual(ambiguous, {
    candidates: [
      { zoneId: 't31', zoneName: '塔法', islandId: 't31-1', islandName: '椰林屿' },
      { zoneId: 'h84', zoneName: '沐雪季', islandId: 'h84-2', islandName: '椰林屿' },
    ],
  })

  assert.equal(findIsland(snapshot, '沙洲屿', { zoneId: 'h84' }), null)
  assert.equal(findIsland(snapshot, 'h84-2', { zoneId: 't31' }), null)
  assert.equal(findIsland(snapshot, '椰林屿', { zoneId: '不存在' }), null)
  assert.equal(findIsland(snapshot, '不存在'), null)
  assert.equal(findIsland(snapshot, ''), null)
  assert.equal(findIsland(snapshot, '   '), null)
  assert.equal(findIsland(snapshot, undefined), null)
  assert.equal(findIsland(null, 't31-1'), null)
  const missingZones = findIsland({ zones: [{ id: 'z', name: 'Z', islands: [] }] }, 'x')
  assert.equal(missingZones, null)
})

test('defaultSelection picks the first zone, first island and normal state; empty snapshots are safe', () => {
  const snapshot = deepFreeze(makeFixture())
  assert.deepEqual(defaultSelection(snapshot), { zoneId: 't31', islandId: 't31-1', stateId: 'normal' })
  assert.equal(defaultSelection({ zones: [] }), null)
  assert.equal(defaultSelection({}), null)
  assert.equal(defaultSelection(null), null)
  assert.equal(defaultSelection(undefined), null)
  assert.equal(defaultSelection({ zones: [{ id: 'z', islands: [] }] }), null)
})

test('nextSelection switches zones, islands and states without breaking valid selection', () => {
  const snapshot = deepFreeze(makeFixture())
  const start = deepFreeze({ zoneId: 't31', islandId: 't31-1', stateId: 'normal' })

  // switching zone jumps to that zone's first island and keeps a valid state
  assert.deepEqual(nextSelection(snapshot, { ...start, stateId: 'bounty' }, { zoneId: 'h84' }), {
    zoneId: 'h84',
    islandId: 'h84-1',
    stateId: 'bounty',
  })
  assert.deepEqual(nextSelection(snapshot, start, { zoneId: 'H83' }), {
    zoneId: 'h83',
    islandId: 'h83-1',
    stateId: 'normal',
  })
  assert.deepEqual(nextSelection(snapshot, start, { zoneId: '禾夏' }), {
    zoneId: 'h83',
    islandId: 'h83-1',
    stateId: 'normal',
  })

  // invalid incoming state falls back to normal on zone switch
  assert.deepEqual(
    nextSelection(snapshot, { zoneId: 't31', islandId: 't31-1', stateId: 'bogus' }, { zoneId: 'h84' }),
    { zoneId: 'h84', islandId: 'h84-1', stateId: 'normal' },
  )

  // switching island keeps the state
  assert.deepEqual(nextSelection(snapshot, { ...start, stateId: 'rich' }, { islandId: 't31-2' }), {
    zoneId: 't31',
    islandId: 't31-2',
    stateId: 'rich',
  })
  assert.deepEqual(nextSelection(snapshot, start, { islandId: ' 沙洲屿 ' }), {
    zoneId: 't31',
    islandId: 't31-2',
    stateId: 'normal',
  })

  // unresolvable island or zone patch keeps the previous selection
  assert.deepEqual(nextSelection(snapshot, { ...start, stateId: 'bounty' }, { islandId: '不存在' }), {
    zoneId: 't31',
    islandId: 't31-1',
    stateId: 'bounty',
  })
  assert.deepEqual(nextSelection(snapshot, { ...start, stateId: 'bounty' }, { islandId: 'h84-1' }), {
    zoneId: 't31',
    islandId: 't31-1',
    stateId: 'bounty',
  })
  assert.deepEqual(nextSelection(snapshot, start, { zoneId: '不存在' }), {
    zoneId: 't31',
    islandId: 't31-1',
    stateId: 'normal',
  })

  // switching state keeps zone and island; Chinese labels are accepted
  assert.deepEqual(nextSelection(snapshot, { ...start, stateId: 'rich' }, { stateId: 'bounty' }), {
    zoneId: 't31',
    islandId: 't31-1',
    stateId: 'bounty',
  })
  assert.deepEqual(nextSelection(snapshot, start, { stateId: '丰富' }), {
    zoneId: 't31',
    islandId: 't31-1',
    stateId: 'rich',
  })
  assert.deepEqual(nextSelection(snapshot, start, { stateId: '丰饶' }), {
    zoneId: 't31',
    islandId: 't31-1',
    stateId: 'bounty',
  })
  assert.deepEqual(nextSelection(snapshot, { ...start, stateId: 'rich' }, { stateId: '普通' }), {
    zoneId: 't31',
    islandId: 't31-1',
    stateId: 'normal',
  })
  assert.deepEqual(nextSelection(snapshot, { ...start, stateId: 'rich' }, { stateId: '第 4 级' }), {
    zoneId: 't31',
    islandId: 't31-1',
    stateId: 'rich',
  })

  // combined patch: valid zone and island
  assert.deepEqual(nextSelection(snapshot, start, { zoneId: 'h84', islandId: 'h84-2', stateId: 'bounty' }), {
    zoneId: 'h84',
    islandId: 'h84-2',
    stateId: 'bounty',
  })

  // invalid selection falls back to a legal default
  assert.deepEqual(nextSelection(snapshot, null, {}), {
    zoneId: 't31',
    islandId: 't31-1',
    stateId: 'normal',
  })
  assert.deepEqual(nextSelection(snapshot, { zoneId: 'zzz', islandId: 'zzz', stateId: 'zzz' }, {}), {
    zoneId: 't31',
    islandId: 't31-1',
    stateId: 'normal',
  })

  // no zones means no legal selection
  assert.equal(nextSelection({}, null, { zoneId: 't31' }), null)
  assert.equal(nextSelection(null, null, null), null)
})

test('buildIslandView: normal is base only and grouped in fixed category order', () => {
  const snapshot = deepFreeze(makeFixture())
  const view = buildIslandView(snapshot, { zoneId: 't31', islandId: 't31-1', stateId: 'normal' })
  const island = snapshot.zones[0].islands[0]

  assert.equal(view.zone, snapshot.zones[0])
  assert.equal(view.island, island)
  assert.equal(view.stateId, 'normal')
  assert.equal(view.state, snapshot.states.normal)
  assert.equal(view.baseItems.length, 8)
  assert.equal(view.additionItems.length, 0)
  assert.equal(view.items.length, 8)
  assert.equal(view.hasAdditions, false)
  assert.equal(view.emptyAdditionText, '')

  assert.deepEqual(view.groups.map((group) => group.category), CATEGORY_ORDER)
  assert.deepEqual(
    view.groups.flatMap((group) => group.items.map((entry) => entry.name)),
    ['椰子树', '白百合', '椰果', '铁矿', '海鱼', '甲虫', '螃蟹', '贝壳'],
  )
  for (const group of view.groups) {
    assert.ok(group.items.length > 0)
    for (const entry of group.items) {
      assert.equal(entry.category, group.category)
    }
  }
  const groupedTotal = view.groups.reduce((sum, group) => sum + group.items.length, 0)
  assert.equal(groupedTotal, view.items.length)
  for (const entry of view.items) {
    assert.equal(entry.added, false)
  }
  for (const entry of view.baseItems) {
    assert.equal('added' in entry, false)
  }
  assert.notEqual(view.items[0], island.base[0])
  assert.notEqual(view.baseItems[0], island.base[0])
  assert.ok(!view.items.some((entry) => entry.name === '红冰凌花' || entry.name === '橙冰凌花'))
})

test('buildIslandView: rich and bounty each add only their own layer, never each other', () => {
  const snapshot = deepFreeze(makeFixture())
  const island = snapshot.zones[0].islands[0]

  const rich = buildIslandView(snapshot, { zoneId: 't31', islandId: 't31-1', stateId: 'rich' })
  assert.equal(rich.stateId, 'rich')
  assert.equal(rich.state, snapshot.states.rich)
  assert.equal(rich.baseItems.length, 8)
  assert.equal(rich.additionItems.length, 1)
  assert.equal(rich.additionItems[0].name, '红冰凌花')
  assert.equal(rich.hasAdditions, true)
  assert.equal(rich.emptyAdditionText, '')
  assert.equal(rich.items.length, 9)
  assert.deepEqual(rich.items.map((entry) => entry.name), [
    '椰子树',
    '白百合',
    '椰果',
    '铁矿',
    '海鱼',
    '甲虫',
    '螃蟹',
    '贝壳',
    '红冰凌花',
  ])
  assert.deepEqual(
    rich.items.filter((entry) => entry.added).map((entry) => entry.name),
    ['红冰凌花'],
  )
  assert.deepEqual(
    rich.items.filter((entry) => !entry.added).map((entry) => entry.name),
    island.base.map((entry) => entry.name),
  )
  assert.ok(!rich.items.some((entry) => entry.name === '橙冰凌花' || entry.name === '蓝黄箱子'))
  assert.notEqual(rich.additionItems[0], island.additions.rich[0])
  const richFlowerGroup = rich.groups.find((group) => group.category === '花')
  assert.deepEqual(richFlowerGroup.items.map((entry) => entry.name), ['白百合', '红冰凌花'])
  assert.deepEqual(
    rich.groups.map((group) => group.category),
    CATEGORY_ORDER,
  )

  const bounty = buildIslandView(snapshot, { zoneId: 't31', islandId: 't31-1', stateId: 'bounty' })
  assert.equal(bounty.stateId, 'bounty')
  assert.equal(bounty.state, snapshot.states.bounty)
  assert.equal(bounty.additionItems.length, 2)
  assert.equal(bounty.hasAdditions, true)
  assert.equal(bounty.emptyAdditionText, '')
  assert.equal(bounty.items.length, 10)
  assert.deepEqual(
    bounty.items.filter((entry) => entry.added).map((entry) => entry.name),
    ['橙冰凌花', '蓝黄箱子'],
  )
  assert.ok(!bounty.items.some((entry) => entry.name === '红冰凌花'))
  const total = bounty.groups.reduce((sum, group) => sum + group.items.length, 0)
  assert.equal(total, bounty.items.length)
})

test('buildIslandView: missing additions yields honest empty-state text only for rich and bounty', () => {
  const snapshot = deepFreeze(makeFixture())

  const normal = buildIslandView(snapshot, { zoneId: 't31', islandId: 't31-2', stateId: 'normal' })
  assert.equal(normal.hasAdditions, false)
  assert.equal(normal.emptyAdditionText, '')
  assert.deepEqual(normal.groups.map((group) => group.category), ['树'])
  assert.deepEqual(normal.groups[0].items.map((entry) => entry.name), ['沙树'])

  const rich = buildIslandView(snapshot, { zoneId: 't31', islandId: 't31-2', stateId: 'rich' })
  assert.equal(rich.hasAdditions, false)
  assert.equal(rich.emptyAdditionText, '未查到该岛仅在丰富之屿出现的具体物品。')
  assert.equal(rich.items.length, 1)
  assert.equal(rich.items[0].added, false)
  assert.equal(rich.state, snapshot.states.rich)

  const bounty = buildIslandView(snapshot, { zoneId: 't31', islandId: 't31-2', stateId: 'bounty' })
  assert.equal(bounty.hasAdditions, false)
  assert.equal(bounty.emptyAdditionText, '未查到该岛仅在丰饶之屿出现的具体物品。')
})

test('buildIslandView: unknown state falls back to normal, invalid targets return null, partial snapshots are safe', () => {
  const snapshot = deepFreeze(makeFixture())
  const normal = buildIslandView(snapshot, { zoneId: 't31', islandId: 't31-1', stateId: 'normal' })
  const fallback = buildIslandView(snapshot, { zoneId: 't31', islandId: 't31-1', stateId: '第 4 级' })
  assert.equal(fallback.stateId, 'normal')
  assert.equal(fallback.state, snapshot.states.normal)
  assert.deepEqual(fallback.items, normal.items)
  assert.equal(fallback.emptyAdditionText, '')

  assert.equal(buildIslandView(snapshot, { zoneId: '不存在', islandId: 't31-1' }), null)
  assert.equal(buildIslandView(snapshot, { zoneId: 't31', islandId: '不存在' }), null)
  assert.equal(buildIslandView(snapshot, { zoneId: 't31', islandId: 'h84-1' }), null)
  assert.equal(buildIslandView(snapshot, {}), null)
  assert.equal(buildIslandView(null, { zoneId: 't31', islandId: 't31-1' }), null)

  const minimal = {
    zones: [
      {
        id: 'z',
        name: 'Z',
        code: 'Z',
        islands: [
          {
            id: 'i',
            name: 'I',
            base: [item('果', '果实与作物')],
            additions: {},
          },
        ],
      },
    ],
  }
  const partial = buildIslandView(minimal, { zoneId: 'z', islandId: 'i', stateId: 'rich' })
  assert.equal(partial.stateId, 'rich')
  assert.equal(partial.hasAdditions, false)
  assert.equal(partial.emptyAdditionText, '未查到该岛仅在丰富之屿出现的具体物品。')
  assert.equal(partial.state.label, '丰富')
  assert.deepEqual(partial.state.mechanism, [])
})

test('all islands and states keep fixed category order, non-empty groups and consistent counts', () => {
  const snapshot = deepFreeze(makeFixture())
  const rank = new Map(CATEGORY_ORDER.map((category, index) => [category, index]))

  for (const zone of snapshot.zones) {
    for (const island of zone.islands) {
      for (const stateId of STATE_IDS) {
        const view = buildIslandView(snapshot, { zoneId: zone.id, islandId: island.id, stateId })
        assert.equal(view.stateId, stateId)
        assert.equal(
          view.items.length,
          view.baseItems.length + (stateId === 'normal' ? 0 : view.additionItems.length),
        )
        assert.equal(
          view.items.filter((entry) => entry.added).length,
          stateId === 'normal' ? 0 : view.additionItems.length,
        )
        let lastRank = -1
        let total = 0
        for (const group of view.groups) {
          assert.ok(group.items.length > 0)
          const groupRank = rank.get(group.category)
          assert.ok(groupRank !== undefined)
          assert.ok(groupRank > lastRank, `groups out of order: ${view.groups.map((g) => g.category).join(',')}`)
          lastRank = groupRank
          total += group.items.length
          for (const entry of group.items) {
            assert.equal(entry.category, group.category)
          }
        }
        assert.equal(total, view.items.length)
        for (const entry of view.items) {
          assert.ok(rank.has(entry.category), `unknown category: ${entry.category}`)
          assert.equal(typeof entry.added, 'boolean')
        }
        for (const entry of view.items) {
          assert.ok(!COMMON_NAMES.includes(entry.name), `common item leaked into island: ${entry.name}`)
        }
      }
    }
  }
})

test('buildThreeStateView returns complete normal, rich and bounty views with summaries available', () => {
  const snapshot = deepFreeze(makeFixture())
  const result = buildThreeStateView(snapshot, { zoneId: 'h84', islandId: 'h84-2' })
  const island = snapshot.zones[2].islands[1]

  assert.equal(result.zone, snapshot.zones[2])
  assert.equal(result.island, island)
  assert.equal(result.normal.stateId, 'normal')
  assert.equal(result.rich.stateId, 'rich')
  assert.equal(result.bounty.stateId, 'bounty')
  for (const key of STATE_IDS) {
    const view = result[key]
    assert.deepEqual(Object.keys(view).sort(), [
      'additionItems',
      'baseItems',
      'emptyAdditionText',
      'groups',
      'hasAdditions',
      'island',
      'items',
      'state',
      'stateId',
      'zone',
    ])
    assert.equal(view.island, island)
    assert.equal(view.zone, snapshot.zones[2])
  }
  assert.equal(result.normal.items.length, 1)
  assert.equal(result.rich.items.length, 1)
  assert.equal(result.rich.hasAdditions, false)
  assert.equal(result.rich.emptyAdditionText, '未查到该岛仅在丰富之屿出现的具体物品。')
  assert.equal(result.bounty.emptyAdditionText, '未查到该岛仅在丰饶之屿出现的具体物品。')

  const full = buildThreeStateView(snapshot, { zoneId: 't31', islandId: 't31-1' })
  assert.equal(full.normal.items.length, 8)
  assert.equal(full.normal.hasAdditions, false)
  assert.equal(full.rich.items.length, 9)
  assert.deepEqual(
    full.rich.additionItems.map((entry) => entry.name),
    ['红冰凌花'],
  )
  assert.equal(full.bounty.items.length, 10)
  assert.deepEqual(
    full.bounty.additionItems.map((entry) => entry.name),
    ['橙冰凌花', '蓝黄箱子'],
  )
  assert.ok(!full.rich.items.some((entry) => entry.name === '橙冰凌花'))
  assert.ok(!full.bounty.items.some((entry) => entry.name === '红冰凌花'))

  assert.equal(buildThreeStateView(snapshot, { zoneId: 't31', islandId: '不存在' }), null)
  assert.equal(buildThreeStateView(snapshot, { zoneId: 't31', islandId: 'h84-1' }), null)
  assert.equal(buildThreeStateView(null, { zoneId: 't31', islandId: 't31-1' }), null)
})

test('rateForZone resolves by id, code or name and returns matching rates', () => {
  const snapshot = deepFreeze(makeFixture())
  const h84Rate = snapshot.rates[2]

  assert.equal(rateForZone(snapshot, 'h84'), h84Rate)
  assert.equal(rateForZone(snapshot, ' H84 '), h84Rate)
  assert.equal(rateForZone(snapshot, '沐雪季'), h84Rate)
  assert.equal(rateForZone(snapshot, 't31'), snapshot.rates[0])
  assert.equal(rateForZone(snapshot, 'T31'), snapshot.rates[0])
  assert.equal(rateForZone(snapshot, '禾夏'), snapshot.rates[1])
  assert.equal(rateForZone(snapshot, '不存在'), null)
  assert.equal(rateForZone(snapshot, ''), null)
  assert.equal(rateForZone(null, 't31'), null)
  assert.equal(rateForZone({}, 't31'), null)

  assert.ok(h84Rate.tiers.some((tier) => tier.label === '第 4 级' && tier.included === false))
  assert.match(h84Rate.note, /第 4 级/)
})

test('buildZoneView assembles zone, rate, conflicts and islands; common items stay at zone level', () => {
  const snapshot = deepFreeze(makeFixture())

  const h84 = buildZoneView(snapshot, 'h84')
  assert.equal(h84.zone, snapshot.zones[2])
  assert.equal(h84.rate, snapshot.rates[2])
  assert.deepEqual(h84.conflicts, [snapshot.conflicts[0]])
  assert.deepEqual(h84.islands, snapshot.zones[2].islands)
  assert.deepEqual(h84.islands.map((island) => island.name), ['双生屿', '椰林屿'])
  assert.ok(h84.zone.common.some((entry) => entry.name === '露芽'))
  assert.ok(h84.zone.common.some((entry) => entry.name === '树胶'))
  assert.ok(h84.zone.common.some((entry) => entry.name === '漂流星'))
  assert.match(h84.zone.commonNote, /14/)
  assert.match(h84.zone.unlockNote, /沐雪星门/)

  const t31 = buildZoneView(snapshot, 'T31')
  assert.equal(t31.zone, snapshot.zones[0])
  assert.equal(t31.rate, snapshot.rates[0])
  assert.deepEqual(t31.conflicts, [])
  assert.equal(t31.islands.length, 2)

  assert.equal(buildZoneView(snapshot, '不存在'), null)
  assert.equal(buildZoneView(snapshot, ''), null)
  assert.equal(buildZoneView(null, 't31'), null)
})

test('query results never duplicate zone common items into island item lists', () => {
  const snapshot = deepFreeze(makeFixture())
  const allNames = new Set()
  for (const zone of snapshot.zones) {
    for (const island of zone.islands) {
      for (const stateId of STATE_IDS) {
        const view = buildIslandView(snapshot, { zoneId: zone.id, islandId: island.id, stateId })
        for (const entry of view.items) allNames.add(entry.name)
      }
      for (const entry of [...island.base, ...island.additions.rich, ...island.additions.bounty]) {
        assert.ok(!COMMON_NAMES.includes(entry.name), `fixture island item is common: ${entry.name}`)
      }
    }
  }
  for (const name of COMMON_NAMES) {
    assert.ok(!allNames.has(name), `common item ${name} must not appear in island views`)
  }
})

test('functions do not mutate the snapshot, selection or patch', () => {
  const snapshot = deepFreeze(makeFixture())
  const selection = deepFreeze({ zoneId: 't31', islandId: 't31-1', stateId: 'rich' })
  const patch = deepFreeze({ zoneId: 'h84', islandId: 'h84-1', stateId: 'bounty' })
  const before = JSON.stringify(snapshot)

  findZone(snapshot, 't31')
  findIsland(snapshot, '椰林屿', { zoneId: 't31' })
  defaultSelection(snapshot)
  const next = nextSelection(snapshot, selection, patch)
  assert.deepEqual(next, { zoneId: 'h84', islandId: 'h84-1', stateId: 'bounty' })
  assert.deepEqual(selection, { zoneId: 't31', islandId: 't31-1', stateId: 'rich' })
  assert.deepEqual(patch, { zoneId: 'h84', islandId: 'h84-1', stateId: 'bounty' })
  buildIslandView(snapshot, selection)
  buildThreeStateView(snapshot, { zoneId: 't31', islandId: 't31-1' })
  buildZoneView(snapshot, 'h84')
  rateForZone(snapshot, 'h84')

  assert.equal(JSON.stringify(snapshot), before)
  assert.equal(JSON.stringify(selection), JSON.stringify({ zoneId: 't31', islandId: 't31-1', stateId: 'rich' }))
})

test('state mechanism text passes through for all three states, buildZoneView is read-only, and incomplete state entries stay safe', () => {
  const snapshot = deepFreeze(makeFixture())

  const normal = buildIslandView(snapshot, { zoneId: 't31', islandId: 't31-1', stateId: 'normal' })
  const rich = buildIslandView(snapshot, { zoneId: 't31', islandId: 't31-1', stateId: 'rich' })
  const bounty = buildIslandView(snapshot, { zoneId: 't31', islandId: 't31-1', stateId: 'bounty' })
  assert.deepEqual(normal.state.mechanism, [])
  assert.equal(rich.state.mechanism[0].text, '岛上资源数量更多，具体多哪些、多多少未查到')
  assert.equal(rich.state.mechanism[0].source, 'TapTap')
  assert.equal(bounty.state.mechanism[0].text, '会出现蓝黄色稀有箱子，具体内容未查到')

  const three = buildThreeStateView(snapshot, { zoneId: 't31', islandId: 't31-1' })
  assert.deepEqual(three.normal.state.mechanism, [])
  assert.equal(three.rich.state.mechanism[0].text, '岛上资源数量更多，具体多哪些、多多少未查到')
  assert.equal(three.bounty.state.mechanism[0].text, '会出现蓝黄色稀有箱子，具体内容未查到')

  const before = JSON.stringify(snapshot)
  const zoneView = buildZoneView(snapshot, 'h84')
  assert.equal(JSON.stringify(snapshot), before)
  assert.equal(zoneView.zone, snapshot.zones[2])

  // Incomplete snapshots must still expose a usable mechanism array and label.
  const partial = {
    states: {
      normal: { label: '普通' },
      rich: { label: '丰富' },
      bounty: { label: '丰饶', mechanism: [{ text: '自定义机制' }] },
    },
    zones: [
      {
        id: 'z',
        name: 'Z',
        code: 'Z',
        islands: [
          {
            id: 'i',
            name: 'I',
            base: [item('果', '果实与作物')],
            additions: { rich: [], bounty: [] },
          },
        ],
      },
    ],
  }
  const partialRich = buildIslandView(partial, { zoneId: 'z', islandId: 'i', stateId: 'rich' })
  assert.deepEqual(partialRich.state.mechanism, [])
  assert.equal(partialRich.state.label, '丰富')
  const partialThree = buildThreeStateView(partial, { zoneId: 'z', islandId: 'i' })
  assert.deepEqual(partialThree.normal.state.mechanism, [])
  assert.equal(partialThree.normal.state.label, '普通')
  assert.equal(partialThree.bounty.state.mechanism[0].text, '自定义机制')
})
