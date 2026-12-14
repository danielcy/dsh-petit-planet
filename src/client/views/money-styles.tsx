/**
 * 「赚大钱」 presentation layer: snapshot types plus the cream-paper
 * stylesheet shared by the single-page money guide.
 *
 * The sheet is scoped under `.pp-money-root` (including `box-sizing`) so it
 * can never leak into the rest of the panel. Rendering it twice is harmless.
 */

import type { ReactNode } from 'react'

import { C } from '../theme.js'

/** A step in the daily order: do it in this sequence, every day. */
export interface MoneyStep {
  title: string
  text: string
}

/** A one-off opening bonus. `badge` carries the limit, e.g. 「开局前 3 次」. */
export interface MoneyOneOff {
  title: string
  badge: string
  text: string
}

export interface MoneyDaily {
  id: string
  title: string
  text: string
  points: string[]
}

export interface MoneyLoop {
  id: string
  title: string
  text: string
  hint: string
}

export interface MoneyLong {
  id: string
  title: string
  text: string
  tiers: string[]
}

export interface MoneyGoal {
  name: string
  cost: number
  requirement: string
}

export interface MoneyKeep {
  name: string
  note: string
}

export interface MoneyRulerItem {
  name: string
  price: number
}

export interface MoneyRuler {
  group: string
  items: MoneyRulerItem[]
  note: string
}

export interface MoneySource {
  label: string
  url: string
}

/**
 * The subset of `data/money.json` this view reads. Every list is rendered
 * defensively, so a partially written snapshot degrades section by section
 * instead of blanking the whole page.
 */
export interface MoneySnapshot {
  version: number
  generatedAt?: string
  note: string
  order: MoneyStep[]
  oneOff: MoneyOneOff[]
  daily: MoneyDaily[]
  loop: MoneyLoop[]
  long: MoneyLong[]
  goals: MoneyGoal[]
  keep: MoneyKeep[]
  ruler: MoneyRuler[]
  sources: MoneySource[]
  stats?: Record<string, unknown>
}

export function MoneyStyles(): ReactNode {
  return <style>{MONEY_CSS}</style>
}

const MONEY_CSS = `
.pp-money-root{position:relative;height:100%;min-height:0;display:flex;flex-direction:column;overflow:hidden;container-type:inline-size;
  color:${C.ink};background:radial-gradient(130% 80% at 8% -8%,${C.paper} 0%,${C.cream} 46%,#F3E4CB 100%);
  font-family:"PingFang SC","Hiragino Sans GB","Microsoft YaHei",-apple-system,system-ui,sans-serif;}
.pp-money-root *,.pp-money-root *::before,.pp-money-root *::after{box-sizing:border-box;}
.pp-money-root::before{content:"";position:absolute;inset:0;pointer-events:none;opacity:.55;
  background-image:radial-gradient(rgba(181,119,49,.12) .8px,transparent 1.1px),radial-gradient(rgba(181,119,49,.08) .8px,transparent 1.2px);
  background-size:17px 17px,29px 29px;background-position:3px 5px,11px 19px;}

.pp-money-head{position:relative;z-index:2;flex:none;display:flex;align-items:center;gap:9px;
  padding:14px 14px 11px;overflow:hidden;color:${C.cream};
  background:linear-gradient(135deg,${C.nightSoft} 0%,${C.night} 100%);}
.pp-money-head::after{content:"";position:absolute;right:-42px;top:-64px;width:150px;height:150px;border-radius:50%;
  background:radial-gradient(circle,rgba(245,200,75,.26),transparent 66%);pointer-events:none;}
.pp-money-back{position:relative;z-index:1;flex:none;display:inline-flex;align-items:center;gap:2px;height:30px;
  padding:0 9px;border-radius:10px;border:1px solid rgba(211,188,142,.42);background:rgba(251,243,226,.07);
  color:${C.cream};font-family:inherit;font-size:11px;font-weight:700;line-height:1;white-space:nowrap;cursor:pointer;
  transition:color .14s ease,border-color .14s ease,background .14s ease;}
.pp-money-back:hover{background:rgba(245,200,75,.16);border-color:rgba(245,200,75,.6);}
.pp-money-heading{position:relative;z-index:1;min-width:0;display:flex;flex-direction:column;gap:2px;}
.pp-money-title{margin:0;font-size:17px;font-weight:800;letter-spacing:.1em;line-height:1.2;color:${C.cream};}
.pp-money-sub{font-size:10px;color:rgba(251,243,226,.62);letter-spacing:.04em;line-height:1.45;}
.pp-money-coin{position:relative;z-index:1;flex:none;margin-left:auto;padding:2px 9px;border-radius:99px;
  font-size:9.5px;font-weight:800;letter-spacing:.08em;color:#8A5A18;white-space:nowrap;
  background:linear-gradient(180deg,#FFE9A8,${C.gold});border:1px solid rgba(181,119,49,.45);
  box-shadow:0 2px 6px rgba(6,12,24,.28);}

.pp-money-anchors{position:relative;z-index:2;flex:none;display:flex;gap:6px;overflow-x:auto;overscroll-behavior-x:contain;
  padding:8px 14px;background:rgba(251,243,226,.96);border-bottom:1px solid rgba(211,188,142,.8);
  scrollbar-width:none;-webkit-overflow-scrolling:touch;}
.pp-money-anchors::-webkit-scrollbar{display:none;}
.pp-money-anchor{flex:none;padding:4px 12px;border-radius:99px;cursor:pointer;font-family:inherit;font-size:11px;
  font-weight:600;color:${C.inkSoft};background:rgba(255,253,246,.85);border:1px solid rgba(211,188,142,.85);
  transition:background .14s ease,color .14s ease,border-color .14s ease,box-shadow .14s ease;}
.pp-money-anchor:hover{color:${C.ink};border-color:${C.gold};}
.pp-money-anchor[data-active="true"]{color:${C.ink};font-weight:800;border-color:${C.goldDeep};
  background:linear-gradient(180deg,#FFE9A8,${C.gold});box-shadow:0 2px 6px rgba(122,101,80,.16);}

.pp-money-scroll{position:relative;z-index:1;flex:1;overflow-y:auto;overflow-x:hidden;padding:12px 14px 22px;
  scroll-behavior:smooth;}
.pp-money-scroll::-webkit-scrollbar{width:6px;}
.pp-money-scroll::-webkit-scrollbar-thumb{background:rgba(181,119,49,.28);border-radius:99px;}
.pp-money-scroll::-webkit-scrollbar-track{background:transparent;}
.pp-money-scroll-center{display:flex;flex-direction:column;justify-content:center;}

.pp-money-section{padding:2px 0 6px;scroll-margin-top:2px;}
.pp-money-section + .pp-money-section{margin-top:16px;padding-top:14px;border-top:1px dashed rgba(181,119,49,.28);}
.pp-money-section-head{display:flex;align-items:baseline;gap:8px;margin:0 2px 10px;min-width:0;}
.pp-money-kicker{flex:none;font-size:9.5px;font-weight:800;letter-spacing:.14em;color:${C.brown};
  font-variant-numeric:tabular-nums;}
.pp-money-section-title{margin:0;font-size:15px;font-weight:800;letter-spacing:.06em;color:${C.ink};}
.pp-money-section-note{margin-left:auto;min-width:0;font-size:9.5px;color:${C.inkSoft};text-align:right;
  line-height:1.4;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}

.pp-money-note{margin:9px 2px 0;font-size:9.5px;line-height:1.65;color:${C.inkSoft};word-break:break-word;}

/* 01 每日顺序 ---------------------------------------------------------- */
.pp-money-steps{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;}
.pp-money-step{position:relative;display:grid;grid-template-columns:22px minmax(0,1fr);
  grid-template-areas:"num title" "num text";gap:1px 7px;align-items:start;padding:10px;border-radius:14px;
  background:linear-gradient(180deg,${C.paper} 0%,${C.cream} 100%);
  border:1px solid rgba(211,188,142,.9);box-shadow:0 4px 12px rgba(122,101,80,.07),inset 0 1px 0 #fff;}
.pp-money-step-num{grid-area:num;width:22px;height:22px;display:grid;place-items:center;border-radius:8px;
  font-size:10px;font-weight:800;color:${C.ink};font-variant-numeric:tabular-nums;
  background:linear-gradient(180deg,#FFE9A8,${C.gold});border:1px solid rgba(181,119,49,.4);}
.pp-money-step-title{grid-area:title;min-width:0;font-size:11px;font-weight:800;line-height:1.45;color:${C.ink};
  letter-spacing:.02em;word-break:break-word;}
.pp-money-step-text{grid-area:text;min-width:0;font-size:10px;line-height:1.55;color:${C.inkSoft};word-break:break-word;}

.pp-money-oneoff{margin-top:10px;padding:11px 12px;border-radius:15px;
  background:linear-gradient(180deg,#FFF9E6 0%,${C.cream} 100%);
  border:1px dashed rgba(181,119,49,.5);box-shadow:0 4px 12px rgba(122,101,80,.05);}
.pp-money-oneoff-head{display:flex;align-items:baseline;flex-wrap:wrap;gap:4px 8px;margin-bottom:4px;}
.pp-money-oneoff-name{font-size:11px;font-weight:800;letter-spacing:.06em;color:${C.ink};}
.pp-money-oneoff-cap{padding:1px 7px;border-radius:99px;font-size:9px;font-weight:700;color:#8A5A18;
  background:rgba(245,200,75,.18);border:1px solid rgba(181,119,49,.32);}
.pp-money-oneoff-list{display:flex;flex-direction:column;}
.pp-money-oneoff-item{display:flex;align-items:flex-start;gap:8px;padding:7px 0;}
.pp-money-oneoff-item + .pp-money-oneoff-item{border-top:1px dashed rgba(211,188,142,.75);}
.pp-money-oneoff-badge{flex:none;margin-top:1px;padding:1px 7px;border-radius:99px;white-space:nowrap;
  font-size:8.5px;font-weight:800;line-height:1.65;letter-spacing:.02em;color:#8A5A18;
  background:linear-gradient(180deg,#FFE9A8,${C.gold});border:1px solid rgba(181,119,49,.45);}
.pp-money-oneoff-main{min-width:0;display:flex;flex-direction:column;gap:1px;}
.pp-money-oneoff-title{font-size:10.5px;font-weight:700;line-height:1.45;color:${C.ink};word-break:break-word;}
.pp-money-oneoff-text{font-size:10px;line-height:1.55;color:${C.inkSoft};word-break:break-word;}

/* 02 每日必做 ---------------------------------------------------------- */
.pp-money-dailies{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;}
.pp-money-daily{padding:11px;border-radius:15px;background:linear-gradient(180deg,${C.paper} 0%,${C.cream} 100%);
  border:1px solid rgba(211,188,142,.9);box-shadow:0 4px 12px rgba(122,101,80,.07),inset 0 1px 0 #fff;}
.pp-money-daily-title{display:flex;align-items:center;gap:5px;margin:0 0 4px;font-size:12px;font-weight:800;
  letter-spacing:.03em;color:${C.ink};}
.pp-money-daily-title::before{content:"";flex:none;width:5px;height:5px;transform:rotate(45deg);border-radius:1px;
  background:linear-gradient(140deg,${C.gold},${C.brown});}
.pp-money-daily-text{margin:0 0 7px;font-size:10px;line-height:1.6;color:${C.inkSoft};word-break:break-word;}
.pp-money-points{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:4px;}
.pp-money-points li{position:relative;padding-left:11px;font-size:10.5px;line-height:1.55;color:${C.ink};
  word-break:break-word;}
.pp-money-points li::before{content:"";position:absolute;left:1px;top:6px;width:4px;height:4px;border-radius:50%;
  background:${C.brown};opacity:.65;}

/* 03 可循环刷 ---------------------------------------------------------- */
.pp-money-loops{display:flex;flex-direction:column;padding:2px 11px;border-radius:15px;
  background:linear-gradient(180deg,${C.paper} 0%,${C.cream} 100%);
  border:1px solid rgba(211,188,142,.9);box-shadow:0 4px 12px rgba(122,101,80,.07),inset 0 1px 0 #fff;}
.pp-money-loop{display:grid;grid-template-columns:minmax(0,1fr) max-content;gap:4px 10px;align-items:center;
  padding:8px 0;}
.pp-money-loop + .pp-money-loop{border-top:1px dashed rgba(211,188,142,.7);}
.pp-money-loop-main{min-width:0;display:flex;flex-direction:column;gap:1px;}
.pp-money-loop-title{font-size:11.5px;font-weight:700;letter-spacing:.02em;color:${C.ink};}
.pp-money-loop-text{font-size:10px;line-height:1.55;color:${C.inkSoft};word-break:break-word;}
.pp-money-loop-hint{justify-self:end;padding:2px 7px;border-radius:8px;white-space:nowrap;
  font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:9px;font-weight:700;line-height:1.6;
  color:#2C5C74;font-variant-numeric:tabular-nums;
  background:rgba(143,211,232,.16);border:1px solid rgba(143,211,232,.5);}

/* 04 长线 -------------------------------------------------------------- */
.pp-money-longs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;}
.pp-money-long{padding:11px;border-radius:15px;background:linear-gradient(180deg,${C.paper} 0%,${C.cream} 100%);
  border:1px solid rgba(211,188,142,.9);box-shadow:0 4px 12px rgba(122,101,80,.07),inset 0 1px 0 #fff;}
.pp-money-long-title{margin:0 0 4px;font-size:11.5px;font-weight:800;letter-spacing:.04em;color:${C.ink};}
.pp-money-long-text{margin:0;font-size:10px;line-height:1.55;color:${C.inkSoft};word-break:break-word;}
.pp-money-tiers{display:flex;flex-wrap:wrap;gap:4px;margin-top:7px;}
.pp-money-tier{padding:1px 7px;border-radius:99px;font-size:8.5px;font-weight:700;line-height:1.7;
  letter-spacing:.01em;color:#8A5A18;font-variant-numeric:tabular-nums;
  background:linear-gradient(180deg,#FFE9A8,${C.gold});border:1px solid rgba(181,119,49,.4);}

.pp-money-goals{margin-top:10px;padding:12px;border-radius:16px;
  background:linear-gradient(180deg,#FFF9E6 0%,${C.cream} 100%);
  border:1px solid rgba(245,200,75,.72);box-shadow:0 5px 14px rgba(122,101,80,.08),inset 0 1px 0 #fff;}
.pp-money-goals-head{display:flex;align-items:baseline;flex-wrap:wrap;gap:4px 8px;margin-bottom:8px;}
.pp-money-subhead{margin:0;font-size:11.5px;font-weight:800;letter-spacing:.06em;color:${C.ink};}
.pp-money-goals-cap{margin-left:auto;font-size:9px;color:${C.inkSoft};}
.pp-money-goals-grid{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);gap:10px;}
.pp-money-goal-list,.pp-money-keeps{min-width:0;}
.pp-money-minihead{margin:0 0 4px;font-size:9.5px;font-weight:800;letter-spacing:.08em;color:${C.brown};}
.pp-money-goal{display:grid;grid-template-columns:minmax(0,1fr) max-content;gap:1px 8px;align-items:baseline;
  padding:6px 0;}
.pp-money-goal + .pp-money-goal{border-top:1px dashed rgba(211,188,142,.75);}
.pp-money-goal-name{min-width:0;font-size:11px;font-weight:700;color:${C.ink};overflow-wrap:anywhere;}
.pp-money-goal-cost{font-size:12.5px;font-weight:800;line-height:1.2;color:#8A5A18;text-align:right;
  white-space:nowrap;font-variant-numeric:tabular-nums;}
.pp-money-goal-cost small{margin-left:1px;font-size:8.5px;font-weight:600;color:${C.inkSoft};}
.pp-money-goal-req{grid-column:1 / -1;font-size:9.5px;line-height:1.45;color:${C.inkSoft};overflow-wrap:anywhere;}
.pp-money-keep-list{display:flex;flex-direction:column;gap:5px;}
.pp-money-keep{display:flex;flex-direction:column;gap:0;padding:4px 7px;border-radius:9px;
  background:rgba(143,211,232,.12);border:1px solid rgba(143,211,232,.4);}
.pp-money-keep-name{font-size:10px;font-weight:800;line-height:1.4;color:${C.ink};overflow-wrap:anywhere;}
.pp-money-keep-note{font-size:8.5px;font-style:normal;font-weight:600;line-height:1.4;color:#2C5C74;
  overflow-wrap:anywhere;}

/* 05 收益标尺 ---------------------------------------------------------- */
.pp-money-rulers{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;}
.pp-money-ruler{padding:10px 11px;border-radius:14px;background:linear-gradient(180deg,${C.paper} 0%,${C.cream} 100%);
  border:1px solid rgba(211,188,142,.9);box-shadow:0 4px 12px rgba(122,101,80,.07),inset 0 1px 0 #fff;}
.pp-money-ruler-title{margin:0 0 5px;font-size:11px;font-weight:800;letter-spacing:.04em;color:${C.ink};}
.pp-money-ruler-rows{display:flex;flex-direction:column;gap:3px;}
.pp-money-ruler-row{display:flex;align-items:baseline;gap:5px;}
.pp-money-ruler-name{flex:none;max-width:70%;font-size:10.5px;line-height:1.45;color:${C.ink};
  overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.pp-money-ruler-dots{flex:1;min-width:6px;transform:translateY(-3px);
  border-bottom:1px dotted rgba(181,119,49,.45);}
.pp-money-ruler-price{flex:none;font-size:10.5px;font-weight:800;line-height:1.4;color:#8A5A18;
  white-space:nowrap;font-variant-numeric:tabular-nums;}
.pp-money-ruler-price small{margin-left:1px;font-size:8px;font-weight:600;color:${C.inkSoft};}
.pp-money-ruler .pp-money-note{margin:6px 0 0;font-size:9px;}
.pp-money-ruler-foot{margin-top:9px;padding:6px 9px;border-radius:10px;
  background:rgba(143,211,232,.12);border:1px dashed rgba(143,211,232,.5);
  font-size:9.5px;line-height:1.6;color:#2C5C74;word-break:break-word;}

/* 页脚 ----------------------------------------------------------------- */
.pp-money-foot{margin-top:16px;padding-top:12px;border-top:1px dashed rgba(181,119,49,.35);}
.pp-money-sources{display:flex;flex-direction:column;gap:6px;margin-top:8px;}
.pp-money-source{display:flex;flex-direction:column;gap:1px;padding:6px 8px;border-radius:9px;text-decoration:none;
  background:rgba(245,200,75,.10);border:1px solid rgba(211,188,142,.7);
  transition:background .14s ease,border-color .14s ease;}
.pp-money-source:hover{background:rgba(245,200,75,.18);border-color:${C.gold};}
.pp-money-source-name{font-size:10.5px;font-weight:700;color:${C.ink};}
.pp-money-foot-note{margin:10px 0 0;text-align:center;font-size:9.5px;letter-spacing:.04em;color:${C.inkSoft};}

/* 空态 ----------------------------------------------------------------- */
.pp-money-empty{padding:44px 16px;text-align:center;color:${C.inkSoft};}
.pp-money-empty-mark{width:42px;height:42px;margin:0 auto 10px;border-radius:50%;display:grid;place-items:center;
  font-size:18px;color:${C.brown};background:rgba(245,200,75,.18);border:1px dashed rgba(181,119,49,.5);}
.pp-money-empty-title{margin:0;font-size:13px;font-weight:800;color:${C.ink};}
.pp-money-empty-hint{margin:6px 0 0;font-size:11px;line-height:1.65;color:${C.inkSoft};}
.pp-money-empty-action{margin-top:12px;padding:7px 16px;border-radius:99px;cursor:pointer;font-family:inherit;
  font-size:11px;font-weight:800;color:${C.ink};background:linear-gradient(180deg,#FFE9A8,${C.gold});
  border:1px solid rgba(181,119,49,.45);}

.pp-money-root button:focus-visible{outline:2px solid rgba(245,200,75,.9);outline-offset:2px;}

/* 侧栏可能很窄（约 360px）、而浏览器窗口很宽，视口媒体查询不会触发；
   这里用容器查询按面板自身宽度收成单列。 */
@container (max-width: 380px){
  .pp-money-steps,.pp-money-dailies,.pp-money-longs,.pp-money-rulers,.pp-money-goals-grid{grid-template-columns:1fr;}
  .pp-money-loop{grid-template-columns:1fr;align-items:start;}
  .pp-money-scroll{padding:10px 12px 20px;}
}

@media (max-width:520px){
  .pp-money-steps{grid-template-columns:1fr;}
  .pp-money-dailies{grid-template-columns:1fr;}
  .pp-money-longs{grid-template-columns:1fr;}
  .pp-money-rulers{grid-template-columns:1fr;}
  .pp-money-goals-grid{grid-template-columns:1fr;}
}

@media (max-width:340px){
  .pp-money-head{padding:12px 12px 10px;}
  .pp-money-anchors{padding:7px 12px;}
  .pp-money-scroll{padding:10px 12px 20px;}
  .pp-money-daily{padding:10px;}
  .pp-money-long{padding:10px;}
  .pp-money-ruler{padding:9px 10px;}
  .pp-money-goals{padding:10px;}
  .pp-money-loop{grid-template-columns:1fr;align-items:start;}
  .pp-money-loop-hint{justify-self:start;}
  .pp-money-section-note{display:none;}
  .pp-money-goals-cap{display:none;}
}

@media (prefers-reduced-motion: reduce){
  .pp-money-scroll{scroll-behavior:auto;}
  .pp-money-anchor,.pp-money-back,.pp-money-source,.pp-money-empty-action{transition:none;}
}
`
