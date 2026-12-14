/**
 * Fishing-guide presentation layer: snapshot types plus the cream-paper
 * stylesheet shared by the single-page 「钓鱼大师」 view.
 *
 * The sheet is scoped under `.pp-fishing-root` (including `box-sizing`) so it
 * can never leak into the rest of the panel. Rendering it twice is harmless.
 */

import type { ReactNode } from 'react'

import { C } from '../theme.js'

/** One representative fish, enriched from the codex by the build step. */
export interface FishingFish {
  name: string
  water?: string
  time?: string
  season?: string
  weather?: string
  region?: string
  quality?: string
}

/** A community claim. `measured` renders the gold 「实测」 badge. */
export interface FishingTip {
  text: string
  measured?: boolean
}

export interface FishingWater {
  id: string
  name: string
  access: string
  howTo: string
  fish: FishingFish[]
  tips?: FishingTip[]
}

export interface FishingStart {
  unlock: string[]
  steps: string[]
  negatives?: string[]
  pitfalls?: string[]
  tips?: FishingTip[]
  dishes?: Array<{ name: string; tier: string; duration: string }>
}

export interface FishingParam {
  label: string
  value: string
  unit?: string
  measured?: boolean
}

export interface FishingDiagram {
  id: string
  title: string
  size: string
  gap: string
  caption: string
}

export interface FishingComparison {
  label: string
  detail: string
}

export interface FishingPond {
  params?: FishingParam[]
  diagrams?: FishingDiagram[]
  comparison?: FishingComparison[]
  cycle?: { steps: string[]; note?: string }
  cautions?: FishingTip[]
}

export interface FishingTopFish {
  fish: string
  price: number
  water?: string
  time?: string
  season?: string
  region?: string
}

export interface FishingWeatherFish {
  fish: string
  water?: string
  time?: string
  weather?: string
  season?: string
}

export interface FishingValue {
  currency?: string
  top?: FishingTopFish[]
  weatherFish?: FishingWeatherFish[]
  notes?: string[]
}

export interface FishingCollect {
  donate?: string
  milestones?: Array<{ count: number; reward: string }>
  fourSeasons?: string
  uses?: string[]
}

export interface FishingSource {
  name: string
  url: string
  note?: string
}

/**
 * The subset of `data/fishing.json` this view reads. Every branch is optional
 * so a partially written snapshot degrades section by section instead of
 * blanking the whole page.
 */
export interface FishingSnapshot {
  version?: number | string
  generatedAt?: string
  note?: string
  sources?: FishingSource[]
  stats?: {
    waters?: number
    fishRefs?: number
    top?: number
    weatherFish?: number
    measured?: number
  }
  start?: FishingStart
  waters?: FishingWater[]
  pond?: FishingPond
  value?: FishingValue
  collect?: FishingCollect
}

export function FishingStyles(): ReactNode {
  return <style>{FISHING_CSS}</style>
}

const FISHING_CSS = `
.pp-fishing-root{position:relative;height:100%;min-height:0;display:flex;flex-direction:column;overflow:hidden;
  color:${C.ink};background:radial-gradient(130% 80% at 8% -8%,${C.paper} 0%,${C.cream} 46%,#F3E4CB 100%);
  font-family:"PingFang SC","Hiragino Sans GB","Microsoft YaHei",-apple-system,system-ui,sans-serif;}
.pp-fishing-root *,.pp-fishing-root *::before,.pp-fishing-root *::after{box-sizing:border-box;}
.pp-fishing-root::before{content:"";position:absolute;inset:0;pointer-events:none;opacity:.55;
  background-image:radial-gradient(rgba(181,119,49,.12) .8px,transparent 1.1px),radial-gradient(rgba(181,119,49,.08) .8px,transparent 1.2px);
  background-size:17px 17px,29px 29px;background-position:3px 5px,11px 19px;}

.pp-fishing-head{position:relative;z-index:2;flex:none;display:flex;align-items:center;gap:9px;
  padding:14px 14px 11px;overflow:hidden;color:${C.cream};
  background:linear-gradient(135deg,#1B2B4A 0%,#12233C 100%);}
.pp-fishing-head::after{content:"";position:absolute;right:-42px;top:-64px;width:150px;height:150px;border-radius:50%;
  background:radial-gradient(circle,rgba(245,200,75,.26),transparent 66%);pointer-events:none;}
.pp-fishing-back{position:relative;z-index:1;flex:none;width:30px;height:30px;display:grid;place-items:center;
  border-radius:10px;border:1px solid rgba(211,188,142,.42);background:rgba(251,243,226,.07);color:${C.cream};
  font-family:inherit;font-size:15px;line-height:1;cursor:pointer;
  transition:color .14s ease,border-color .14s ease,background .14s ease;}
.pp-fishing-back:hover{background:rgba(245,200,75,.16);border-color:rgba(245,200,75,.6);}
.pp-fishing-heading{position:relative;z-index:1;min-width:0;display:flex;flex-direction:column;gap:2px;}
.pp-fishing-title{margin:0;font-size:17px;font-weight:800;letter-spacing:.1em;line-height:1.2;color:${C.cream};}
.pp-fishing-sub{font-size:10px;color:rgba(251,243,226,.62);letter-spacing:.04em;line-height:1.45;}

.pp-fishing-anchors{position:relative;z-index:2;flex:none;display:flex;gap:6px;overflow-x:auto;overscroll-behavior-x:contain;
  padding:8px 14px;background:rgba(251,243,226,.96);border-bottom:1px solid rgba(211,188,142,.8);
  scrollbar-width:none;-webkit-overflow-scrolling:touch;}
.pp-fishing-anchors::-webkit-scrollbar{display:none;}
.pp-fishing-anchor{flex:none;padding:4px 12px;border-radius:99px;cursor:pointer;font-family:inherit;font-size:11px;
  font-weight:600;color:${C.inkSoft};background:rgba(255,253,246,.85);border:1px solid rgba(211,188,142,.85);
  transition:background .14s ease,color .14s ease,border-color .14s ease,box-shadow .14s ease;}
.pp-fishing-anchor:hover{color:${C.ink};border-color:${C.gold};}
.pp-fishing-anchor[data-active="true"]{color:${C.ink};font-weight:800;border-color:${C.goldDeep};
  background:linear-gradient(180deg,#FFE9A8,${C.gold});box-shadow:0 2px 6px rgba(122,101,80,.16);}

.pp-fishing-scroll{position:relative;z-index:1;flex:1;overflow-y:auto;overflow-x:hidden;padding:12px 14px 22px;
  scroll-behavior:smooth;}
.pp-fishing-scroll::-webkit-scrollbar{width:6px;}
.pp-fishing-scroll::-webkit-scrollbar-thumb{background:rgba(181,119,49,.28);border-radius:99px;}
.pp-fishing-scroll::-webkit-scrollbar-track{background:transparent;}
.pp-fishing-scroll-center{display:flex;flex-direction:column;justify-content:center;}

.pp-fishing-section{padding:2px 0 6px;scroll-margin-top:2px;}
.pp-fishing-section + .pp-fishing-section{margin-top:16px;padding-top:14px;border-top:1px dashed rgba(181,119,49,.28);}
.pp-fishing-section-head{display:flex;align-items:baseline;gap:8px;margin:0 2px 10px;min-width:0;}
.pp-fishing-kicker{flex:none;font-size:9.5px;font-weight:800;letter-spacing:.14em;color:${C.brown};
  font-variant-numeric:tabular-nums;}
.pp-fishing-section-title{margin:0;font-size:15px;font-weight:800;letter-spacing:.06em;color:${C.ink};}
.pp-fishing-section-note{margin-left:auto;min-width:0;font-size:9.5px;color:${C.inkSoft};text-align:right;
  line-height:1.4;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}

.pp-fishing-card{position:relative;padding:12px;border-radius:16px;
  background:linear-gradient(180deg,${C.paper} 0%,${C.cream} 100%);
  border:1px solid rgba(211,188,142,.9);box-shadow:0 6px 16px rgba(122,101,80,.08),inset 0 1px 0 #fff;}
.pp-fishing-card + .pp-fishing-card{margin-top:10px;}
.pp-fishing-card-title{display:flex;align-items:center;gap:6px;margin:0 0 8px;font-size:11.5px;font-weight:800;
  letter-spacing:.06em;color:${C.ink};}
.pp-fishing-card-title::before{content:"";width:6px;height:6px;flex:none;transform:rotate(45deg);border-radius:1px;
  background:linear-gradient(140deg,${C.gold},${C.brown});box-shadow:0 0 0 2px rgba(245,200,75,.16);}
.pp-fishing-card-title span{margin-left:auto;font-size:9.5px;font-weight:600;color:${C.inkSoft};letter-spacing:.02em;}
.pp-fishing-card-gold{background:linear-gradient(180deg,#FFF9E6 0%,${C.cream} 100%);border-color:rgba(245,200,75,.75);}

.pp-fishing-unlock{list-style:none;margin:0;padding:0;}
.pp-fishing-unlock li{position:relative;display:flex;gap:9px;align-items:flex-start;padding:5px 0;
  font-size:11.5px;line-height:1.55;color:${C.ink};}
.pp-fishing-unlock li + li{padding-top:8px;}
.pp-fishing-unlock li + li::before{content:"";position:absolute;left:8.5px;top:-2px;height:8px;
  border-left:1px dashed rgba(181,119,49,.5);}
.pp-fishing-unlock-num{flex:none;width:18px;height:18px;display:grid;place-items:center;border-radius:50%;
  font-size:9px;font-weight:800;color:${C.ink};font-variant-numeric:tabular-nums;
  background:linear-gradient(180deg,#FFE9A8,${C.gold});border:1px solid rgba(181,119,49,.4);}
.pp-fishing-unlock-text{min-width:0;word-break:break-word;}

.pp-fishing-negatives{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:10px;padding-top:9px;
  border-top:1px dashed rgba(211,188,142,.85);}
.pp-fishing-negatives-lead{font-size:9.5px;color:${C.inkSoft};letter-spacing:.02em;}
.pp-fishing-negative{display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:99px;
  font-size:10.5px;font-weight:700;color:#9C3524;background:rgba(225,98,74,.10);
  border:1px solid rgba(225,98,74,.32);}
.pp-fishing-negative b{font-size:9px;font-weight:900;line-height:1;}

.pp-fishing-steps{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:7px;}
.pp-fishing-step{display:flex;align-items:flex-start;gap:9px;padding:8px 9px;border-radius:12px;
  background:rgba(27,43,74,.035);border:1px dashed rgba(181,119,49,.28);}
.pp-fishing-step-num{flex:none;width:20px;height:20px;display:grid;place-items:center;border-radius:7px;
  font-size:10px;font-weight:800;color:#FFFDF6;font-variant-numeric:tabular-nums;
  background:linear-gradient(150deg,${C.brown},#8A5A18);box-shadow:inset 0 1px 0 rgba(255,255,255,.25);}
.pp-fishing-step-text{min-width:0;font-size:11.5px;line-height:1.6;color:${C.ink};word-break:break-word;}

.pp-fishing-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:5px;}
.pp-fishing-list li{position:relative;padding-left:12px;font-size:11px;line-height:1.65;color:${C.inkSoft};
  word-break:break-word;}
.pp-fishing-list li::before{content:"";position:absolute;left:2px;top:7px;width:4px;height:4px;border-radius:50%;
  background:${C.brown};opacity:.6;}

.pp-fishing-rows{display:flex;flex-direction:column;}
.pp-fishing-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.6fr);gap:2px 10px;align-items:baseline;
  padding:6px 0;}
.pp-fishing-row + .pp-fishing-row{border-top:1px dashed rgba(211,188,142,.7);}
.pp-fishing-row-main{min-width:0;font-size:11.5px;font-weight:600;color:${C.ink};word-break:break-word;}
.pp-fishing-row-meta{font-size:10px;color:${C.inkSoft};text-align:right;line-height:1.5;
  font-variant-numeric:tabular-nums;overflow-wrap:anywhere;}

.pp-fishing-tip{margin:0;padding:7px 9px;border-radius:11px;font-size:10.5px;line-height:1.65;color:${C.ink};
  background:rgba(143,211,232,.12);border:1px solid rgba(143,211,232,.45);}
.pp-fishing-tip + .pp-fishing-tip{margin-top:6px;}
.pp-fishing-tip b{font-weight:800;color:#2C5C74;}

.pp-fishing-measured{display:inline-flex;align-items:center;margin-left:5px;padding:0 5px;border-radius:99px;
  font-size:8.5px;font-weight:800;line-height:1.65;letter-spacing:.04em;color:#8A5A18;white-space:nowrap;
  background:linear-gradient(180deg,#FFE9A8,${C.gold});border:1px solid rgba(181,119,49,.45);
  vertical-align:1px;}

.pp-fishing-waters{display:flex;flex-direction:column;gap:10px;}
.pp-fishing-water{padding:12px;border-radius:16px;background:linear-gradient(180deg,${C.paper} 0%,${C.cream} 100%);
  border:1px solid rgba(211,188,142,.9);box-shadow:0 6px 16px rgba(122,101,80,.08),inset 0 1px 0 #fff;}
.pp-fishing-water-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;}
.pp-fishing-water-name{margin:0;font-size:13px;font-weight:800;letter-spacing:.05em;color:${C.ink};}
.pp-fishing-access{flex:none;padding:1px 7px;border-radius:99px;font-size:9.5px;font-weight:700;color:${C.brown};
  background:rgba(245,200,75,.18);border:1px solid rgba(181,119,49,.35);}
.pp-fishing-water-how{margin:0 0 8px;font-size:10.5px;line-height:1.65;color:${C.inkSoft};word-break:break-word;}
.pp-fishing-fishes{list-style:none;margin:0 0 8px;padding:0;display:flex;flex-direction:column;gap:4px;}
.pp-fishing-fish{display:grid;grid-template-columns:minmax(0,1fr) max-content;gap:8px;align-items:baseline;
  padding:3px 8px;border-radius:8px;background:rgba(143,211,232,.10);border:1px solid rgba(143,211,232,.28);}
.pp-fishing-fish-name{min-width:0;font-size:11px;font-weight:600;color:${C.ink};overflow-wrap:anywhere;}
.pp-fishing-fish-meta{font-size:9.5px;line-height:1.45;color:#2C5C74;text-align:right;white-space:nowrap;
  font-variant-numeric:tabular-nums;}
.pp-fishing-water-tips{margin-top:2px;}

.pp-fishing-note{margin:9px 2px 0;font-size:9.5px;line-height:1.65;color:${C.inkSoft};word-break:break-word;}
.pp-fishing-note b{color:${C.brown};font-weight:700;}

.pp-fishing-params{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-bottom:10px;}
.pp-fishing-param{padding:9px 10px;border-radius:13px;background:linear-gradient(180deg,${C.paper} 0%,${C.cream} 100%);
  border:1px solid rgba(211,188,142,.9);box-shadow:0 3px 10px rgba(122,101,80,.06);}
.pp-fishing-param-label{display:block;font-size:9.5px;line-height:1.45;color:${C.inkSoft};}
.pp-fishing-param-value{display:flex;align-items:baseline;flex-wrap:wrap;margin-top:3px;font-size:17px;
  font-weight:800;line-height:1.15;color:${C.ink};font-variant-numeric:tabular-nums;overflow-wrap:anywhere;}
.pp-fishing-param-value small{margin-left:2px;font-size:10px;font-weight:600;color:${C.inkSoft};}

.pp-fishing-diagram{margin:0;padding:11px;border-radius:16px;
  background:linear-gradient(180deg,${C.paper} 0%,${C.cream} 100%);
  border:1px solid rgba(211,188,142,.9);box-shadow:0 6px 16px rgba(122,101,80,.08),inset 0 1px 0 #fff;}
.pp-fishing-diagram + .pp-fishing-diagram{margin-top:10px;}
.pp-fishing-diagram-head{display:flex;align-items:baseline;gap:8px;margin-bottom:9px;min-width:0;}
.pp-fishing-diagram-title{min-width:0;font-size:11.5px;font-weight:800;color:${C.ink};letter-spacing:.02em;}
.pp-fishing-diagram-size{flex:none;margin-left:auto;font-size:10px;font-weight:700;color:${C.brown};
  font-variant-numeric:tabular-nums;white-space:nowrap;}
.pp-fishing-pond-stage{padding:12px 10px 8px;border-radius:12px;border:1px dashed rgba(181,119,49,.32);
  background:radial-gradient(circle at 50% 18%,#F8F2E3 0%,#EFE3CB 100%);}
.pp-fishing-pond-row{display:flex;align-items:flex-end;justify-content:center;gap:8px;}
.pp-fishing-pond-wrap{flex:1 1 0;min-width:0;}
.pp-fishing-pond{position:relative;display:flex;align-items:center;justify-content:center;width:100%;
  border-radius:10px;border:2px solid rgba(85,106,208,.30);
  background:linear-gradient(160deg,#EDF9FC 0%,#CBE7F0 58%,#AFD7E5 100%);
  box-shadow:0 4px 10px rgba(122,101,80,.12),inset 0 0 0 1px rgba(255,255,255,.7);}
.pp-fishing-pond-edge{position:absolute;inset:5px;border-radius:6px;
  border:1px solid rgba(85,106,208,.32);
  background:linear-gradient(180deg,rgba(255,255,255,.34),rgba(255,255,255,0) 55%);}
.pp-fishing-pond-label{position:relative;z-index:1;font-size:10px;font-weight:800;color:#2C5C74;
  font-variant-numeric:tabular-nums;letter-spacing:.02em;text-shadow:0 1px 0 rgba(255,255,255,.65);}
.pp-fishing-gap{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;
  align-self:center;flex:none;max-width:58px;font-size:9px;line-height:1.3;color:${C.inkSoft};
  text-align:center;font-variant-numeric:tabular-nums;}
.pp-fishing-gap-arrow{flex:none;font-size:13px;line-height:1;color:${C.brown};}
.pp-fishing-gap-text{overflow-wrap:anywhere;}
.pp-fishing-gap-below{flex-direction:row;max-width:none;width:100%;margin-top:9px;padding-top:6px;
  border-top:1px dashed rgba(181,119,49,.55);font-size:9.5px;line-height:1.5;}
.pp-fishing-diagram-caption{margin:9px 0 0;font-size:10px;line-height:1.6;color:${C.inkSoft};
  word-break:break-word;}

.pp-fishing-rank-head{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;padding:0 2px 6px;
  border-bottom:1px solid rgba(181,119,49,.25);font-size:9.5px;font-weight:800;letter-spacing:.08em;
  color:${C.brown};}
.pp-fishing-rank-head span:last-child{text-align:right;}
.pp-fishing-rank{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 10px;align-items:baseline;
  padding:7px 2px;}
.pp-fishing-rank + .pp-fishing-rank{border-top:1px dashed rgba(211,188,142,.7);}
.pp-fishing-rank-main{min-width:0;display:flex;flex-direction:column;gap:1px;}
.pp-fishing-rank-name{font-size:11.5px;font-weight:700;color:${C.ink};overflow-wrap:anywhere;}
.pp-fishing-rank-no{display:inline-block;min-width:15px;margin-right:4px;font-size:9px;font-weight:800;
  color:${C.brown};font-variant-numeric:tabular-nums;}
.pp-fishing-rank-meta{font-size:9.5px;line-height:1.45;color:${C.inkSoft};overflow-wrap:anywhere;}
.pp-fishing-rank-price{font-size:14px;font-weight:800;line-height:1.2;color:${C.ink};text-align:right;
  white-space:nowrap;font-variant-numeric:tabular-nums;}
.pp-fishing-rank-price small{margin-left:1px;font-size:9px;font-weight:600;color:${C.inkSoft};}
.pp-fishing-rank[data-top="true"] .pp-fishing-rank-price{color:#8A5A18;}

.pp-fishing-weathers{display:flex;flex-wrap:wrap;gap:6px;}
.pp-fishing-weather{display:flex;flex-direction:column;gap:1px;max-width:100%;padding:5px 8px;border-radius:10px;
  background:rgba(143,211,232,.12);border:1px solid rgba(143,211,232,.45);}
.pp-fishing-weather-name{font-size:10.5px;font-weight:700;color:${C.ink};overflow-wrap:anywhere;}
.pp-fishing-weather-meta{font-size:9px;line-height:1.4;color:#2C5C74;overflow-wrap:anywhere;}

.pp-fishing-text{margin:0 0 8px;font-size:11px;line-height:1.65;color:${C.inkSoft};word-break:break-word;}
.pp-fishing-subtitle{margin:9px 0 5px;font-size:10.5px;font-weight:800;letter-spacing:.04em;color:${C.brown};}

.pp-fishing-sources{display:flex;flex-direction:column;gap:6px;}
.pp-fishing-source{display:flex;flex-direction:column;gap:1px;padding:6px 8px;border-radius:9px;text-decoration:none;
  background:rgba(245,200,75,.10);border:1px solid rgba(211,188,142,.7);
  transition:background .14s ease,border-color .14s ease;}
.pp-fishing-source:hover{background:rgba(245,200,75,.18);border-color:${C.gold};}
.pp-fishing-source-name{font-size:10.5px;font-weight:700;color:${C.ink};}
.pp-fishing-source-note{font-size:9px;line-height:1.45;color:${C.inkSoft};overflow-wrap:anywhere;}
.pp-fishing-foot{margin-top:16px;padding-top:12px;border-top:1px dashed rgba(181,119,49,.35);}
.pp-fishing-foot-note{margin:10px 0 0;text-align:center;font-size:9.5px;letter-spacing:.04em;color:${C.inkSoft};}

.pp-fishing-empty{padding:44px 16px;text-align:center;color:${C.inkSoft};}
.pp-fishing-empty-mark{width:42px;height:42px;margin:0 auto 10px;border-radius:50%;display:grid;place-items:center;
  font-size:18px;color:${C.brown};background:rgba(245,200,75,.18);border:1px dashed rgba(181,119,49,.5);}
.pp-fishing-empty-title{margin:0;font-size:13px;font-weight:800;color:${C.ink};}
.pp-fishing-empty-hint{margin:6px 0 0;font-size:11px;line-height:1.65;color:${C.inkSoft};}
.pp-fishing-empty-action{margin-top:12px;padding:7px 16px;border-radius:99px;cursor:pointer;font-family:inherit;
  font-size:11px;font-weight:800;color:${C.ink};background:linear-gradient(180deg,#FFE9A8,${C.gold});
  border:1px solid rgba(181,119,49,.45);}

.pp-fishing-root button:focus-visible{outline:2px solid rgba(245,200,75,.9);outline-offset:2px;}
@media (max-width:340px){
  .pp-fishing-card{padding:10px;}
  .pp-fishing-water{padding:10px;}
  .pp-fishing-diagram{padding:10px;}
  .pp-fishing-param-value{font-size:15px;}
  .pp-fishing-param{padding:8px;}
  .pp-fishing-pond-row{gap:10px;}
  .pp-fishing-gap{max-width:52px;font-size:8.5px;}
  .pp-fishing-pond-label{font-size:9px;}
  .pp-fishing-rank-price{font-size:13px;}
  .pp-fishing-section-note{display:none;}
}

@media (prefers-reduced-motion: reduce){
  .pp-fishing-scroll{scroll-behavior:auto;}
  .pp-fishing-anchor,.pp-fishing-back,.pp-fishing-empty-action,.pp-fishing-source{transition:none;}
}
`
