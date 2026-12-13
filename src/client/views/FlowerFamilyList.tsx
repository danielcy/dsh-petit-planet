/**
 * 花种列表: a collapsible rule strip plus one card per species.
 *
 * Cards use the first base color as their thumbnail; when the snapshot is
 * missing (or still loading) the view shows an empty state instead of throwing.
 * SSR-safe: no browser globals are read while rendering.
 */

import { useState } from 'react'
import type { ReactNode } from 'react'

import { initialOf } from '../theme.js'
import type { FlowerColor, FlowerFamily, FlowerSnapshot } from './flower-styles.js'
import { FlowerImg } from './flower-styles.js'
import { FlowerStyles } from './flower-styles.js'
import { FlowerLayouts } from './flower-layouts.js'
import { FLOWER_LIMITS, FLOWER_RULES } from '../../shared/flower-rules.js'

const RULES_TITLE = '怎么杂交 · 同种相邻、留空位、每天浇水'


function emptyColorById(flowers: FlowerSnapshot | null | undefined): Map<string, FlowerColor> {
  const colors = Array.isArray(flowers?.colors) ? flowers.colors : []
  return new Map(colors.map(color => [color.id, color]))
}

/** First base color listed by the family; the list thumbnail. */
function familyThumb(family: FlowerFamily, byId: Map<string, FlowerColor>): FlowerColor | null {
  const baseIds = Array.isArray(family.tiers?.base) ? family.tiers.base : []
  for (const id of baseIds) {
    const color = byId.get(id)
    if (color) return color
  }
  return null
}

/** Total colors, preferring the snapshot's count and falling back to the tiers. */
function familyCount(family: FlowerFamily): number {
  if (typeof family.colorCount === 'number' && Number.isFinite(family.colorCount)) {
    return family.colorCount
  }
  let count = 0
  for (const ids of Object.values(family.tiers ?? {})) {
    if (Array.isArray(ids)) count += ids.length
  }
  return count
}

function FlowerEmpty(props: { kind: string; title: string; hint: string }): ReactNode {
  return (
    <div className="pp-flower-empty" data-flower-empty={props.kind}>
      <div className="pp-flower-empty-mark" aria-hidden="true">◇</div>
      <p className="pp-flower-empty-title">{props.title}</p>
      <p className="pp-flower-empty-hint">{props.hint}</p>
    </div>
  )
}

export function FlowerFamilyList({
  flowers,
  onPickFamily,
  onHome,
  rulesOpenDefault = false,
}: {
  flowers: FlowerSnapshot | null | undefined
  onPickFamily: (familyId: string) => void
  onHome?: () => void
  rulesOpenDefault?: boolean
}): ReactNode {
  const [rulesOpen, setRulesOpen] = useState(rulesOpenDefault)

  const families = Array.isArray(flowers?.families) ? flowers.families : []
  const byId = emptyColorById(flowers)

  return (
    <div className="pp-flower-root">
      <FlowerStyles />
      <div className="pp-flower-head">
        {onHome ? (
          <button
            type="button"
            className="pp-flower-back"
            data-flower-home="true"
            aria-label="回到攻略首页"
            onClick={onHome}
          >
            ←
          </button>
        ) : null}
        <span className="pp-flower-heading">
          <h2 className="pp-flower-title">鲜花杂交</h2>
          <span className="pp-flower-sub">
            {families.length > 0 ? `${families.length} 个花种 · 选一个看四段阶梯` : '按花种查看四段阶梯'}
          </span>
        </span>
      </div>

      <div className="pp-flower-scroll">
        <section className="pp-flower-rules" data-open={rulesOpen ? 'true' : undefined}>
          <button
            type="button"
            className="pp-flower-rules-toggle"
            aria-expanded={rulesOpen}
            onClick={() => setRulesOpen(open => !open)}
          >
            <span className="pp-flower-rules-caret" aria-hidden="true">▸</span>
            <span>{RULES_TITLE}</span>
          </button>
          {rulesOpen ? (
            <div className="pp-flower-rules-body" data-flower-rules-body="true">
              <ul className="pp-flower-rules-list">
                {FLOWER_RULES.map(rule => <li key={rule.title}>{rule.title}：{rule.text}</li>)}
              </ul>
              <FlowerLayouts />
              <p className="pp-flower-rules-note">
                {FLOWER_LIMITS}
              </p>
            </div>
          ) : null}
        </section>

        {families.length === 0 ? (
          <FlowerEmpty
            kind="data"
            title="花卉数据还没准备好"
            hint="等星布谷地的档案同步完成后，再回来看看花种吧。"
          />
        ) : (
          <div className="pp-flower-family-grid" data-flower-families="true">
            {families.map(family => {
              const thumb = familyThumb(family, byId)
              const count = familyCount(family)
              return (
                <button
                  type="button"
                  className="pp-flower-family-card"
                  key={family.id}
                  data-flower-family={family.id}
                  data-flower-colors={count}
                  onClick={() => onPickFamily(family.id)}
                >
                  <FlowerImg
                    className="pp-flower-family-icon"
                    src={thumb?.icon}
                    fallback={(
                      <span className="pp-flower-family-iconfb" aria-hidden="true">
                        {initialOf(family.name)}
                      </span>
                    )}
                  />
                  <span className="pp-flower-family-main">
                    <span className="pp-flower-family-name">{family.name}</span>
                    <span className="pp-flower-family-count">{count} 色</span>
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
