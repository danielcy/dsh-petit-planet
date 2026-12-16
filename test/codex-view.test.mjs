// Behaviour checks for the 图鉴 (codex) view.
// The view is bundled to a temporary ESM file with esbuild, then rendered
// with react-dom/server so the tests exercise the real component.
//
// Run with: node --test test/codex-view.test.mjs

import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import test, { after } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { buildSync } from 'esbuild'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const repoRoot = fileURLToPath(new URL('..', import.meta.url))
const tmpDir = await mkdtemp(join(repoRoot, 'test', '.codex-build-'))

after(async () => {
  await rm(tmpDir, { recursive: true, force: true })
})

buildSync({
  entryPoints: [join(repoRoot, 'src/client/codex/CodexView.tsx')],
  outfile: join(tmpDir, 'CodexView.mjs'),
  bundle: true,
  format: 'esm',
  jsx: 'automatic',
  platform: 'node',
  target: 'node20',
  external: ['react', 'react-dom', 'react/jsx-runtime'],
  logLevel: 'silent',
})

const codex = await import(pathToFileURL(join(tmpDir, 'CodexView.mjs')).href)
const { CodexView, QUALITY_COLORS, SEARCH_DEBOUNCE_MS, formatQuality } = codex

// ---------------------------------------------------------------------------
// Fixture: eleven categories, one large category (家具, 130 items) to exercise
// the 60-per-batch grid, two searchable names, and one neighbour entry.
// ---------------------------------------------------------------------------

const QUALITY_CYCLE = ['白色', '蓝色', '紫色', '金色', '幻彩']

function makeItem(category, index, subcategory) {
  return {
    id: `fixture:${category}:${index}`,
    name: `测试${category}${String(index).padStart(3, '0')}`,
    category,
    subcategory,
    quality: QUALITY_CYCLE[index % QUALITY_CYCLE.length],
    qualityLevel: index % QUALITY_CYCLE.length,
    icon: `https://example.test/icons/${encodeURIComponent(category)}-${index}.png`,
    description: '来自测试快照的描述。\n第二行说明。',
    facts: [
      { label: '颜色', value: '白色、棕色' },
      { label: '获取方式', value: '测试商店' },
    ],
  }
}

const categorySpecs = [
  { id: '家具', count: 130, subcategories: ['功能家具', '装饰物'], items: 130 },
  { id: '服饰', count: 590, subcategories: ['上装', '饰品'], items: 3 },
  { id: '妆容', count: 33, subcategories: ['眼睛', '眉毛', '面妆'], items: 2 },
  { id: '发型', count: 30, subcategories: ['短发'], items: 2 },
  { id: '生物', count: 317, subcategories: ['走兽'], items: 2 },
  { id: '植物', count: 202, subcategories: ['树木'], items: 2 },
  { id: '菜肴', count: 121, subcategories: ['主食'], items: 2 },
  { id: '露卡果实', count: 23, subcategories: ['普通'], items: 2 },
  { id: '杂物', count: 16, subcategories: ['杂项'], items: 2 },
  { id: '种植材料', count: 489, subcategories: ['种子', '植株', '肥料'], items: 3 },
  { id: '友邻', count: 12, subcategories: [], items: 0 },
]

const categories = categorySpecs.map(spec => ({
  id: spec.id,
  name: spec.id,
  count: spec.count,
  subcategories: spec.subcategories.map(name => ({ id: name, name, count: 1 })),
}))

const items = []
for (const spec of categorySpecs) {
  for (let index = 1; index <= spec.items; index += 1) {
    const subcategory = spec.subcategories.length === 0
      ? '未分类'
      : spec.subcategories[index % spec.subcategories.length]
    items.push(makeItem(spec.id, index, subcategory))
  }
}

// Two searchable entries in different categories.
const appleLamp = items.find(item => item.id === 'fixture:家具:90')
appleLamp.name = '稀有苹果灯'
appleLamp.quality = '紫色'
const appleCape = items.find(item => item.id === 'fixture:服饰:1')
appleCape.name = '苹果披风'
appleCape.purchasePrice = { amount: 30, currency: '万象礼券' }
appleCape.sellPrice = { amount: 48, currency: '碎钱' }

const neighbors = [
  {
    id: 'neighbor:yunguo',
    name: '云果',
    job: '种植家',
    birthday: '9月19日',
    origin: '禾夏',
    introTitle: '粒粒皆辛苦，蔬果配五谷',
    introText: '云果趴在田地里，认真检查蔬果作物们。\n胆小腼腆的云果又被吓了一跳。',
    avatar: 'https://example.test/neighbors/yunguo-avatar.png',
    portrait: 'https://example.test/neighbors/yunguo.png',
    likes: [
      { name: '外婆菜饭', detail: '香糯的大米配上各种蔬菜。', icon: 'https://example.test/likes/cai-fan.png' },
      { name: '苹果', detail: '苹果的甜味刚刚好。', icon: 'https://example.test/likes/apple.png' },
    ],
    giftGuide: {
      功能: '帮浇水+种植园',
      喜爱: '外婆菜饭、竹香苹果冰、苹果',
      好感: '农牧装饰、绿色、红色',
      反感: '黑色、塑料',
    },
  },
  {
    id: 'neighbor:other',
    name: '测试友邻',
    job: '旅行家',
    birthday: '1月1日',
    origin: '星海',
    introText: '一位路过的旅行家。',
    avatar: 'https://example.test/neighbors/other-avatar.png',
    portrait: '',
    likes: [],
  },
]

const catalog = {
  version: 'test',
  generatedAt: '2026-12-13T00:00:00.000Z',
  source: 'fixture',
  dataSources: [
    { id: 'planet_wiki', label: 'planet_wiki 1.0 公测图鉴', fetchedAt: '2026-12-13T00:00:00.000Z' },
    { id: 'bwiki', label: 'BWIKI 星布谷地图鉴', fetchedAt: '2026-12-16T07:30:39.219Z', scope: '种植材料' },
    { id: 'game', label: 'planet_wiki 游戏数据', fetchedAt: '2026-12-16T08:11:53.000Z' },
  ],
  categories,
  items,
  neighbors,
}

function render(props) {
  return renderToStaticMarkup(React.createElement(CodexView, props))
}

function countMatches(markup, pattern) {
  return (markup.match(pattern) ?? []).length
}

// ---------------------------------------------------------------------------

test('品质色映射：幻彩/金/紫/蓝/绿/白', () => {
  const cases = [
    ['幻彩', '幻彩'],
    ['金色', '金'],
    ['紫色', '紫'],
    ['蓝色', '蓝'],
    ['绿色', '绿'],
    ['白色', '白'],
  ]
  for (const [quality, key] of cases) {
    const formatted = formatQuality(quality)
    assert.equal(formatted.key, key, `${quality} 应映射到 ${key}`)
    assert.equal(formatted.label, quality)
    assert.equal(formatted.color, QUALITY_COLORS[key])
  }
  assert.equal(formatQuality('幻彩').color, QUALITY_COLORS['幻彩'])
  assert.equal(formatQuality('未知品质').key, null)
  assert.equal(formatQuality(undefined).label, '未标注')
  assert.equal(SEARCH_DEBOUNCE_MS, 200)
})

test('index 渲染十一个分类名与各自数量', () => {
  const markup = render({ catalog })

  for (const spec of categorySpecs) {
    assert.ok(
      markup.includes(`data-codex-category="${spec.id}"`),
      `缺少分类卡片：${spec.id}`,
    )
    assert.ok(markup.includes(`data-codex-count="${spec.count}"`), `分类 ${spec.id} 数量不符`)
  }

  // Category names are visible labels, not just ids in data attributes.
  assert.match(markup, />图鉴</)
  for (const name of ['家具', '服饰', '妆容', '发型', '生物', '植物', '菜肴', '露卡果实', '杂物', '种植材料', '友邻']) {
    assert.ok(markup.includes(`>${name}<`), `缺少分类名文本：${name}`)
  }
  assert.equal(countMatches(markup, /data-codex-category="/g), 11)
  assert.ok(markup.includes('loading="lazy"'))
  assert.match(markup, /referrerpolicy="no-referrer"/i)
})

test('条目详情展示结构化购买价与售价，缺失价格不显示价格区', () => {
  const cape = render({ catalog, initial: { view: 'entry', entryId: appleCape.id } })
  assert.ok(cape.includes('data-codex-prices="item"'))
  assert.ok(cape.includes('data-codex-price="purchase"'))
  assert.ok(cape.includes('data-codex-price="sell"'))
  assert.match(cape, /购买价/)
  assert.match(cape, /30 万象礼券/)
  assert.match(cape, /售价/)
  assert.match(cape, /48 碎钱/)

  const unpriced = items.find(item => item.id === 'fixture:菜肴:1')
  const plain = render({ catalog, initial: { view: 'entry', entryId: unpriced.id } })
  assert.ok(!plain.includes('data-codex-prices="item"'))
})

test('图鉴显示数据来源时间与本地覆盖状态', () => {
  const withOverlay = {
    ...catalog,
    overlay: {
      applied: true,
      state: 'applied',
      added: 2,
      updated: 1,
      generatedAt: '2026-12-16T08:00:00.000Z',
      snapshotFetchedAt: '2026-12-16T07:59:00.000Z',
      lastSuccessAt: '2026-12-16T08:00:00.000Z',
    },
  }
  const markup = render({ catalog: withOverlay })
  assert.ok(markup.includes('data-codex-data-status="view"'))
  assert.ok(markup.includes('data-codex-overlay-state="applied"'))
  assert.match(markup, /数据来源时间：2026-12-16T07:59:00.000Z/)
  assert.match(markup, /本地覆盖快照：生效中/)
  assert.match(markup, /新增 2 条/)
  assert.match(markup, /更新 1 条/)
  assert.match(markup, /上次成功 2026-12-16T08:00:00.000Z/)
  assert.match(markup, /数据来源：planet_wiki 1.0 公测图鉴；BWIKI 星布谷地图鉴；planet_wiki 游戏数据。/)

  const base = render({ catalog })
  assert.ok(base.includes('data-codex-overlay-state="none"'))
  assert.match(base, /本地覆盖快照：未启用/)
  assert.match(base, /数据来源时间：2026-12-13T00:00:00.000Z/)
  assert.match(base, /数据来源：planet_wiki 1\.0 公测图鉴/)
})

test('progress 存在时出现角标，未传时不出现', () => {
  const withProgress = render({ catalog, progress: { 家具: { cur: 12, total: 130 } } })
  assert.equal(countMatches(withProgress, /data-codex-progress="/g), 1)
  assert.ok(withProgress.includes('data-codex-progress="家具"'))
  assert.ok(withProgress.includes('>12/130<'))

  const withoutProgress = render({ catalog })
  assert.equal(countMatches(withoutProgress, /data-codex-progress/g), 0)
  assert.ok(!withoutProgress.includes('12/130'))
})

test('分类页默认只显示前 60 条', () => {
  const markup = render({ catalog, initial: { view: 'category', categoryId: '家具' } })

  const ids = [...markup.matchAll(/data-codex-item="([^"]+)"/g)].map(match => match[1])
  assert.equal(ids.length, 60)
  assert.equal(new Set(ids).size, 60, '60 条切片不应有重复 id')
  assert.ok(markup.includes('已显示 60 / 130'))
  assert.ok(markup.includes('data-codex-item="fixture:家具:1"'))
  assert.ok(markup.includes('data-codex-item="fixture:家具:60"'))
  assert.ok(!markup.includes('data-codex-item="fixture:家具:61"'))

  // Subcategory pills: 全部 plus the declared subcategories.
  assert.ok(markup.includes('>全部<'))
  assert.ok(markup.includes('>功能家具<'))
  assert.ok(markup.includes('>装饰物<'))
})

test('友邻立绘是空串时回退到头像', () => {
  const markup = render({ catalog, initial: { view: 'entry', entryId: 'neighbor:other' } })
  assert.ok(markup.includes('src="https://example.test/neighbors/other-avatar.png"'))
  assert.ok(!markup.includes('pp-codex-imgfb"'), '不应退化成首字色块')
})

test('搜索按名称筛出跨分类条目，空结果有空状态', () => {
  const matched = render({ catalog, initial: { search: '苹果' } })

  assert.ok(matched.includes('data-codex-search-hit="item:fixture:家具:90"'))
  assert.ok(matched.includes('稀有苹果灯'))
  assert.ok(matched.includes('data-codex-search-hit="item:fixture:服饰:1"'))
  assert.ok(matched.includes('苹果披风'))
  assert.equal(countMatches(matched, /data-codex-search-hit="/g), 2)
  assert.ok(!matched.includes('data-codex-search-hit="item:fixture:服饰:2"'))

  // Case-insensitive substring matching works for ASCII names too.
  const upperCased = render({
    catalog: {
      ...catalog,
      items: [{ ...items[0], name: 'Apple Lamp' }],
      neighbors: [],
    },
    initial: { search: 'apple' },
  })
  assert.ok(upperCased.includes('Apple Lamp'))

  const empty = render({ catalog, initial: { search: '不存在的东西xyz' } })
  assert.ok(empty.includes('没有找到匹配的图鉴条目'))
  assert.equal(countMatches(empty, /data-codex-empty="search"/g), 1)
})

test('友邻详情包含生日、职业、来历与「喜好礼物」', () => {
  const markup = render({ catalog, initial: { view: 'entry', entryId: 'neighbor:yunguo' } })

  assert.ok(markup.includes('data-codex-entry="neighbor:yunguo"'))
  assert.ok(markup.includes('云果'))
  assert.ok(markup.includes('生日'))
  assert.ok(markup.includes('9月19日'))
  assert.ok(markup.includes('职业'))
  assert.ok(markup.includes('种植家'))
  assert.ok(markup.includes('来历'))
  assert.ok(markup.includes('禾夏'))
  assert.ok(markup.includes('喜好礼物'))
  assert.ok(markup.includes('外婆菜饭'))
  assert.ok(markup.includes('帮浇水+种植园'))
})

test('条目详情渲染品质、子类、描述与 facts 定义列表', () => {
  const markup = render({ catalog, initial: { view: 'entry', entryId: 'fixture:家具:90' } })

  assert.ok(markup.includes('data-codex-entry="fixture:家具:90"'))
  assert.ok(markup.includes('稀有苹果灯'))
  assert.ok(markup.includes('data-codex-quality="紫"'))
  assert.ok(markup.includes('功能家具'))
  assert.ok(markup.includes('来自测试快照的描述。'))
  assert.match(markup, /<dl[^>]*data-codex-facts="item"/)
  assert.match(markup, /<dt>颜色<\/dt><dd>白色、棕色<\/dd>/)
})

test('有分布数据时渲染区域与星屿，没有时不渲染', () => {
  const located = {
    ...catalog,
    items: [
      {
        ...items[0],
        id: 'fixture:located',
        name: '白冰凌花',
        locations: {
          regions: ['沐雪季'],
          islands: [
            { name: '松泉屿', zone: 'h84', zoneName: '沐雪季', code: 'H84' },
            { name: '雪原屿', zone: 'h84', zoneName: '沐雪季', code: 'H84' },
          ],
        },
      },
    ],
    neighbors: [],
  }

  const markup = render({ catalog: located, initial: { view: 'entry', entryId: 'fixture:located' } })
  assert.ok(markup.includes('data-codex-dist="islands"'))
  assert.ok(markup.includes('沐雪季'))
  assert.ok(markup.includes('松泉屿'))
  assert.ok(markup.includes('雪原屿'))
  assert.ok(markup.includes('版本差异以游戏内为准'))
  assert.equal(countMatches(markup, /<li class="pp-codex-dist-island"/g), 2)

  const plain = render({ catalog, initial: { view: 'entry', entryId: 'fixture:家具:90' } })
  assert.equal(plain.includes('data-codex-dist='), false)
})

test('有生长信息时渲染种子到采摘的链路与成熟天数', () => {
  const grown = {
    ...catalog,
    items: [
      {
        ...items[0],
        id: 'fixture:grown',
        name: '白百合',
        subcategory: '花',
        growth: {
          familyId: 'lily',
          familyName: '百合',
          source: 'seed',
          maturityDays: 2,
          stages: ['种子', '花苗', '花苞', '花株'],
          harvest: '采摘',
          origin: '禾夏',
          note: '初始花种：格连商店 2 个基础色。',
        },
      },
    ],
    neighbors: [],
  }

  const markup = render({ catalog: grown, initial: { view: 'entry', entryId: 'fixture:grown' } })
  assert.ok(markup.includes('data-codex-growth="seed"'))
  assert.ok(markup.includes('生长过程'))
  assert.ok(markup.includes('种子'))
  assert.ok(markup.includes('花株'))
  assert.ok(markup.includes('成熟 2 天'))
  assert.ok(markup.includes('采摘'))
  assert.ok(markup.includes('格连商店'))
  assert.ok(markup.includes('图鉴收录的是采摘后的花朵'))

  const hybrid = {
    ...catalog,
    items: [
      {
        ...items[0],
        id: 'fixture:hybrid',
        name: '黑绒百合',
        subcategory: '花',
        growth: { ...grown.items[0].growth, source: 'hybrid', maturityDays: 1, stages: ['花苞', '花株'], note: null },
      },
    ],
    neighbors: [],
  }
  const hybridMarkup = render({
    catalog: hybrid,
    initial: { view: 'entry', entryId: 'fixture:hybrid' },
  })
  assert.ok(hybridMarkup.includes('成熟 1 天'))
  assert.ok(hybridMarkup.includes('杂交获得'))
  assert.equal(hybridMarkup.includes('种子'), false)
})

test('稀有状态与季节限定在分布卡里单独提示', () => {
  const gated = {
    ...catalog,
    items: [
      {
        ...items[0],
        id: 'fixture:gated',
        name: '白百子莲',
        category: '植物',
        subcategory: '花',
        locations: {
          regions: ['塔法'],
          islands: [],
          condition: {
            kind: 'island-state',
            value: 'bounty',
            label: '丰饶之屿',
            badge: '仅在丰饶之屿出现',
            hint: '更罕见的物产丰饶之屿',
          },
          note: '星海花种：只能探索星海获取',
        },
      },
    ],
    neighbors: [],
  }

  const markup = render({ catalog: gated, initial: { view: 'entry', entryId: 'fixture:gated' } })
  assert.ok(markup.includes('data-codex-condition="bounty"'))
  assert.ok(markup.includes('仅在丰饶之屿出现'))
  assert.ok(markup.includes('普通岛屿遇不到这个颜色'))
  assert.ok(markup.includes('不是固定产地'))
  assert.ok(markup.includes('社区整理的星屿产出'))

  const seasonal = {
    ...catalog,
    items: [
      {
        ...items[0],
        id: 'fixture:season',
        name: '白冰凌花',
        locations: {
          regions: ['沐雪季'],
          islands: [],
          season: { value: '沐雪季', label: '沐雪季', badge: '沐雪季限定', hint: 'S1' },
        },
      },
    ],
    neighbors: [],
  }
  const seasonMarkup = render({ catalog: seasonal, initial: { view: 'entry', entryId: 'fixture:season' } })
  assert.ok(seasonMarkup.includes('data-codex-season="沐雪季"'))
  assert.ok(seasonMarkup.includes('只在 沐雪季 的星屿上出现'))
})

test('生物的出现条件进入分布卡，并从条目档案里去重', () => {
  const creature = {
    ...catalog,
    items: [
      {
        ...items[0],
        id: 'fixture:creature',
        name: '三色锦鲤',
        category: '生物',
        subcategory: '水生',
        facts: [
          { label: '出没时间', value: '夜间' },
          { label: '活跃天气', value: '雪天、晴天' },
          { label: '活跃季节', value: '沐雪季' },
          { label: '获取方式', value: '钓鱼' },
        ],
        locations: {
          regions: [],
          islands: [],
          appearance: { times: ['夜间'], weathers: ['雪天', '晴天'], seasons: ['沐雪季'] },
        },
      },
    ],
    neighbors: [],
  }

  const markup = render({
    catalog: creature,
    initial: { view: 'entry', entryId: 'fixture:creature' },
  })
  assert.ok(markup.includes('data-codex-appear="true"'))
  assert.ok(markup.includes('出现条件'))
  assert.ok(markup.includes('夜间'))
  assert.ok(markup.includes('晴天'))
  assert.equal(markup.includes('<dt>活跃天气</dt>'), false, '档案里不应重复出现活跃天气')
  assert.ok(markup.includes('<dt>获取方式</dt>'))
})

test('没有图标的条目使用品质色块与名称首字兜底', () => {
  const noIcon = {
    ...catalog,
    items: [{ ...items[0], id: 'fixture:noicon', name: '无图标', icon: '' }],
    neighbors: [],
  }
  const index = render({
    catalog: {
      ...noIcon,
      categories: [{ id: '家具', name: '家具', count: 1, subcategories: [] }],
    },
  })
  assert.ok(index.includes('pp-codex-imgfb"'), '索引卡片应出现色块兜底')
  assert.ok(index.includes('>家<'), '兜底块应显示分类首字')

  const entry = render({ catalog: noIcon, initial: { view: 'entry', entryId: 'fixture:noicon' } })
  assert.ok(entry.includes('pp-codex-imgfb"'))
  assert.ok(entry.includes('>无<'), '兜底块应显示条目名称首字')
  assert.ok(!entry.includes('src=""'), '不应渲染空 src')
})

test('onExit 只在传入时渲染退出按钮', () => {
  const withExit = render({ catalog, onExit: () => {} })
  assert.ok(withExit.includes('>退出<'))

  const withoutExit = render({ catalog })
  assert.ok(!withoutExit.includes('>退出<'))
})
