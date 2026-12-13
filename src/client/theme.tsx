/**
 * Visual system for the planet panel: night-sky surface, cream paper cards,
 * gold leaf accents. Kept as one stylesheet so every view shares the same
 * materials instead of drifting into per-view colors.
 */

import type { ReactNode } from 'react'

export const C = {
  night: '#12233C',
  nightSoft: '#1B2B4A',
  ink: '#3A2E22',
  inkSoft: '#7A6550',
  cream: '#FBF3E2',
  paper: '#FFFDF6',
  gold: '#F5C84B',
  goldDeep: '#D3BC8E',
  brown: '#B57731',
  sky: '#8FD3E8',
  blue: '#556AD0',
  coral: '#E1624A',
}

const CSS = `
.pp-root,.pp-root *,.pp-root *::before,.pp-root *::after{box-sizing:border-box;}
.pp-root{position:relative;height:100%;min-height:0;display:flex;flex-direction:column;overflow:hidden;color:${C.cream};
  font-family:"PingFang SC","Hiragino Sans GB","Microsoft YaHei",-apple-system,system-ui,sans-serif;
  background:radial-gradient(130% 90% at 12% -10%, #2A4066 0%, #1B2B4A 42%, #101E33 100%);}
.pp-stars{position:absolute;inset:0;pointer-events:none;opacity:.55;
  background-image:radial-gradient(rgba(251,243,226,.9) 1px,transparent 1.3px),radial-gradient(rgba(245,200,75,.75) 1.2px,transparent 1.6px),radial-gradient(rgba(143,211,232,.6) 1px,transparent 1.4px);
  background-size:130px 130px,210px 210px,310px 310px;background-position:12px 24px,70px 90px,180px 40px;}
.pp-glow{position:absolute;width:280px;height:280px;right:-90px;top:-120px;border-radius:50%;
  background:radial-gradient(circle,rgba(245,200,75,.22),transparent 65%);pointer-events:none;}
.pp-top{position:relative;display:flex;align-items:center;gap:10px;padding:14px 14px 10px;flex:none;}
.pp-logo{height:24px;width:auto;filter:drop-shadow(0 2px 6px rgba(0,0,0,.35));}
.pp-top-title{font-size:13px;letter-spacing:.14em;color:rgba(251,243,226,.72);font-weight:600;}
.pp-top-actions{margin-left:auto;display:flex;gap:6px;}
.pp-iconbtn{width:28px;height:28px;border-radius:9px;border:1px solid rgba(211,188,142,.35);
  background:rgba(251,243,226,.06);color:${C.cream};font-size:14px;line-height:1;display:grid;place-items:center;cursor:pointer;
  transition:background .15s ease,border-color .15s ease,transform .15s ease;}
.pp-iconbtn:hover{background:rgba(245,200,75,.16);border-color:rgba(245,200,75,.6);}
.pp-iconbtn:active{transform:scale(.94);}
.pp-iconbtn:disabled{opacity:.4;cursor:default;}
.pp-scroll{position:relative;flex:1;overflow-y:auto;overflow-x:hidden;padding:4px 14px 22px;}
.pp-scroll::-webkit-scrollbar{width:6px;}
.pp-scroll::-webkit-scrollbar-thumb{background:rgba(211,188,142,.32);border-radius:99px;}

.pp-card{position:relative;background:linear-gradient(180deg,${C.paper} 0%,${C.cream} 100%);color:${C.ink};
  border-radius:20px;border:1px solid rgba(211,188,142,.9);
  box-shadow:0 12px 30px rgba(6,12,24,.38),inset 0 1px 0 #fff;}
.pp-card + .pp-card{margin-top:14px;}
.pp-card-pad{padding:16px;}

.pp-hero{display:flex;gap:14px;align-items:center;padding:18px 16px 16px;overflow:hidden;}
.pp-hero::before{content:"";position:absolute;right:0;top:0;bottom:0;width:52%;pointer-events:none;opacity:.5;
  background:url("/petit-planet/assets/hero.jpg") right 38%/cover no-repeat;
  -webkit-mask-image:linear-gradient(90deg,transparent,#000 62%);mask-image:linear-gradient(90deg,transparent,#000 62%);}
.pp-hero::after{z-index:1;pointer-events:none;}
.pp-hero-main,.pp-avatar{position:relative;z-index:1;}
.pp-hero::after{content:"";position:absolute;right:-40px;top:-56px;width:150px;height:150px;border-radius:50%;
  background:radial-gradient(circle,rgba(245,200,75,.35),transparent 68%);}
.pp-avatar{width:62px;height:62px;border-radius:50%;flex:none;object-fit:cover;
  border:2px solid ${C.goldDeep};box-shadow:0 0 0 3px rgba(245,200,75,.22),0 6px 14px rgba(58,46,34,.18);background:${C.nightSoft};}
.pp-avatar-fallback{display:grid;place-items:center;font-size:24px;font-weight:800;color:${C.cream};
  background:linear-gradient(160deg,${C.blue},${C.nightSoft});}
.pp-hero-main{min-width:0;flex:1;}
.pp-name{font-size:19px;font-weight:800;line-height:1.2;letter-spacing:.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.pp-sub{margin-top:5px;display:flex;align-items:center;gap:6px;flex-wrap:wrap;}
.pp-pill{display:inline-flex;align-items:center;gap:4px;padding:2px 9px;border-radius:99px;font-size:11px;font-weight:600;
  color:${C.brown};background:rgba(245,200,75,.18);border:1px solid rgba(181,119,49,.35);}
.pp-pill.sky{color:#2C5C74;background:rgba(143,211,232,.2);border-color:rgba(85,106,208,.3);}
.pp-uid{margin-top:7px;font-size:11px;color:${C.inkSoft};letter-spacing:.05em;}

.pp-stats{display:flex;gap:10px;padding:14px 16px;}
.pp-stat{flex:1;min-width:0;position:relative;padding:10px 12px;border-radius:14px;background:rgba(27,43,74,.055);
  border:1px dashed rgba(181,119,49,.35);}
.pp-stat-label{font-size:10.5px;color:${C.inkSoft};letter-spacing:.08em;}
.pp-stat-value{margin-top:4px;font-size:21px;font-weight:800;color:${C.ink};font-variant-numeric:tabular-nums;line-height:1;}
.pp-stat-value small{font-size:11px;font-weight:600;color:${C.inkSoft};margin-left:2px;}

.pp-section-head{display:flex;align-items:center;gap:7px;margin:0 0 11px;}
.pp-section-head::before{content:"";width:7px;height:7px;flex:none;transform:rotate(45deg);border-radius:1.5px;
  background:linear-gradient(140deg,${C.gold},${C.brown});box-shadow:0 0 0 2px rgba(245,200,75,.18);}
.pp-section-head::after{content:"";flex:1;height:1px;background:linear-gradient(90deg,rgba(181,119,49,.32),rgba(181,119,49,0));margin-left:4px;}
.pp-section-title{font-size:13px;font-weight:800;color:${C.ink};letter-spacing:.06em;}
.pp-section-note{margin-left:auto;font-size:10.5px;color:${C.inkSoft};white-space:nowrap;}

.pp-codex-score{display:flex;align-items:flex-end;gap:10px;padding:16px 16px 6px;}
.pp-codex-num{font-size:34px;font-weight:800;line-height:.95;color:${C.ink};font-variant-numeric:tabular-nums;}
.pp-codex-num small{font-size:12px;font-weight:700;color:${C.inkSoft};margin-left:3px;}
.pp-codex-meta{font-size:11px;color:${C.inkSoft};line-height:1.5;padding-bottom:3px;}
.pp-bars{padding:6px 16px 16px;display:flex;flex-direction:column;gap:11px;}
.pp-bar-row{display:grid;grid-template-columns:1fr auto;gap:2px 8px;}
.pp-bar-name{font-size:12px;font-weight:600;color:${C.ink};}
.pp-bar-num{font-size:11px;color:${C.inkSoft};font-variant-numeric:tabular-nums;}
.pp-bar-track{grid-column:1 / -1;height:7px;border-radius:99px;background:rgba(58,46,34,.09);overflow:hidden;}
.pp-bar-fill{height:100%;border-radius:99px;background:linear-gradient(90deg,${C.goldDeep},${C.gold});
  box-shadow:0 0 8px rgba(245,200,75,.55);transition:width .6s cubic-bezier(.22,.8,.24,1);}

.pp-chips{display:flex;flex-wrap:wrap;gap:8px;padding:2px;}
.pp-chip{display:inline-flex;align-items:center;gap:7px;padding:6px 11px 6px 6px;border-radius:99px;
  background:${C.paper};border:1px solid rgba(211,188,142,.9);color:${C.ink};font-size:12px;font-weight:600;
  box-shadow:0 3px 8px rgba(6,12,24,.22);}
.pp-chip-initial{width:22px;height:22px;flex:none;border-radius:50%;display:grid;place-items:center;font-size:11px;font-weight:800;
  color:${C.cream};background:linear-gradient(150deg,${C.sky},${C.blue});overflow:hidden;}
.pp-chip-initial img{width:100%;height:100%;object-fit:cover;display:block;}
.pp-chip-lv{font-size:10px;font-weight:700;color:${C.brown};background:rgba(245,200,75,.18);
  border-radius:99px;padding:1px 6px;letter-spacing:.02em;}
.pp-pill.gold{color:${C.ink};background:linear-gradient(180deg,#FFE9A8,${C.gold});border-color:rgba(181,119,49,.45);font-weight:800;}
.pp-chip.more{color:${C.cream};background:rgba(251,243,226,.1);border-color:rgba(251,243,226,.25);box-shadow:none;padding:6px 11px;}

.pp-cardgrid{display:grid;grid-template-columns:1fr 1fr;gap:8px;}
.pp-mini{padding:10px 12px;border-radius:13px;background:rgba(27,43,74,.055);border:1px dashed rgba(181,119,49,.3);}
.pp-mini-label{font-size:10.5px;color:${C.inkSoft};}
.pp-mini-value{margin-top:3px;font-size:15px;font-weight:800;color:${C.ink};font-variant-numeric:tabular-nums;}

.pp-notice{display:flex;gap:8px;padding:9px 12px;border-radius:12px;font-size:11px;line-height:1.5;
  color:#8A4B1E;background:rgba(245,200,75,.16);border:1px solid rgba(181,119,49,.25);margin-top:10px;}
.pp-error{font-size:12px;line-height:1.6;color:#9C3524;background:rgba(225,98,74,.1);border:1px solid rgba(225,98,74,.32);
  border-radius:12px;padding:10px 12px;}
.pp-muted{font-size:12px;color:rgba(251,243,226,.62);line-height:1.6;}

.pp-btn{appearance:none;border:none;cursor:pointer;border-radius:99px;padding:10px 20px;font-size:13px;font-weight:800;
  color:#3A2E22;background:linear-gradient(180deg,#FFDD7A,${C.gold});box-shadow:0 6px 16px rgba(245,200,75,.32),inset 0 1px 0 #fff8;
  transition:transform .14s ease,box-shadow .14s ease,filter .14s ease;}
.pp-btn:hover{transform:translateY(-1px);box-shadow:0 9px 20px rgba(245,200,75,.4),inset 0 1px 0 #fff8;}
.pp-btn:active{transform:translateY(0) scale(.98);}
.pp-btn:disabled{filter:grayscale(.35);opacity:.6;cursor:default;transform:none;}
.pp-link{appearance:none;background:none;border:none;padding:0;cursor:pointer;font-size:11.5px;color:${C.inkSoft};
  text-decoration:underline;text-underline-offset:3px;text-decoration-color:rgba(181,119,49,.45);}
.pp-link:hover{color:${C.brown};}

.pp-scroll-center{display:flex;flex-direction:column;justify-content:center;padding-bottom:30px;}
.pp-bind-wrap{display:flex;flex-direction:column;gap:14px;flex:1;min-height:0;}
.pp-bind-wrap .pp-bind{margin:auto 0;width:100%;}
.pp-bind{padding:22px 18px 20px;text-align:center;}
.pp-bind-foot{text-align:center;color:rgba(251,243,226,.5);padding-top:10px;}
.pp-bind-foot img{height:21px;width:auto;opacity:.72;display:inline-block;}
.pp-bind-foot p{margin:7px 0 0;font-size:10.5px;letter-spacing:.22em;}
.pp-bind-title{font-size:17px;font-weight:800;color:${C.ink};}
.pp-bind-sub{margin-top:6px;font-size:12px;color:${C.inkSoft};line-height:1.6;}
.pp-qr-wrap{margin:16px auto 10px;width:196px;height:196px;padding:10px;border-radius:18px;background:${C.paper};
  border:1px solid rgba(211,188,142,.95);box-shadow:0 8px 22px rgba(6,12,24,.2);}
.pp-qr{width:100%;height:100%;display:block;border-radius:10px;}
.pp-qr-veil{position:relative;}
.pp-qr-veil[data-dim="true"] .pp-qr{opacity:.25;filter:blur(2px);}
.pp-qr-veil[data-dim="true"]::after{content:attr(data-label);position:absolute;inset:0;display:grid;place-items:center;
  font-size:12px;font-weight:700;color:${C.ink};}
.pp-bind-status{margin:2px 0 14px;font-size:12px;color:${C.inkSoft};min-height:18px;}
.pp-bind-status[data-tone="ok"]{color:#3E7A46;}
.pp-bind-status[data-tone="bad"]{color:#9C3524;}
.pp-cookie{margin-top:14px;text-align:left;display:flex;flex-direction:column;gap:8px;}
.pp-textarea{width:100%;min-height:78px;resize:vertical;border-radius:12px;border:1px solid rgba(181,119,49,.35);
  background:${C.paper};color:${C.ink};font-size:11.5px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;
  padding:9px 11px;outline:none;box-sizing:border-box;}
.pp-textarea:focus{border-color:${C.gold};box-shadow:0 0 0 3px rgba(245,200,75,.22);}
.pp-row{display:flex;align-items:center;gap:10px;}

.pp-loading{position:relative;display:flex;flex-direction:column;align-items:center;gap:12px;padding:48px 0;}
.pp-spinner{width:26px;height:26px;border-radius:50%;border:2.5px solid rgba(251,243,226,.25);border-top-color:${C.gold};
  animation:pp-spin .9s linear infinite;}
@keyframes pp-spin{to{transform:rotate(360deg);}}
.pp-fade{animation:pp-fade .32s ease both;}
@keyframes pp-fade{from{opacity:0;transform:translateY(6px);}to{opacity:1;transform:none;}}
`

export function PanelStyles(): ReactNode {
  return <style>{CSS}</style>
}

export function Spinner(): ReactNode {
  return (
    <div className="pp-loading">
      <div className="pp-spinner" />
      <div className="pp-muted">正在读取星布谷地的档案…</div>
    </div>
  )
}

export function SectionTitle({ title, note }: { title: string; note?: string }): ReactNode {
  return (
    <div className="pp-section-head">
      <span className="pp-section-title">{title}</span>
      {note === undefined ? null : <span className="pp-section-note">{note}</span>}
    </div>
  )
}

/** First visible glyph of a companion name, used as the chip token. */
export function initialOf(name: string | undefined): string {
  return (name ?? '?').trim().slice(0, 1) || '?'
}
