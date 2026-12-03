// Runs as an inline <script> before any bundle (see app/layout.tsx).
//  1. Excalidraw reads window.EXCALIDRAW_ASSET_PATH to find its fonts → our self-hosted copy (/excalidraw-assets/).
//  2. Excalidraw always appends a CDN fallback (esm.sh) to every font's src list. Our CSP blocks it, but Chrome still
//     reports a violation for each one when the FontFace is created — so drop just those sources.
export const EXCALIDRAW_BOOT_SCRIPT = `(function(){
window.EXCALIDRAW_ASSET_PATH="/excalidraw-assets/";
var F=window.FontFace;if(!F)return;
var strip=function(s){return typeof s==="string"?s.split(/,\\s*(?=url\\()/).filter(function(p){return p.indexOf("esm.sh/@excalidraw")<0}).join(", "):s};
var P=function(family,src,desc){return new F(family,strip(src),desc)};
P.prototype=F.prototype;window.FontFace=P;
})();`;
