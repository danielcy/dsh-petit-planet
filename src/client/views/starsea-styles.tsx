/**
 * 「星海旅行」 presentation layer: snapshot types plus the cream-paper
 * stylesheet shared by the single-page starsea guide.
 *
 * The sheet is scoped under `.pp-starsea-root` (including `box-sizing`) so it
 * can never leak into the rest of the panel. Rendering it twice is harmless.
 */

import type { ReactNode } from 'react'

import { C } from '../theme.js'

export interface StarseaItem {
  name: string
  category: string
  catalogId?: string
  state?: string
  season?: string
}

export interface StarseaMechanism {
  text: string
  source?: string
}

export interface StarseaState {
  label: string
  fullLabel?: string
  badge?: string
  hint?: string
  mechanism?: StarseaMechanism[]
}

export interface StarseaIsland {
  id: string
  no: number
  name: string
  unlockNote?: string
  base: StarseaItem[]
  additions?: { rich?: StarseaItem[]; bounty?: StarseaItem[] }
}

export interface StarseaZone {
  id: string
  name: string
  code: string
  common: string[]
  commonNote?: string
  unlockNote?: string
  islands: StarseaIsland[]
}

export interface StarseaRateTier {
  stateId?: string
  label: string
  percent: number
  included: boolean
}

export interface StarseaRate {
  zoneId: string
  zoneName: string
  code: string
  tiers: StarseaRateTier[]
  note?: string
}

export interface StarseaConflict {
  zoneId: string
  note: string
  source?: string
}

export interface StarseaGuidePoint {
  text: string
  source?: string
  measured?: boolean
}

export interface StarseaGuideSection {
  id: string
  title: string
  summary: string
  points: StarseaGuidePoint[]
}

export interface StarseaChecklist {
  daily: string[]
  trip: string[]
}

export interface StarseaGuideContent {
  sections: StarseaGuideSection[]
  checklist: StarseaChecklist
}

export interface StarseaSource {
  label: string
  url: string
  date?: string
}

export interface StarseaSnapshot {
  version: number
  generatedAt: string
  sourceNote: string
  sources: StarseaSource[]
  stats?: Record<string, number>
  guide: StarseaGuideContent
  states: Record<string, StarseaState>
  rates: StarseaRate[]
  conflicts: StarseaConflict[]
  zones: StarseaZone[]
}

const STARSEA_CSS = `
.pp-starsea-root{position:relative;height:100%;min-height:0;display:flex;flex-direction:column;overflow:hidden;container-type:inline-size;
  color:${C.ink};background:radial-gradient(130% 80% at 8% -8%,${C.paper} 0%,${C.cream} 46%,#F0E6D6 100%);
  font-family:"PingFang SC","Hiragino Sans GB","Microsoft YaHei",-apple-system,system-ui,sans-serif;}
.pp-starsea-root *,.pp-starsea-root *::before,.pp-starsea-root *::after{box-sizing:border-box;}
.pp-starsea-root::before{content:"";position:absolute;inset:0;pointer-events:none;opacity:.5;
  background-image:radial-gradient(rgba(85,106,208,.10) .8px,transparent 1.1px),radial-gradient(rgba(181,119,49,.08) .8px,transparent 1.2px);
  background-size:19px 19px,31px 31px;background-position:2px 6px,13px 17px;}

.pp-starsea-head{position:relative;z-index:2;flex:none;display:flex;align-items:center;gap:9px;
  padding:14px 14px 11px;overflow:hidden;color:${C.cream};
  background:linear-gradient(135deg,#1E3A5F 0%,${C.night} 100%);}
.pp-starsea-head::after{content:"";position:absolute;right:-42px;top:-64px;width:150px;height:150px;border-radius:50%;
  background:radial-gradient(circle,rgba(143,211,232,.28),transparent 66%);pointer-events:none;}
.pp-starsea-back{position:relative;z-index:1;flex:none;display:inline-flex;align-items:center;gap:2px;height:30px;
  padding:0 9px;border-radius:10px;border:1px solid rgba(211,188,142,.42);background:rgba(251,243,226,.07);
  color:${C.cream};font-family:inherit;font-size:11px;font-weight:700;line-height:1;white-space:nowrap;cursor:pointer;
  transition:color .14s ease,border-color .14s ease,background .14s ease;}
.pp-starsea-back:hover{background:rgba(143,211,232,.16);border-color:rgba(143,211,232,.6);}
.pp-starsea-heading{position:relative;z-index:1;min-width:0;display:flex;flex-direction:column;gap:2px;}
.pp-starsea-title{margin:0;font-size:17px;font-weight:800;letter-spacing:.1em;line-height:1.2;color:${C.cream};}
.pp-starsea-sub{font-size:10px;color:rgba(251,243,226,.62);letter-spacing:.04em;line-height:1.45;}
.pp-starsea-head-chip{position:relative;z-index:1;flex:none;margin-left:auto;padding:2px 9px;border-radius:99px;
  font-size:9.5px;font-weight:800;letter-spacing:.08em;color:${C.night};white-space:nowrap;
  background:linear-gradient(180deg,#E8F7FC,${C.sky});border:1px solid rgba(85,106,208,.35);
  box-shadow:0 2px 6px rgba(6,12,24,.28);}

.pp-starsea-anchors{position:relative;z-index:2;flex:none;display:flex;gap:6px;overflow-x:auto;overscroll-behavior-x:contain;
  padding:8px 14px;background:rgba(251,243,226,.96);border-bottom:1px solid rgba(211,188,142,.8);
  scrollbar-width:none;-webkit-overflow-scrolling:touch;}
.pp-starsea-anchors::-webkit-scrollbar{display:none;}
.pp-starsea-anchor{flex:none;padding:4px 11px;border-radius:99px;cursor:pointer;text-decoration:none;font-size:11px;
  font-weight:600;color:${C.inkSoft};background:rgba(255,253,246,.85);border:1px solid rgba(211,188,142,.85);
  transition:background .14s ease,color .14s ease,border-color .14s ease;}
.pp-starsea-anchor:hover{color:${C.ink};border-color:${C.sky};background:#FFFDF6;}

.pp-starsea-scroll{position:relative;z-index:1;flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;padding:12px 14px 26px;
  scroll-behavior:smooth;}
.pp-starsea-scroll::-webkit-scrollbar{width:6px;}
.pp-starsea-scroll::-webkit-scrollbar-thumb{background:rgba(181,119,49,.28);border-radius:99px;}
.pp-starsea-scroll::-webkit-scrollbar-track{background:transparent;}
.pp-starsea-scroll-center{display:flex;flex-direction:column;justify-content:center;}

.pp-starsea-section{padding:2px 0 4px;scroll-margin-top:4px;}
.pp-starsea-section + .pp-starsea-section{margin-top:16px;padding-top:14px;border-top:1px dashed rgba(181,119,49,.28);}
.pp-starsea-section-head{margin:0 2px 8px;min-width:0;}
.pp-starsea-kicker{display:inline-block;margin-bottom:2px;font-size:9.5px;font-weight:800;letter-spacing:.14em;color:${C.brown};font-variant-numeric:tabular-nums;}
.pp-starsea-section-title{margin:0;font-size:15px;font-weight:800;letter-spacing:.06em;color:${C.ink};}
.pp-starsea-section-summary{margin:3px 0 0;font-size:10px;line-height:1.6;color:${C.inkSoft};}

.pp-starsea-points{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px;}
.pp-starsea-point{display:flex;flex-direction:column;gap:3px;padding:7px 9px;border-radius:10px;
  background:rgba(255,253,246,.7);border:1px solid rgba(211,188,142,.55);}
.pp-starsea-point-text{font-size:11px;line-height:1.65;color:${C.ink};word-break:break-word;}
.pp-starsea-point-meta{display:flex;flex-wrap:wrap;align-items:center;gap:4px;}
.pp-starsea-measured{display:inline-block;padding:0 6px;border-radius:99px;font-size:8.5px;font-weight:800;line-height:1.7;
  color:#8A5A18;background:rgba(245,200,75,.22);border:1px solid rgba(181,119,49,.35);}
.pp-starsea-point-source{display:inline-block;padding:0 6px;border-radius:99px;font-size:8.5px;font-weight:600;line-height:1.7;
  color:${C.inkSoft};background:rgba(251,243,226,.9);border:1px solid rgba(211,188,142,.7);}

.pp-starsea-states{display:flex;flex-direction:column;gap:7px;margin-top:8px;}
.pp-starsea-state-card{padding:9px 10px;border-radius:12px;background:linear-gradient(180deg,${C.paper} 0%,${C.cream} 100%);
  border:1px solid rgba(211,188,142,.85);box-shadow:0 3px 10px rgba(122,101,80,.05);}
.pp-starsea-state-card-head{display:flex;flex-wrap:wrap;align-items:center;gap:4px 7px;}
.pp-starsea-state-name{margin:0;font-size:11.5px;font-weight:800;letter-spacing:.04em;color:${C.ink};}
.pp-starsea-state-full{font-weight:600;color:${C.inkSoft};font-size:10px;}
.pp-starsea-state-badge{padding:1px 6px;border-radius:99px;font-size:8.5px;font-weight:800;color:#214A5E;
  background:rgba(143,211,232,.25);border:1px solid rgba(85,106,208,.28);}
.pp-starsea-state-card[data-starsea-state-card="rich"] .pp-starsea-state-badge{color:#8A5A18;background:rgba(245,200,75,.2);border-color:rgba(181,119,49,.35);}
.pp-starsea-state-card[data-starsea-state-card="bounty"] .pp-starsea-state-badge{color:#7A2E22;background:rgba(225,98,74,.14);border-color:rgba(225,98,74,.35);}
.pp-starsea-state-hint{margin:3px 0 0;font-size:9.5px;line-height:1.55;color:${C.inkSoft};}
.pp-starsea-mechanism-list{list-style:none;margin:5px 0 0;padding:0;display:flex;flex-direction:column;gap:3px;}
.pp-starsea-mechanism-list li{display:flex;flex-wrap:wrap;align-items:center;gap:3px 5px;font-size:9.5px;line-height:1.6;color:${C.inkSoft};}
.pp-starsea-mechanism{padding:8px 10px;border-radius:11px;background:rgba(255,253,246,.85);border:1px dashed rgba(181,119,49,.42);}
.pp-starsea-mechanism-title{display:block;margin-bottom:2px;font-size:9px;font-weight:800;letter-spacing:.1em;color:${C.brown};}

.pp-starsea-rates{display:flex;flex-direction:column;gap:6px;margin-top:9px;}
.pp-starsea-rate{padding:8px 10px;border-radius:12px;background:rgba(251,243,226,.85);border:1px solid rgba(211,188,142,.7);}
.pp-starsea-rate-head{display:flex;align-items:baseline;gap:6px;margin-bottom:4px;}
.pp-starsea-rate-zone{font-size:10.5px;font-weight:800;letter-spacing:.04em;color:${C.ink};}
.pp-starsea-tiers{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:4px;}
.pp-starsea-tier{display:inline-flex;align-items:baseline;gap:4px;padding:2px 7px;border-radius:9px;font-size:9.5px;
  background:${C.paper};border:1px solid rgba(211,188,142,.85);color:${C.ink};}
.pp-starsea-tier-label{font-weight:700;}
.pp-starsea-tier-percent{font-weight:800;font-variant-numeric:tabular-nums;color:${C.brown};}
.pp-starsea-tier-unincluded{background:rgba(225,98,74,.08);border-style:dashed;border-color:rgba(225,98,74,.45);}
.pp-starsea-tier-flag{font-size:8px;font-weight:800;color:${C.coral};}
.pp-starsea-rate-note{margin:5px 0 0;font-size:9px;line-height:1.55;color:${C.inkSoft};}
.pp-starsea-conflict{margin:5px 0 0;padding:5px 7px;border-radius:8px;font-size:9px;line-height:1.55;
  color:#7A2E22;background:rgba(225,98,74,.08);border-left:2px solid ${C.coral};}
.pp-starsea-conflict-source{display:inline-block;margin-right:4px;font-weight:800;}

.pp-starsea-checklists{display:flex;flex-direction:column;gap:8px;}
.pp-starsea-checklist{padding:8px 10px;border-radius:12px;background:linear-gradient(180deg,#FFF9E6 0%,${C.cream} 100%);border:1px solid rgba(211,188,142,.8);}
.pp-starsea-checklist-head{display:flex;align-items:baseline;gap:6px;margin-bottom:3px;}
.pp-starsea-checklist-title{margin:0;font-size:11px;font-weight:800;letter-spacing:.05em;color:${C.ink};}
.pp-starsea-checklist-count{font-size:8.5px;font-weight:700;color:${C.brown};}
.pp-starsea-checklist-list{margin:0;padding:0 0 0 16px;display:flex;flex-direction:column;gap:3px;}
.pp-starsea-checklist-list li{font-size:10px;line-height:1.6;color:${C.ink};}
.pp-starsea-checklist-list li::marker{color:${C.brown};font-weight:700;font-size:9px;}

.pp-starsea-query{display:flex;flex-direction:column;gap:9px;}
.pp-starsea-control-label{display:flex;align-items:baseline;gap:5px;margin:0 0 4px 2px;font-size:9px;font-weight:800;letter-spacing:.1em;color:${C.brown};}
.pp-starsea-control-label small{font-weight:600;letter-spacing:0;font-size:9px;color:${C.inkSoft};}
.pp-starsea-zones{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;}
.pp-starsea-zone-btn{display:flex;flex-direction:column;align-items:center;gap:1px;padding:6px 4px;border-radius:11px;cursor:pointer;
  font-family:inherit;color:${C.ink};background:${C.paper};border:1px solid rgba(211,188,142,.9);
  transition:background .14s ease,color .14s ease,border-color .14s ease;}
.pp-starsea-zone-btn:hover{border-color:${C.sky};}
.pp-starsea-zone-btn[aria-pressed="true"]{color:${C.cream};background:linear-gradient(135deg,#1E3A5F 0%,${C.night} 100%);border-color:${C.night};box-shadow:0 3px 8px rgba(18,35,60,.22);}
.pp-starsea-zone-name{font-size:11px;font-weight:800;letter-spacing:.04em;line-height:1.3;}
.pp-starsea-zone-code{font-size:8px;font-weight:700;letter-spacing:.08em;opacity:.72;}
.pp-starsea-zone-common{padding:8px 10px;border-radius:12px;background:rgba(255,253,246,.85);border:1px solid rgba(211,188,142,.65);}
.pp-starsea-zone-common-title{margin-bottom:4px;font-size:9.5px;font-weight:800;letter-spacing:.05em;color:${C.ink};}
.pp-starsea-zone-common-note{margin:5px 0 0;font-size:9px;line-height:1.55;color:${C.inkSoft};}
.pp-starsea-islands-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;}
.pp-starsea-island-btn{display:flex;align-items:baseline;justify-content:center;gap:3px;min-width:0;padding:5px 3px;border-radius:9px;cursor:pointer;
  font-family:inherit;font-size:10px;color:${C.ink};background:${C.paper};border:1px solid rgba(211,188,142,.8);
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;transition:background .14s ease,color .14s ease,border-color .14s ease;}
.pp-starsea-island-btn:hover{border-color:${C.sky};}
.pp-starsea-island-btn[aria-pressed="true"]{color:${C.ink};font-weight:800;background:linear-gradient(180deg,#FFE9A8,${C.gold});border-color:${C.goldDeep};box-shadow:0 2px 6px rgba(122,101,80,.16);}
.pp-starsea-island-no{font-size:8px;font-weight:800;color:${C.brown};font-variant-numeric:tabular-nums;}
.pp-starsea-island-btn[aria-pressed="true"] .pp-starsea-island-no{color:#8A5A18;}
.pp-starsea-island-name{overflow:hidden;text-overflow:ellipsis;}
.pp-starsea-island-unlock{margin:0;padding:6px 8px;border-radius:9px;font-size:9.5px;line-height:1.55;color:#8A5A18;
  background:rgba(245,200,75,.14);border:1px dashed rgba(181,119,49,.45);}
.pp-starsea-state-row{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;}
.pp-starsea-state-btn{display:flex;flex-direction:column;align-items:center;gap:1px;padding:6px 4px;border-radius:11px;cursor:pointer;
  font-family:inherit;color:${C.ink};background:${C.paper};border:1px solid rgba(211,188,142,.9);
  transition:background .14s ease,color .14s ease,border-color .14s ease;}
.pp-starsea-state-btn:hover{border-color:${C.sky};}
.pp-starsea-state-btn[aria-pressed="true"]{color:${C.cream};background:linear-gradient(135deg,${C.blue} 0%,#3F52A8 100%);border-color:${C.blue};box-shadow:0 3px 8px rgba(85,106,208,.25);}
.pp-starsea-state-btn-label{font-size:11px;font-weight:800;letter-spacing:.05em;line-height:1.3;}

.pp-starsea-result{display:flex;flex-direction:column;gap:8px;padding:10px;border-radius:14px;
  background:linear-gradient(180deg,${C.paper} 0%,${C.cream} 100%);
  border:1px solid rgba(211,188,142,.9);box-shadow:0 4px 12px rgba(122,101,80,.07),inset 0 1px 0 #fff;}
.pp-starsea-result-head{display:flex;flex-wrap:wrap;align-items:center;gap:5px 7px;}
.pp-starsea-result-island{font-size:13px;font-weight:800;letter-spacing:.04em;color:${C.ink};}
.pp-starsea-result-island-no{margin-right:2px;font-size:9px;font-weight:800;color:${C.brown};font-variant-numeric:tabular-nums;}
.pp-starsea-result-state{padding:1px 8px;border-radius:99px;font-size:9px;font-weight:800;letter-spacing:.04em;color:#214A5E;
  background:rgba(143,211,232,.25);border:1px solid rgba(85,106,208,.28);}
.pp-starsea-result[data-starsea-result-state="rich"] .pp-starsea-result-state{color:#8A5A18;background:rgba(245,200,75,.2);border-color:rgba(181,119,49,.35);}
.pp-starsea-result[data-starsea-result-state="bounty"] .pp-starsea-result-state{color:#7A2E22;background:rgba(225,98,74,.14);border-color:rgba(225,98,74,.35);}
.pp-starsea-badge{margin-left:auto;padding:1px 8px;border-radius:99px;font-size:8.5px;font-weight:800;color:#8A5A18;
  background:rgba(245,200,75,.22);border:1px solid rgba(181,119,49,.35);}
.pp-starsea-result[data-starsea-result-state="bounty"] .pp-starsea-badge{color:#7A2E22;background:rgba(225,98,74,.14);border-color:rgba(225,98,74,.35);}
.pp-starsea-tip{margin:0;padding:6px 8px;border-radius:9px;font-size:9.5px;line-height:1.55;color:${C.inkSoft};
  background:rgba(251,243,226,.85);border:1px dashed rgba(181,119,49,.32);}
.pp-starsea-groups{display:flex;flex-direction:column;gap:7px;}
.pp-starsea-group{padding:7px 8px 8px;border-radius:11px;background:rgba(255,253,246,.8);border:1px solid rgba(211,188,142,.55);}
.pp-starsea-group-title{display:flex;align-items:baseline;gap:6px;margin:0 0 5px;font-size:10px;font-weight:800;letter-spacing:.05em;color:${C.ink};}
.pp-starsea-group-count{padding:0 5px;border-radius:99px;font-size:8px;font-weight:800;color:${C.brown};background:rgba(245,200,75,.2);border:1px solid rgba(181,119,49,.3);font-variant-numeric:tabular-nums;}
.pp-starsea-items{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:4px;}
.pp-starsea-item{display:inline-flex;align-items:center;gap:3px;padding:2px 7px;border-radius:8px;font-size:10px;line-height:1.6;
  color:${C.ink};background:${C.paper};border:1px solid rgba(211,188,142,.7);}
.pp-starsea-item-added{background:linear-gradient(180deg,#FFE9A8,${C.gold});border-color:${C.goldDeep};font-weight:700;}
.pp-starsea-added-badge{padding:0 5px;border-radius:99px;font-size:7.5px;font-weight:800;line-height:1.7;color:#8A5A18;background:rgba(255,253,246,.72);border:1px solid rgba(181,119,49,.35);}
.pp-starsea-addition-empty{margin:0;padding:7px 8px;border-radius:10px;font-size:10px;line-height:1.6;text-align:center;color:${C.inkSoft};background:rgba(251,243,226,.85);border:1px dashed rgba(181,119,49,.4);}

.pp-starsea-sources{margin-top:18px;padding-top:12px;border-top:1px dashed rgba(181,119,49,.28);font-size:9.5px;line-height:1.6;color:${C.inkSoft};}
.pp-starsea-disclaimer{display:inline-block;margin-bottom:5px;padding:2px 8px;border-radius:99px;font-size:9px;font-weight:800;
  color:#7A2E22;background:rgba(225,98,74,.1);border:1px solid rgba(225,98,74,.32);}
.pp-starsea-source-note{margin:0 0 6px;}
.pp-starsea-source-list{list-style:none;margin:0 0 6px;padding:0;display:flex;flex-direction:column;gap:3px;}
.pp-starsea-source-list li{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px;}
.pp-starsea-source-list a{color:${C.brown};text-decoration:underline;text-underline-offset:2px;word-break:break-all;}
.pp-starsea-source-date{font-size:8.5px;color:${C.inkSoft};opacity:.85;}
.pp-starsea-meta{margin:0;font-size:9px;}

.pp-starsea-empty{display:flex;flex-direction:column;align-items:center;gap:8px;padding:28px 18px;text-align:center;}
.pp-starsea-empty-mark{width:44px;height:44px;display:grid;place-items:center;border-radius:50%;font-size:18px;color:${C.brown};
  background:linear-gradient(180deg,#FFF9E6 0%,${C.cream} 100%);border:1px solid rgba(181,119,49,.35);box-shadow:0 4px 12px rgba(122,101,80,.08);}
.pp-starsea-empty-title{margin:0;font-size:13px;font-weight:800;letter-spacing:.04em;color:${C.ink};}
.pp-starsea-empty-hint{margin:0;font-size:11px;line-height:1.65;color:${C.inkSoft};word-break:break-word;}
.pp-starsea-empty-action{margin-top:2px;padding:6px 16px;border-radius:99px;cursor:pointer;font-family:inherit;font-size:11px;font-weight:800;
  color:${C.ink};background:linear-gradient(180deg,#FFE9A8,${C.gold});border:1px solid rgba(181,119,49,.45);
  box-shadow:0 2px 6px rgba(122,101,80,.14);transition:filter .14s ease;}
.pp-starsea-empty-action:hover{filter:brightness(1.04);}

@container (max-width: 300px){
  .pp-starsea-islands-grid{grid-template-columns:repeat(2,minmax(0,1fr));}
  .pp-starsea-zones{grid-template-columns:repeat(2,minmax(0,1fr));}
}
`

export function StarseaStyles(): ReactNode {
  return <style>{STARSEA_CSS}</style>
}
