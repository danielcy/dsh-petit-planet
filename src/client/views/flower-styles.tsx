/**
 * Flower-guide presentation layer: snapshot types plus the cream-paper
 * stylesheet shared by the guide home, the species list and the family ladder.
 *
 * The sheet is scoped under `.pp-flower-root` (including `box-sizing`) so it can
 * never leak into the rest of the panel. Rendering it twice is harmless, so each
 * view can include it without coordinating with its parent.
 */

import { useState } from 'react'
import type { ReactNode } from 'react'

import { C } from '../theme.js'

/** A cross recipe. `self` marks a same-color pairing. */
export interface FlowerRecipe {
  parents: [string, string]
  self?: boolean
}

export interface FlowerColor {
  id: string
  name: string
  familyId: string
  tier: string
  quality?: string
  icon?: string
  origin?: string
  recipe?: FlowerRecipe
  /** Where the base color can be collected; absent for hybrids and shop seeds. */
  locations?: FlowerLocations
  /** 稀有岛屿状态（丰富之屿 / 丰饶之屿）：只有受状态锁定的基础色才有。 */
  condition?: FlowerCondition
  /** 季节限定（冰凌花 → 沐雪季），只标基础色。 */
  season?: FlowerSeason
}

export interface FlowerCondition {
  kind: 'island-state'
  value: 'rich' | 'bounty'
  label: string
  badge: string
  hint?: string
}

export interface FlowerSeason {
  value: string
  label: string
  badge: string
  hint?: string
}

export interface FlowerLocationIsland {
  name: string
  zone?: string
  zoneName?: string
}

export interface FlowerLocations {
  regions?: string[]
  islands?: FlowerLocationIsland[]
  note?: string
  universal?: boolean
}

export interface FlowerFamily {
  id: string
  name: string
  colorCount: number
  tiers: Record<string, string[] | undefined>
}

/** The subset of `data/flowers.json` these views read. */
export interface FlowerSnapshot {
  families: FlowerFamily[]
  colors: FlowerColor[]
  locationsNote?: string
}

/**
 * A flower icon from the community CDN. The whole snapshot points at one
 * third-party host, so a failed request must degrade to the quality-colored
 * fallback instead of leaving a broken image in the layout.
 */
export function FlowerImg(props: {
  src?: string
  alt?: string
  className?: string
  fallback: ReactNode
}): ReactNode {
  const [failed, setFailed] = useState(false)
  if (!props.src || failed) return <>{props.fallback}</>
  return (
    <img
      className={props.className}
      src={props.src}
      alt={props.alt ?? ''}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
    />
  )
}

export function FlowerStyles(): ReactNode {
  return <style>{FLOWER_CSS}</style>
}

const FLOWER_CSS = `
.pp-flower-root{position:relative;height:100%;min-height:0;display:flex;flex-direction:column;overflow:hidden;
  color:${C.ink};background:radial-gradient(130% 80% at 8% -8%,${C.paper} 0%,${C.cream} 46%,#F3E4CB 100%);
  font-family:"PingFang SC","Hiragino Sans GB","Microsoft YaHei",-apple-system,system-ui,sans-serif;}
.pp-flower-root *,.pp-flower-root *::before,.pp-flower-root *::after{box-sizing:border-box;}
.pp-flower-root::before{content:"";position:absolute;inset:0;pointer-events:none;opacity:.55;
  background-image:radial-gradient(rgba(181,119,49,.12) .8px,transparent 1.1px),radial-gradient(rgba(181,119,49,.08) .8px,transparent 1.2px);
  background-size:17px 17px,29px 29px;background-position:3px 5px,11px 19px;}

.pp-flower-head{position:relative;z-index:1;display:flex;align-items:center;gap:9px;padding:14px 14px 9px;flex:none;min-width:0;}
.pp-flower-heading{min-width:0;display:flex;flex-direction:column;gap:2px;}
.pp-flower-title{margin:0;font-size:17px;font-weight:800;letter-spacing:.1em;line-height:1.2;color:${C.ink};}
.pp-flower-sub{font-size:10.5px;color:${C.inkSoft};letter-spacing:.04em;line-height:1.45;}
.pp-flower-back{flex:none;width:30px;height:30px;display:grid;place-items:center;border-radius:10px;
  border:1px solid rgba(211,188,142,.9);background:rgba(255,253,246,.72);color:${C.inkSoft};
  font-family:inherit;font-size:15px;line-height:1;cursor:pointer;
  transition:color .14s ease,border-color .14s ease,background .14s ease;}
.pp-flower-back:hover{color:${C.ink};border-color:${C.gold};background:${C.paper};}

.pp-flower-scroll{position:relative;z-index:1;flex:1;overflow-y:auto;overflow-x:hidden;padding:2px 14px 20px;}
.pp-flower-scroll::-webkit-scrollbar{width:6px;}
.pp-flower-scroll::-webkit-scrollbar-thumb{background:rgba(181,119,49,.28);border-radius:99px;}
.pp-flower-scroll::-webkit-scrollbar-track{background:transparent;}

.pp-flower-module{display:flex;align-items:center;gap:12px;width:100%;padding:14px;border-radius:20px;
  text-align:left;cursor:pointer;overflow:hidden;font-family:inherit;color:${C.ink};
  background:linear-gradient(180deg,${C.paper} 0%,${C.cream} 100%);
  border:1px solid rgba(211,188,142,.95);
  box-shadow:0 12px 30px rgba(6,12,24,.10),inset 0 1px 0 #fff;
  transition:transform .16s ease,border-color .16s ease,box-shadow .16s ease;}
.pp-flower-module:hover{transform:translateY(-2px);border-color:rgba(245,200,75,.95);
  box-shadow:0 16px 34px rgba(6,12,24,.16),inset 0 1px 0 #fff;}
.pp-flower-module:active{transform:translateY(0) scale(.99);}
.pp-flower-module-icon{width:52px;height:52px;flex:none;display:grid;place-items:center;border-radius:16px;
  font-size:24px;color:${C.brown};
  background:radial-gradient(circle at 50% 38%,#FFFDF6 0%,#F5E8CE 100%);
  border:1px solid rgba(211,188,142,.8);box-shadow:inset 0 1px 0 #fff;}
.pp-flower-module-main{min-width:0;flex:1;display:flex;flex-direction:column;gap:4px;}
.pp-flower-module-title{font-size:15px;font-weight:800;letter-spacing:.05em;color:${C.ink};}
.pp-flower-module-desc{font-size:11px;line-height:1.55;color:${C.inkSoft};}
.pp-flower-module-go{flex:none;font-size:20px;line-height:1;color:${C.brown};opacity:.75;}

.pp-flower-rules{margin:0 0 12px;border-radius:16px;overflow:hidden;
  background:rgba(245,200,75,.14);border:1px solid rgba(181,119,49,.28);}
.pp-flower-rules-toggle{display:flex;align-items:center;gap:8px;width:100%;padding:9px 12px;border:0;
  background:none;cursor:pointer;text-align:left;font-family:inherit;font-size:11.5px;font-weight:800;color:${C.ink};}
.pp-flower-rules-toggle:hover{background:rgba(245,200,75,.14);}
.pp-flower-rules-caret{display:inline-block;flex:none;font-size:10px;color:${C.brown};transition:transform .16s ease;}
.pp-flower-rules-toggle[aria-expanded="true"] .pp-flower-rules-caret{transform:rotate(90deg);}
.pp-flower-rules-body{padding:0 14px 11px;font-size:11px;line-height:1.7;color:${C.inkSoft};}
.pp-flower-rules-list{margin:0;padding-left:16px;}
.pp-flower-rules-list li::marker{color:${C.brown};}
.pp-flower-rules-list li + li{margin-top:2px;}
.pp-flower-rules-note{margin:7px 0 0;padding-top:7px;border-top:1px dashed rgba(211,188,142,.85);
  font-size:10.5px;line-height:1.65;color:${C.inkSoft};}

.pp-flower-layouts{margin:10px 0 0;padding-top:10px;border-top:1px dashed rgba(211,188,142,.85);}
.pp-flower-layout-lead{margin:0 0 8px;font-size:10.5px;line-height:1.65;color:${C.inkSoft};}
.pp-flower-layout-lead b{color:${C.brown};font-weight:700;}
.pp-flower-layouts-group{margin:12px 0 6px;font-size:10.5px;font-weight:800;letter-spacing:.08em;
  color:${C.brown};}
.pp-flower-layouts-section:first-child .pp-flower-layouts-group{margin-top:4px;}
.pp-flower-layout-list{display:flex;flex-direction:column;gap:8px;}
.pp-flower-layout{margin:0;padding:9px 10px 10px;border-radius:14px;
  background:rgba(255,253,246,.92);border:1px solid rgba(211,188,142,.9);
  box-shadow:0 4px 12px rgba(122,101,80,.06);}
.pp-flower-layout[data-warn="true"]{border-color:rgba(225,98,74,.55);background:rgba(255,246,242,.95);}
.pp-flower-layout-head{display:flex;align-items:baseline;gap:8px;margin-bottom:7px;}
.pp-flower-layout-title{font-size:11.5px;font-weight:800;letter-spacing:.04em;color:${C.ink};}
.pp-flower-layout[data-warn="true"] .pp-flower-layout-title{color:${C.coral};}
.pp-flower-layout-warn{display:inline-grid;place-items:center;width:13px;height:13px;border-radius:50%;
  background:rgba(225,98,74,.16);color:${C.coral};font-size:10px;font-weight:900;line-height:1;
  transform:translateY(-1px);}
.pp-flower-layout-fit{font-size:9.5px;color:${C.inkSoft};}
.pp-flower-layout[data-warn="true"] .pp-flower-layout-fit{color:${C.coral};}
.pp-flower-plot{display:grid;grid-template-columns:repeat(var(--cols,6),34px);gap:4px;}
.pp-flower-cell{display:flex;align-items:center;justify-content:center;aspect-ratio:1;
  border-radius:5px;font-style:normal;}
.pp-flower-cell[data-kind="a"]{background:linear-gradient(180deg,#FFFDF6,${C.cream});
  border:1px solid rgba(211,188,142,.95);}
.pp-flower-cell[data-kind="b"]{background:linear-gradient(180deg,#EAF6FB,${C.sky});border:1px solid rgba(85,106,208,.28);}
.pp-flower-cell[data-kind="r"]{background:linear-gradient(180deg,#FFE9A8,${C.gold});border:1px solid rgba(181,119,49,.5);}
.pp-flower-cell[data-kind="gap"]{border:1px dashed rgba(181,119,49,.55);background:rgba(255,255,255,.35);}
.pp-flower-cell-mark{font-size:9px;font-weight:800;font-style:normal;color:${C.inkSoft};line-height:1;}
.pp-flower-cell[data-kind="b"] .pp-flower-cell-mark{color:${C.blue};}
.pp-flower-cell[data-kind="r"] .pp-flower-cell-mark{color:${C.brown};}
.pp-flower-layout-note{margin:6px 0 0;font-size:10px;line-height:1.6;color:${C.inkSoft};}

.pp-flower-family-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;}
.pp-flower-family-card{display:flex;align-items:center;gap:9px;min-width:0;padding:10px;border-radius:16px;
  text-align:left;cursor:pointer;font-family:inherit;color:${C.ink};
  background:linear-gradient(180deg,${C.paper} 0%,${C.cream} 100%);
  border:1px solid rgba(211,188,142,.95);
  box-shadow:0 6px 16px rgba(122,101,80,.10),inset 0 1px 0 #fff;
  transition:transform .16s ease,border-color .16s ease,box-shadow .16s ease;}
.pp-flower-family-card:hover{transform:translateY(-2px);border-color:rgba(245,200,75,.95);
  box-shadow:0 10px 22px rgba(122,101,80,.18),inset 0 1px 0 #fff;}
.pp-flower-family-card:active{transform:translateY(0) scale(.985);}
.pp-flower-family-icon,.pp-flower-family-iconfb{width:42px;height:42px;flex:none;border-radius:12px;
  object-fit:contain;border:1px solid rgba(211,188,142,.9);
  background:linear-gradient(150deg,#F6E9CF,#EFDDB8);}
.pp-flower-family-iconfb{display:grid;place-items:center;font-size:16px;font-weight:800;color:#FFFDF6;
  text-shadow:0 1px 2px rgba(58,46,34,.28);}
.pp-flower-family-main{min-width:0;display:flex;flex-direction:column;gap:3px;}
.pp-flower-family-name{font-size:12.5px;font-weight:800;letter-spacing:.04em;line-height:1.25;color:${C.ink};
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.pp-flower-family-count{font-size:10px;color:${C.inkSoft};font-variant-numeric:tabular-nums;}

.pp-flower-pills{position:relative;z-index:1;flex:none;display:flex;gap:6px;overflow-x:auto;overscroll-behavior-x:contain;
  padding:2px 14px 9px;scrollbar-width:none;-webkit-overflow-scrolling:touch;}
.pp-flower-pills::-webkit-scrollbar{display:none;}
.pp-flower-pill{flex:none;padding:4px 10px;border-radius:99px;cursor:pointer;font-family:inherit;font-size:11px;
  font-weight:600;color:${C.inkSoft};background:rgba(255,253,246,.85);
  border:1px solid rgba(211,188,142,.85);
  transition:background .14s ease,color .14s ease,border-color .14s ease,box-shadow .14s ease;}
.pp-flower-pill:hover{color:${C.ink};border-color:${C.gold};}
.pp-flower-pill[data-active="true"]{color:${C.ink};font-weight:800;border-color:${C.goldDeep};
  background:linear-gradient(180deg,#FFE9A8,${C.gold});box-shadow:0 2px 6px rgba(122,101,80,.16);}

.pp-flower-tier{margin-bottom:14px;}
.pp-flower-tier:last-child{margin-bottom:2px;}
.pp-flower-tier-head{display:flex;align-items:center;gap:7px;margin:0 2px 8px;font-size:12px;font-weight:800;
  letter-spacing:.06em;color:${C.ink};}
.pp-flower-tier-head::before{content:"";width:6px;height:6px;flex:none;transform:rotate(45deg);border-radius:1px;
  background:linear-gradient(140deg,${C.gold},${C.brown});box-shadow:0 0 0 2px rgba(245,200,75,.16);}
.pp-flower-tier-count{flex:none;font-size:10px;font-weight:600;color:${C.inkSoft};letter-spacing:.02em;
  font-variant-numeric:tabular-nums;}
.pp-flower-tier-head::after{content:"";flex:1;height:1px;margin-left:3px;
  background:linear-gradient(90deg,rgba(181,119,49,.3),rgba(181,119,49,0));}
.pp-flower-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:8px;}

.pp-flower-card{position:relative;display:flex;flex-direction:column;gap:5px;min-width:0;padding:7px 6px 8px;
  border-radius:14px;cursor:pointer;text-align:left;font-family:inherit;color:${C.ink};
  background:rgba(255,253,246,.92);border:1px solid rgba(211,188,142,.82);
  transition:transform .14s ease,border-color .14s ease,box-shadow .14s ease,opacity .14s ease,background .14s ease;}
.pp-flower-card:hover{transform:translateY(-2px);border-color:${C.gold};box-shadow:0 6px 14px rgba(122,101,80,.14);}
.pp-flower-card:active{transform:scale(.97);}
.pp-flower-card[data-active="true"]{border-color:${C.gold};background:linear-gradient(180deg,${C.paper} 0%,#FFF4D6 100%);
  box-shadow:0 0 0 2px rgba(245,200,75,.55),0 8px 18px rgba(122,101,80,.16);}
.pp-flower-card[data-dim="true"]{opacity:.38;}
.pp-flower-cardimg{position:relative;display:grid;place-items:center;width:100%;aspect-ratio:1;overflow:hidden;
  border-radius:10px;border:1px solid rgba(211,188,142,.62);
  background:linear-gradient(160deg,#F6E9CF,#EFDDB8);}
.pp-flower-card[data-tier="blue"] .pp-flower-cardimg{background:linear-gradient(160deg,#E3F2FA,#C3E0F2);}
.pp-flower-card[data-tier="purple"] .pp-flower-cardimg{background:linear-gradient(160deg,#EFE7F8,#DCCBEF);}
.pp-flower-card[data-tier="gold"] .pp-flower-cardimg{background:linear-gradient(160deg,#FFF3CF,${C.gold});}
.pp-flower-cardimg img{display:block;width:100%;height:100%;object-fit:contain;}
.pp-flower-imgfb{display:grid;place-items:center;width:100%;height:100%;font-size:18px;font-weight:800;
  color:#FFFDF6;text-shadow:0 1px 2px rgba(58,46,34,.28);}
.pp-flower-cardname{font-size:10.5px;font-weight:700;line-height:1.35;text-align:center;color:${C.ink};
  display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;word-break:break-word;}

.pp-flower-origin{margin-top:auto;padding-top:2px;font-size:9px;line-height:1.35;text-align:center;
  color:${C.inkSoft};word-break:break-word;}

.pp-flower-tip{position:absolute;z-index:6;width:196px;pointer-events:none;
  padding:9px 11px 10px;border-radius:12px;background:rgba(255,253,246,.98);
  border:1px solid rgba(211,188,142,.9);box-shadow:0 10px 24px rgba(58,46,34,.18);
  display:flex;flex-direction:column;gap:6px;}
.pp-flower-tip::after{content:"";position:absolute;left:50%;width:8px;height:8px;background:inherit;
  border:1px solid rgba(211,188,142,.9);transform:translateX(-50%) rotate(45deg);}
.pp-flower-tip[data-side="above"]::after{bottom:-5px;border-top:0;border-left:0;}
.pp-flower-tip[data-side="below"]::after{top:-5px;border-bottom:0;border-right:0;}
.pp-flower-tip-head{display:flex;align-items:baseline;justify-content:space-between;gap:8px;}
.pp-flower-tip-head b{font-size:11.5px;font-weight:800;color:${C.ink};}
.pp-flower-tip-head span{font-size:9px;font-weight:700;color:${C.brown};letter-spacing:.06em;}
.pp-flower-gate{position:absolute;top:7px;right:7px;z-index:2;padding:1px 6px;border-radius:999px;
  font-size:8.5px;font-weight:800;letter-spacing:.02em;color:#8A5A18;
  background:rgba(245,200,75,.9);border:1px solid rgba(181,119,49,.5);}
.pp-flower-gate-season{top:24px;color:#3F5A93;background:rgba(143,211,232,.85);border-color:rgba(85,106,208,.35);}
.pp-flower-tip-gate{margin:0;padding:4px 7px;border-radius:8px;font-size:9px;line-height:1.45;
  background:rgba(245,200,75,.24);border:1px solid rgba(181,119,49,.4);}
.pp-flower-tip-gate b{font-weight:800;color:#8A5A18;}
.pp-flower-tip-season{background:rgba(143,211,232,.24);border-color:rgba(85,106,208,.32);}
.pp-flower-tip-season b{color:#3F5A93;}
.pp-flower-tip-regions{display:flex;flex-wrap:wrap;gap:4px;}
.pp-flower-tip-regions span{padding:1.5px 7px;border-radius:999px;font-size:9px;font-weight:700;
  color:${C.brown};background:rgba(245,200,75,.22);border:1px solid rgba(211,188,142,.7);}
.pp-flower-tip-islands{display:flex;flex-wrap:wrap;gap:4px;margin:0;padding:0;list-style:none;}
.pp-flower-tip-islands li{padding:1.5px 6px;border-radius:999px;font-size:9px;color:${C.inkSoft};
  background:rgba(143,211,232,.16);border:1px solid rgba(143,211,232,.5);}
.pp-flower-tip-islands .pp-flower-tip-more{background:none;border-color:transparent;color:${C.brown};}
.pp-flower-tip-note{margin:0;font-size:9px;line-height:1.5;color:${C.inkSoft};}
.pp-flower-parents{display:flex;flex-wrap:wrap;justify-content:center;gap:4px;margin-top:auto;padding-top:3px;}
.pp-flower-parent{display:inline-flex;align-items:center;gap:3px;min-width:0;max-width:100%;
  padding:2px 6px 2px 2px;border-radius:99px;font-size:9px;font-weight:600;color:${C.inkSoft};
  background:rgba(245,200,75,.14);border:1px solid rgba(181,119,49,.28);}
.pp-flower-parentimg{width:18px;height:18px;flex:none;border-radius:50%;object-fit:contain;
  background:linear-gradient(150deg,#F6E9CF,#EFDDB8);border:1px solid rgba(211,188,142,.7);}
span.pp-flower-parentimg{display:grid;place-items:center;font-size:8px;font-weight:800;color:#FFFDF6;
  text-shadow:0 1px 1px rgba(58,46,34,.3);}
.pp-flower-parentname{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:72px;}
.pp-flower-tag{position:absolute;top:5px;right:5px;z-index:1;padding:0 5px;border-radius:99px;
  font-size:8.5px;font-weight:800;line-height:1.6;letter-spacing:.04em;color:${C.ink};pointer-events:none;
  background:linear-gradient(180deg,#FFE9A8,${C.gold});border:1px solid rgba(181,119,49,.38);
  box-shadow:0 1px 3px rgba(122,101,80,.18);}

.pp-flower-empty{padding:44px 18px;text-align:center;color:${C.inkSoft};}
.pp-flower-empty-mark{width:42px;height:42px;margin:0 auto 10px;border-radius:50%;display:grid;place-items:center;
  font-size:18px;color:${C.brown};background:rgba(245,200,75,.18);border:1px dashed rgba(181,119,49,.5);}
.pp-flower-empty-title{margin:0;font-size:13px;font-weight:800;color:${C.ink};}
.pp-flower-empty-hint{margin:6px 0 0;font-size:11px;line-height:1.6;color:${C.inkSoft};}

.pp-flower-root button:focus-visible{outline:2px solid rgba(245,200,75,.9);outline-offset:2px;}
@media (max-width:300px){
  .pp-flower-family-grid{gap:8px;}
  .pp-flower-family-card{padding:8px;gap:7px;}
  .pp-flower-family-icon,.pp-flower-family-iconfb{width:34px;height:34px;border-radius:10px;}
  .pp-flower-grid{grid-template-columns:repeat(auto-fill,minmax(84px,1fr));gap:7px;}
}
`
