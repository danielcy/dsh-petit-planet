import assert from 'node:assert/strict'
import test from 'node:test'

import {
  bwikiPageToRecord,
  cleanWikiValue,
  extractBwikiListRows,
  isBlockedBwikiPage,
  parsePrice,
  parseWikiTemplate,
} from '../src/shared/codex-bwiki.js'

test('parses newline templates with ordered params, aliases, and prices', () => {
  const parsed = parseWikiTemplate(
    '{{植物\n|编号=\n|类别=种子\n|类型=种子\n|稀有度=1\n|描述=第一行<br>第二行\n|获得途径=格连商店购买\n|售价=1\n|成熟周期=2天\n}}',
  )
  assert.equal(parsed.template, '植物')
  assert.deepEqual(parsed.params.map((param) => param.label), [
    '编号',
    '类别',
    '类型',
    '稀有度',
    '描述',
    '获得途径',
    '售价',
    '成熟周期',
  ])
  assert.equal(parsed.values['获得途径'], '格连商店购买')
  assert.equal(parsed.values['编号'], '')
  assert.equal(cleanWikiValue('第一行<br>第二行'), '第一行\n第二行')
})

test('parses prices with and without an explicit currency', () => {
  assert.deepEqual(parsePrice('1'), { amount: 1, currency: '碎钱' })
  assert.deepEqual(parsePrice('万象礼券*30'), { amount: 30, currency: '万象礼券' })
  assert.deepEqual(parsePrice('48 碎钱'), { amount: 48, currency: '碎钱' })
  assert.equal(parsePrice(''), null)
  assert.equal(parsePrice('面议'), null)
})

test('converts a raw seed page into a planting-material record', () => {
  const record = bwikiPageToRecord('小麦种子', {
    pageid: 8815,
    revision: 16507,
    timestamp: '2026-12-10T09:18:25Z',
    content:
      '{{植物\n|编号=\n|类别=种子\n|类型=种子\n|稀有度=1\n|描述=埋到土中能种出小麦。<br>只能种出小麦。\n|获得途径=格连商店购买\n|售价=1\n|成熟周期=2天\n}}',
  })
  assert.equal(record.ok, true)
  assert.equal(record.category, '种植材料')
  assert.equal(record.subcategory, '种子')
  assert.deepEqual(record.sellPrice, { amount: 1, currency: '碎钱' })
  assert.equal(record.purchasePrice, null)
  assert.deepEqual(record.facts, [
    { label: '类型', value: '种子' },
    { label: '稀有度', value: '1' },
    { label: '获取方式', value: '格连商店购买' },
    { label: '成熟周期', value: '2天' },
  ])
  assert.equal(record.rawValues['编号'], '')
})

test('extracts deduplicated member rows and detects blocked pages', () => {
  const html = `
    <table>
      <tr class="divsort" data-name="小麦种子" data-param1="种子">
        <td><img src="//patchwiki.biligame.com/images/xbgd/thumb/1/2/seed.png/96px-seed.png"></td>
      </tr>
      <tr class="divsort" data-name="小麦种子" data-param1="种子"><td></td></tr>
      <tr class="divsort" data-name="番茄苗" data-param1="植株"><td></td></tr>
    </table>`
  assert.deepEqual(
    extractBwikiListRows(html).map((row) => [row.title, row.group, row.icon]),
    [
      ['小麦种子', '种子', 'https://patchwiki.biligame.com/images/xbgd/thumb/1/2/seed.png/96px-seed.png'],
      ['番茄苗', '植株', ''],
    ],
  )
  assert.equal(isBlockedBwikiPage(567, '<html>请求已被拦截</html>'), true)
  assert.equal(isBlockedBwikiPage(200, '<html><table></table></html>'), false)
})
