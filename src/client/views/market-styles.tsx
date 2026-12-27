/**
 * 「市集」container styles: scoped under `.pp-mkt-root` so the sheet cannot
 * leak into the rest of the panel. Narrow panels wrap instead of overflowing.
 */

import type { ReactNode } from 'react'

import { C } from '../theme.js'

const MARKET_CSS = `
.pp-mkt-root{position:relative;box-sizing:border-box;flex:1 1 auto;min-height:0;height:auto;
  display:flex;flex-direction:column;gap:10px;min-width:0;width:100%;
  overflow-y:auto;overflow-x:hidden;padding:4px 14px 22px;
  color:${C.cream};font-size:12px;line-height:1.55;overflow-wrap:anywhere;
  scrollbar-width:thin;scrollbar-color:rgba(211,188,142,.4) transparent;}
.pp-mkt-root::-webkit-scrollbar{width:6px;}
.pp-mkt-root::-webkit-scrollbar-thumb{background:rgba(211,188,142,.35);border-radius:99px;}
.pp-mkt-root *{box-sizing:border-box;min-width:0;}
.pp-mkt-nav{display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:2px 0;}
.pp-mkt-nav [role="tab"]{appearance:none;border:1px solid rgba(245,200,75,.35);border-radius:999px;background:rgba(27,43,74,.75);color:${C.cream};font-size:12px;padding:4px 10px;cursor:pointer;white-space:nowrap;}
.pp-mkt-nav [role="tab"]:hover{background:rgba(85,106,208,.35);}
.pp-mkt-nav [role="tab"][aria-selected="true"]{background:${C.gold};color:${C.night};border-color:${C.gold};font-weight:600;}
.pp-mkt-panel{flex:0 0 auto;display:flex;flex-direction:column;gap:8px;min-width:0;width:100%;}
.pp-mkt-panel[hidden]{display:none;}
.pp-mkt-panel > *{min-width:0;}
.pp-mkt-root .pp-online-root{padding:0;overflow:visible;flex:none;}
@media (max-width:560px){
  .pp-mkt-nav{gap:4px;}
  .pp-mkt-nav [role="tab"]{padding:3px 8px;font-size:11px;}
}
`

export function MarketStyles(): ReactNode {
  return <style>{MARKET_CSS}</style>
}
