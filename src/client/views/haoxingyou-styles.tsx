/**
 * 「市集」好星友市集 presentation styles: scoped under `.pp-hx-root` so the
 * sheet can never leak into the rest of the panel.
 */

import type { ReactNode } from 'react'

import { C } from '../theme.js'

const HAOXINGYOU_CSS = `
.pp-hx-root{position:relative;display:flex;flex-direction:column;gap:10px;min-width:0;width:100%;color:${C.cream};
  font-size:12px;line-height:1.55;overflow-wrap:anywhere;}
.pp-hx-root *{box-sizing:border-box;min-width:0;}
.pp-hx-head{display:flex;flex-wrap:wrap;gap:6px;align-items:flex-start;justify-content:space-between;}
.pp-hx-head h2{margin:0;font-size:15px;color:${C.gold};}
.pp-hx-head h3,.pp-hx-head h4{margin:0;font-size:13px;color:${C.gold};}
.pp-hx-muted{color:${C.goldDeep};font-size:11px;}
.pp-hx-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center;}
.pp-hx-actions{display:flex;flex-wrap:wrap;gap:6px;align-items:center;}
.pp-hx-col{display:flex;flex-direction:column;gap:8px;}
.pp-hx-card{background:rgba(255,253,246,.06);border:1px solid rgba(245,200,75,.25);border-radius:10px;padding:8px 10px;display:flex;flex-direction:column;gap:6px;}
.pp-hx-block{border-top:1px dashed rgba(245,200,75,.25);padding-top:6px;display:flex;flex-direction:column;gap:6px;}
.pp-hx-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:6px;}
.pp-hx-item{display:flex;gap:6px;align-items:center;padding:4px 6px;border-radius:8px;background:rgba(27,43,74,.55);}
.pp-hx-item-body{display:flex;flex-direction:column;gap:2px;min-width:0;}
.pp-hx-thumb{width:28px;height:28px;object-fit:cover;border-radius:6px;background:${C.nightSoft};flex:none;display:inline-flex;align-items:center;justify-content:center;font-size:10px;color:${C.goldDeep};}
.pp-hx-btn{appearance:none;border:1px solid rgba(245,200,75,.4);border-radius:8px;background:rgba(27,43,74,.75);color:${C.cream};font-size:12px;padding:4px 9px;cursor:pointer;}
.pp-hx-btn:hover:not([disabled]){background:rgba(85,106,208,.35);}
.pp-hx-btn[disabled]{opacity:.45;cursor:not-allowed;}
.pp-hx-btn-primary{background:${C.gold};color:${C.night};border-color:${C.gold};font-weight:600;}
.pp-hx-btn-primary:hover:not([disabled]){background:${C.goldDeep};}
.pp-hx-tabs{display:flex;flex-wrap:wrap;gap:6px;align-items:center;}
.pp-hx-tabs [role="tab"]{appearance:none;border:1px solid rgba(245,200,75,.35);border-radius:999px;background:rgba(27,43,74,.75);color:${C.cream};font-size:12px;padding:4px 10px;cursor:pointer;}
.pp-hx-tabs [role="tab"][aria-selected="true"]{background:${C.gold};color:${C.night};font-weight:600;}
.pp-hx-input{flex:1 1 120px;min-width:0;border:1px solid rgba(245,200,75,.35);border-radius:8px;background:rgba(18,35,60,.8);color:${C.cream};padding:4px 8px;font-size:12px;}
.pp-hx-chip{appearance:none;border:1px solid rgba(245,200,75,.3);border-radius:999px;background:rgba(27,43,74,.65);color:${C.cream};font-size:11px;padding:3px 9px;cursor:pointer;}
.pp-hx-chip[aria-pressed="true"]{background:${C.gold};color:${C.night};font-weight:600;}
.pp-hx-list{display:flex;flex-direction:column;gap:6px;}
.pp-hx-entry{border:1px solid rgba(245,200,75,.22);border-radius:10px;padding:6px 8px;display:flex;flex-direction:column;gap:4px;background:rgba(27,43,74,.45);}
.pp-hx-price{color:${C.gold};font-weight:600;}
.pp-hx-code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;background:rgba(18,35,60,.9);border:1px dashed rgba(143,211,232,.45);border-radius:6px;padding:2px 6px;letter-spacing:.06em;}
.pp-hx-badge{border-radius:999px;padding:1px 8px;font-size:11px;border:1px solid rgba(245,200,75,.45);color:${C.gold};background:rgba(245,200,75,.1);}
.pp-hx-badge-ok{border-color:rgba(143,211,232,.55);color:${C.sky};background:rgba(143,211,232,.1);}
.pp-hx-badge-warn{border-color:rgba(225,98,74,.6);color:#FFD1C7;background:rgba(225,98,74,.14);}
.pp-hx-error{color:#FFD1C7;background:rgba(225,98,74,.12);border:1px solid rgba(225,98,74,.4);border-radius:8px;padding:6px 8px;}
.pp-hx-stale{color:${C.gold};background:rgba(245,200,75,.12);border:1px solid rgba(245,200,75,.4);border-radius:8px;padding:4px 8px;font-size:11px;}
.pp-hx-auth{color:${C.ink};background:${C.cream};border-radius:10px;padding:8px 10px;display:flex;flex-direction:column;gap:6px;}
.pp-hx-auth .pp-hx-btn{color:${C.ink};background:${C.paper};border-color:${C.brown};}
.pp-hx-empty{color:${C.goldDeep};padding:6px 0;}
.pp-hx-modal{position:fixed;inset:0;z-index:30;display:flex;align-items:flex-start;justify-content:center;padding:16px;overflow:auto;background:rgba(8,14,24,.72);}
.pp-hx-dialog{width:100%;max-width:560px;background:${C.nightSoft};border:1px solid rgba(245,200,75,.4);border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:8px;color:${C.cream};box-shadow:0 18px 40px rgba(0,0,0,.45);}
.pp-hx-target{display:flex;flex-wrap:wrap;gap:6px;align-items:center;border:1px solid rgba(245,200,75,.22);border-radius:8px;padding:6px 8px;}
.pp-hx-target[data-unavailable="true"]{opacity:.65;}
.pp-hx-result{border:1px solid rgba(245,200,75,.22);border-radius:8px;padding:6px 8px;display:flex;flex-wrap:wrap;gap:6px;align-items:center;}
.pp-hx-feedback{font-size:11px;color:${C.sky};}
@media (max-width:560px){
  .pp-hx-root{padding:2px;}
  .pp-hx-grid{grid-template-columns:1fr;}
  .pp-hx-head{flex-direction:column;align-items:stretch;}
  .pp-hx-dialog{padding:9px;}
  .pp-hx-modal{padding:8px;}
}
`

export function HaoxingyouStyles(): ReactNode {
  return <style>{HAOXINGYOU_CSS}</style>
}
