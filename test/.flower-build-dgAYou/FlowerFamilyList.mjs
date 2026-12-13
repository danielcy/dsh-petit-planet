// src/client/views/FlowerFamilyList.tsx
import { useState as useState2 } from "react";

// src/client/theme.tsx
import { jsx, jsxs } from "react/jsx-runtime";
var C = {
  night: "#12233C",
  nightSoft: "#1B2B4A",
  ink: "#3A2E22",
  inkSoft: "#7A6550",
  cream: "#FBF3E2",
  paper: "#FFFDF6",
  gold: "#F5C84B",
  goldDeep: "#D3BC8E",
  brown: "#B57731",
  sky: "#8FD3E8",
  blue: "#556AD0",
  coral: "#E1624A"
};
var CSS = `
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
`;
function initialOf(name) {
  return (name ?? "?").trim().slice(0, 1) || "?";
}

// src/client/views/flower-styles.tsx
import { useState } from "react";
import { Fragment, jsx as jsx2 } from "react/jsx-runtime";
function FlowerImg(props) {
  const [failed, setFailed] = useState(false);
  if (!props.src || failed) return /* @__PURE__ */ jsx2(Fragment, { children: props.fallback });
  return /* @__PURE__ */ jsx2(
    "img",
    {
      className: props.className,
      src: props.src,
      alt: props.alt ?? "",
      loading: "lazy",
      referrerPolicy: "no-referrer",
      onError: () => setFailed(true)
    }
  );
}
function FlowerStyles() {
  return /* @__PURE__ */ jsx2("style", { children: FLOWER_CSS });
}
var FLOWER_CSS = `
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
.pp-flower-layouts-group:first-of-type{margin-top:4px;}
.pp-flower-layout-list{display:flex;flex-direction:column;gap:8px;}
.pp-flower-layout{margin:0;padding:9px 10px 10px;border-radius:14px;
  background:rgba(255,253,246,.92);border:1px solid rgba(211,188,142,.9);
  box-shadow:0 4px 12px rgba(122,101,80,.06);}
.pp-flower-layout-head{display:flex;align-items:baseline;gap:8px;margin-bottom:7px;}
.pp-flower-layout-title{font-size:11.5px;font-weight:800;letter-spacing:.04em;color:${C.ink};}
.pp-flower-layout-fit{font-size:9.5px;color:${C.inkSoft};}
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
`;

// src/client/views/flower-layouts.tsx
import { jsx as jsx3, jsxs as jsxs2 } from "react/jsx-runtime";
var A = "a";
var B = "b";
var R = "r";
var G = "gap";
function row(kind, count) {
  return Array.from({ length: count }, () => kind);
}
function checkerboard(size) {
  const cells = [];
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const border = x === 0 || y === 0 || x === size - 1 || y === size - 1;
      cells.push(border ? G : (x + y) % 2 === 0 ? A : B);
    }
  }
  return cells;
}
var CHECKER = checkerboard(5);
var SELF = [...row(G, 6), ...row(A, 6), ...row(G, 6)];
var RARE_SINGLE = [
  A,
  G,
  A,
  G,
  R,
  G,
  A,
  G,
  A
];
var RARE_ROW = [...row(G, 6), ...row(R, 6), ...row(A, 6), ...row(G, 6)];
var LAYOUTS = [
  {
    id: "strips",
    group: "common",
    title: "\u4E24\u6392\u4EA4\u66FF",
    fit: "\u5B58\u91CF 1:1\uFF0C\u6700\u7701\u5FC3",
    cols: 6,
    cells: STRIPS,
    note: "\u4E00\u6392 A\u3001\u4E00\u6392 B \u8D34\u7740\u79CD\uFF0C\u4E0A\u4E0B\u5404\u7559\u4E00\u7A7A\u884C\uFF1B\u6D47\u6C34\u6CBF\u7740\u4E24\u6392\u8D70\u4E00\u8D9F\u5C31\u884C\uFF0C\u60F3\u591A\u79CD\u5C31\u628A\u4E24\u6392\u62C9\u957F\u3002"
  },
  {
    id: "checker",
    group: "common",
    title: "\u68CB\u76D8\u4EA4\u9519",
    fit: "\u5B58\u91CF 1:1\uFF0C\u90BB\u63A5\u66F4\u591A",
    cols: 5,
    cells: CHECKER,
    note: "A\u3001B \u4EA4\u9519\u94FA\u6EE1 3\xD73\uFF0C\u65B0\u82BD\u53EA\u80FD\u957F\u5728\u5916\u5708\uFF1B\u90BB\u63A5\u7EC4\u5408\u66F4\u591A\uFF0C\u4F46\u5185\u90E8\u6CA1\u6709\u7A7A\u5730\uFF0C\u8981\u8BB0\u5F97\u628A\u5916\u5708\u7559\u7A7A\u3002"
  },
  {
    id: "self",
    group: "common",
    title: "\u540C\u8272\u81EA\u4EA4",
    fit: "\u624B\u91CC\u5DF2\u6709\u76EE\u6807\u8272\uFF0C\u60F3\u5347\u4E00\u6863",
    cols: 6,
    cells: SELF,
    note: "\u4E00\u6574\u6392\u540C\u8272 A + \u4E0A\u4E0B\u7A7A\u884C\uFF0C\u624D\u4F1A\u51FA\u540C\u8272\u81EA\u4EA4\u7684\u914D\u65B9\uFF08\u5982\u7D2B\u971E\u6708\u5B63 + \u7D2B\u971E\u6708\u5B63 \u2192 \u9ED1\u7ED2\u6708\u5B63\uFF09\uFF1B\u4E24\u682A\u540C\u8272\u5C31\u591F\uFF0C\u6392\u8D8A\u957F\u6BCF\u5929\u7ED3\u7B97\u7684\u7A7A\u683C\u8D8A\u591A\u3002"
  },
  {
    id: "rare-single",
    group: "rare",
    title: "\u5355\u682A\u7A00\u6709 \xB7 3\xD73",
    fit: "\u7A00\u6709\u53EA\u6709 1 \u682A",
    cols: 3,
    cells: RARE_SINGLE,
    note: "\u7A00\u6709\u653E\u4E2D\u5FC3\u3001\u56DB\u89D2\u653E\u666E\u901A\u82B1\u3001\u56DB\u6761\u8FB9\u7684\u4E2D\u70B9\u7559\u7A7A\uFF1A\u6BCF\u4E2A\u7A7A\u683C\u90FD\u540C\u65F6\u6328\u7740\u7A00\u6709\u548C\u4E24\u682A\u666E\u901A\uFF0C\u56DB\u89D2\u4E4B\u95F4\u53C8\u4E92\u4E0D\u76F8\u90BB\uFF0C\u4E0D\u4F1A\u6D6A\u8D39\u5728\u666E\u901A\xD7\u666E\u901A\u4E0A\u3002"
  },
  {
    id: "rare-row",
    group: "rare",
    title: "\u6574\u6392\u66FF\u6362",
    fit: "\u7A00\u6709\u591F\u4E00\u6574\u6392",
    cols: 6,
    cells: RARE_ROW,
    note: "\u628A\u4E24\u6392\u4EA4\u66FF\u91CC\u7684\u4E00\u6392\u6574\u6392\u6362\u6210\u7A00\u6709\uFF0C\u53E6\u4E00\u6392\u4FDD\u7559\u666E\u901A\uFF1A\u65E2\u4FDD\u7559\u7A00\u6709\xD7\u666E\u901A\u7684\u7EC4\u5408\uFF0C\u4E5F\u80FD\u987A\u624B\u628A\u666E\u901A\u90A3\u6392\u7EE7\u7EED\u7E41\u6B96\u3002"
  }
];
function PlotCell({ kind, index }) {
  const label = kind === "gap" ? "" : kind === "r" ? "\u7A00\u6709" : kind === "a" ? "A" : "B";
  return /* @__PURE__ */ jsx3("span", { className: "pp-flower-cell", "data-kind": kind, "data-flower-cell": kind, children: kind === "gap" ? null : /* @__PURE__ */ jsx3("i", { className: "pp-flower-cell-mark", children: label }) }, index);
}
function Plot({ layout }) {
  return /* @__PURE__ */ jsxs2(
    "figure",
    {
      className: "pp-flower-layout",
      "data-flower-layout": layout.id,
      "data-flower-layout-group": layout.group,
      children: [
        /* @__PURE__ */ jsxs2("figcaption", { className: "pp-flower-layout-head", children: [
          /* @__PURE__ */ jsx3("span", { className: "pp-flower-layout-title", children: layout.title }),
          /* @__PURE__ */ jsx3("span", { className: "pp-flower-layout-fit", children: layout.fit })
        ] }),
        /* @__PURE__ */ jsx3(
          "div",
          {
            className: "pp-flower-plot",
            style: { "--cols": layout.cols },
            "aria-hidden": "true",
            children: layout.cells.map((kind, index) => /* @__PURE__ */ jsx3(PlotCell, { kind, index }, index))
          }
        ),
        /* @__PURE__ */ jsx3("p", { className: "pp-flower-layout-note", children: layout.note })
      ]
    }
  );
}
function FlowerLayouts() {
  const common = LAYOUTS.filter((layout) => layout.group === "common");
  const rare = LAYOUTS.filter((layout) => layout.group === "rare");
  return /* @__PURE__ */ jsxs2("div", { className: "pp-flower-layouts", "data-flower-layouts": "true", children: [
    /* @__PURE__ */ jsxs2("p", { className: "pp-flower-layout-lead", children: [
      "\u9009\u4E00\u79CD\u7167\u7740\u6446\u5C31\u884C\uFF1A",
      /* @__PURE__ */ jsx3("b", { children: "A / B" }),
      " \u662F\u4E24\u682A\u4EB2\u672C\u82B1\uFF0C",
      /* @__PURE__ */ jsx3("b", { children: "\u865A\u7EBF\u683C" }),
      "\u662F\u7559\u51FA\u6765\u7684\u7A7A\u5730\u2014\u2014\u65B0\u82B1\u53EA\u4F1A\u957F\u5728\u8FD9\u4E9B\u683C\u5B50\u91CC\u3002"
    ] }),
    /* @__PURE__ */ jsx3("h4", { className: "pp-flower-layouts-group", children: "\u5E38\u89C4\u6446\u6CD5" }),
    /* @__PURE__ */ jsx3("div", { className: "pp-flower-layout-list", "data-flower-layouts-group": "common", children: common.map((layout) => /* @__PURE__ */ jsx3(Plot, { layout }, layout.id)) }),
    /* @__PURE__ */ jsx3("h4", { className: "pp-flower-layouts-group", children: "\u7A00\u6709\u4E00\u65B9\u592A\u5C11\u65F6" }),
    /* @__PURE__ */ jsx3("div", { className: "pp-flower-layout-list", "data-flower-layouts-group": "rare", children: rare.map((layout) => /* @__PURE__ */ jsx3(Plot, { layout }, layout.id)) })
  ] });
}

// src/client/views/FlowerFamilyList.tsx
import { jsx as jsx4, jsxs as jsxs3 } from "react/jsx-runtime";
var RULES_TITLE = "\u600E\u4E48\u6742\u4EA4 \xB7 \u540C\u79CD\u76F8\u90BB\u3001\u7559\u7A7A\u4F4D\u3001\u6BCF\u5929\u6D47\u6C34";
var RULES = [
  "\u540C\u54C1\u79CD\u76F8\u90BB\uFF1A\u4E24\u682A\u540C\u4E00\u82B1\u79CD\u5E76\u6392\u79CD\u4E0B\u3002",
  "\u65C1\u8FB9\u7559\u7A7A\u5730\uFF1A\u7ED9\u65B0\u82BD\u7559\u51FA\u751F\u957F\u4F4D\u7F6E\u3002",
  "\u6BCF\u5929\u6D47\u4E24\u682A\uFF1A\u6BCF\u5929\u7ED9\u4E24\u682A\u5404\u6D47\u4E00\u6B21\u6C34\u3002",
  "\u53CB\u90BB\u6D47\u6C34\u63D0\u9AD8\u6982\u7387\uFF1A\u8BF7\u53CB\u90BB\u5E2E\u5FD9\u66F4\u6613\u6210\u529F\u3002"
];
function emptyColorById(flowers) {
  const colors = Array.isArray(flowers?.colors) ? flowers.colors : [];
  return new Map(colors.map((color) => [color.id, color]));
}
function familyThumb(family, byId) {
  const baseIds = Array.isArray(family.tiers?.base) ? family.tiers.base : [];
  for (const id of baseIds) {
    const color = byId.get(id);
    if (color) return color;
  }
  return null;
}
function familyCount(family) {
  if (typeof family.colorCount === "number" && Number.isFinite(family.colorCount)) {
    return family.colorCount;
  }
  let count = 0;
  for (const ids of Object.values(family.tiers ?? {})) {
    if (Array.isArray(ids)) count += ids.length;
  }
  return count;
}
function FlowerEmpty(props) {
  return /* @__PURE__ */ jsxs3("div", { className: "pp-flower-empty", "data-flower-empty": props.kind, children: [
    /* @__PURE__ */ jsx4("div", { className: "pp-flower-empty-mark", "aria-hidden": "true", children: "\u25C7" }),
    /* @__PURE__ */ jsx4("p", { className: "pp-flower-empty-title", children: props.title }),
    /* @__PURE__ */ jsx4("p", { className: "pp-flower-empty-hint", children: props.hint })
  ] });
}
function FlowerFamilyList({
  flowers,
  onPickFamily,
  onHome,
  rulesOpenDefault = false
}) {
  const [rulesOpen, setRulesOpen] = useState2(rulesOpenDefault);
  const families = Array.isArray(flowers?.families) ? flowers.families : [];
  const byId = emptyColorById(flowers);
  return /* @__PURE__ */ jsxs3("div", { className: "pp-flower-root", children: [
    /* @__PURE__ */ jsx4(FlowerStyles, {}),
    /* @__PURE__ */ jsxs3("div", { className: "pp-flower-head", children: [
      onHome ? /* @__PURE__ */ jsx4(
        "button",
        {
          type: "button",
          className: "pp-flower-back",
          "data-flower-home": "true",
          "aria-label": "\u56DE\u5230\u653B\u7565\u9996\u9875",
          onClick: onHome,
          children: "\u2190"
        }
      ) : null,
      /* @__PURE__ */ jsxs3("span", { className: "pp-flower-heading", children: [
        /* @__PURE__ */ jsx4("h2", { className: "pp-flower-title", children: "\u9C9C\u82B1\u6742\u4EA4" }),
        /* @__PURE__ */ jsx4("span", { className: "pp-flower-sub", children: families.length > 0 ? `${families.length} \u4E2A\u82B1\u79CD \xB7 \u9009\u4E00\u4E2A\u770B\u56DB\u6BB5\u9636\u68AF` : "\u6309\u82B1\u79CD\u67E5\u770B\u56DB\u6BB5\u9636\u68AF" })
      ] })
    ] }),
    /* @__PURE__ */ jsxs3("div", { className: "pp-flower-scroll", children: [
      /* @__PURE__ */ jsxs3("section", { className: "pp-flower-rules", "data-open": rulesOpen ? "true" : void 0, children: [
        /* @__PURE__ */ jsxs3(
          "button",
          {
            type: "button",
            className: "pp-flower-rules-toggle",
            "aria-expanded": rulesOpen,
            onClick: () => setRulesOpen((open) => !open),
            children: [
              /* @__PURE__ */ jsx4("span", { className: "pp-flower-rules-caret", "aria-hidden": "true", children: "\u25B8" }),
              /* @__PURE__ */ jsx4("span", { children: RULES_TITLE })
            ]
          }
        ),
        rulesOpen ? /* @__PURE__ */ jsxs3("div", { className: "pp-flower-rules-body", "data-flower-rules-body": "true", children: [
          /* @__PURE__ */ jsx4("ul", { className: "pp-flower-rules-list", children: RULES.map((rule) => /* @__PURE__ */ jsx4("li", { children: rule }, rule)) }),
          /* @__PURE__ */ jsx4(FlowerLayouts, {}),
          /* @__PURE__ */ jsx4("p", { className: "pp-flower-rules-note", children: "\u6BCF\u65E5\u84DD\u82B1\u4E0A\u9650 10 \u6735\uFF1B\u540C\u4E00\u82B1\u79CD\u6742\u4EA4\u6B21\u6570\u591A\u4E86\u4F1A\u9000\u5316\uFF1A\u84DD 7 \u6B21\u3001\u7D2B 6 \u6B21\u3001\u91D1 5 \u6B21\u3002" })
        ] }) : null
      ] }),
      families.length === 0 ? /* @__PURE__ */ jsx4(
        FlowerEmpty,
        {
          kind: "data",
          title: "\u82B1\u5349\u6570\u636E\u8FD8\u6CA1\u51C6\u5907\u597D",
          hint: "\u7B49\u661F\u5E03\u8C37\u5730\u7684\u6863\u6848\u540C\u6B65\u5B8C\u6210\u540E\uFF0C\u518D\u56DE\u6765\u770B\u770B\u82B1\u79CD\u5427\u3002"
        }
      ) : /* @__PURE__ */ jsx4("div", { className: "pp-flower-family-grid", "data-flower-families": "true", children: families.map((family) => {
        const thumb = familyThumb(family, byId);
        const count = familyCount(family);
        return /* @__PURE__ */ jsxs3(
          "button",
          {
            type: "button",
            className: "pp-flower-family-card",
            "data-flower-family": family.id,
            "data-flower-colors": count,
            onClick: () => onPickFamily(family.id),
            children: [
              /* @__PURE__ */ jsx4(
                FlowerImg,
                {
                  className: "pp-flower-family-icon",
                  src: thumb?.icon,
                  fallback: /* @__PURE__ */ jsx4("span", { className: "pp-flower-family-iconfb", "aria-hidden": "true", children: initialOf(family.name) })
                }
              ),
              /* @__PURE__ */ jsxs3("span", { className: "pp-flower-family-main", children: [
                /* @__PURE__ */ jsx4("span", { className: "pp-flower-family-name", children: family.name }),
                /* @__PURE__ */ jsxs3("span", { className: "pp-flower-family-count", children: [
                  count,
                  " \u8272"
                ] })
              ] })
            ]
          },
          family.id
        );
      }) })
    ] })
  ] });
}
export {
  FlowerFamilyList
};
