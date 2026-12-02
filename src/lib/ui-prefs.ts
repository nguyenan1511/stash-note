// Desktop layout toggles, stored per device. They live as attributes on <html> (set before paint by the
// script in app/layout.tsx), so CSS variants `rail:` / `nolist:` can lay the page out with no flash.
export type UiPref = "rail" | "nolist";

const ATTR: Record<UiPref, string> = { rail: "data-rail", nolist: "data-nolist" };
const KEY: Record<UiPref, string> = { rail: "ui.rail", nolist: "ui.nolist" };

export const PREFS_SCRIPT = `try{var d=document.documentElement;if(localStorage.getItem('ui.rail')==='1')d.setAttribute('data-rail','');if(localStorage.getItem('ui.nolist')==='1')d.setAttribute('data-nolist','')}catch(e){}`;

export function toggleUiPref(p: UiPref, on?: boolean) {
  const el = document.documentElement;
  const next = on ?? !el.hasAttribute(ATTR[p]);
  el.toggleAttribute(ATTR[p], next);
  try {
    localStorage.setItem(KEY[p], next ? "1" : "0");
  } catch {}
}
