// Quick lock: any piece of a note's text can be locked in place. The text is encrypted with the vault key
// (the same key as Security → locked notes and passwords) and replaced by a token in the note:
//
//   [[lock:<iv>.<ciphertext>]]
//
// The note itself is still end-to-end encrypted as before; the locked part is encrypted a second time, so it only
// shows after unlocking the vault (account password or Touch ID / Face ID) on this device. A shared note carries
// the token, which the recipient can't open (it's sealed with the owner's vault key).
import { decryptText, encryptText } from "./crypto";

export const LOCK_RE = /\[\[lock:([A-Za-z0-9+/=]+\.[A-Za-z0-9+/=]+)\]\]/g;
export const LOCK_LABEL = 7; // "[[lock:" — where the "Locked" chip label is drawn
export const hasLock = (s: string) => new RegExp(LOCK_RE.source).test(s);

export type LockSpan = { start: number; end: number; sealed: string };
export function lockSpans(s: string): LockSpan[] {
  return [...s.matchAll(LOCK_RE)].map((m) => ({ start: m.index ?? 0, end: (m.index ?? 0) + m[0].length, sealed: m[1] }));
}

export const sealLock = async (key: CryptoKey, text: string) => `[[lock:${await encryptText(key, text)}]]`;
export const openLock = (key: CryptoKey, sealed: string) => decryptText(key, sealed);

/** Replaces every locked part with its text (for moving a whole note into the vault). Unopenable parts stay. */
export async function openAllLocks(key: CryptoKey, s: string) {
  let out = "";
  let last = 0;
  for (const l of lockSpans(s)) {
    out += s.slice(last, l.start);
    out += await openLock(key, l.sealed).catch(() => s.slice(l.start, l.end));
    last = l.end;
  }
  return out + s.slice(last);
}

/** For previews, titles and copying: a locked part reads "🔒". */
export const maskLocks = (s: string) => s.replace(LOCK_RE, "🔒");
