// Detect "username + password" typed or pasted as one string, e.g.
//   huynhdunguyen22@gmail.com/Nguyen@123456     name@mail.com | secret     admin:hunter2
//   github.com me@mail.com/secret               username: x  password: y    tài khoản: x / mật khẩu: y
//   two lines: "me@mail.com" then "secret"

export type Credential = { username: string; password: string; url?: string };

const EMAIL = /^[^\s/|:,;]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/;
const USER_LABEL = /(?:^|\s|[,;|/])(?:user(?:name)?|email|e-mail|login|account|tài khoản|tai khoan|tk)\s*[:=]\s*(\S+)/i;
const PASS_LABEL = /(?:^|\s|[,;|/])(?:pass(?:word)?|pwd|mật khẩu|mat khau|mk)\s*[:=]\s*(\S+)/i;
const SITE = /^(https?:\/\/\S+|(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/\S*)?)\s+(?=\S)/i;

const valid = (u: string, p: string) => u.length > 0 && u.length <= 120 && !/\s/.test(u) && p.length > 0 && p.length <= 200;

/**
 * @param strict  Only accept unambiguous shapes (an email + password, or labelled user/pass). Used where free notes
 *                like "GIT: sourceapp.sysone.vn" must not be mistaken for credentials.
 */
export function parseCredential(input: string, strict = false): Credential | null {
  let t = input.trim();
  if (!t || t.length > 400) return null;

  // "username: x / password: y" (any order, any separator, EN or VI labels)
  const lu = t.match(USER_LABEL);
  const lp = t.match(PASS_LABEL);
  if (lu && lp && valid(lu[1], lp[1])) return { username: lu[1], password: lp[1] };

  // Two non-empty lines: username, then password
  const lines = t.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length === 2 && !/\s/.test(lines[0]) && (!strict || EMAIL.test(lines[0])) && valid(lines[0], lines[1])) return { username: lines[0], password: lines[1] };
  if (lines.length !== 1) return null;

  // Optional leading website: "github.com me@mail.com/secret"
  let url: string | undefined;
  const site = t.match(SITE);
  if (site && !EMAIL.test(t)) {
    url = site[1];
    t = t.slice(site[0].length);
  }

  // Email first: everything after the email (minus one separator) is the password — passwords may contain @ / : etc.
  const em = t.match(EMAIL);
  if (em) {
    const rest = t.slice(em[0].length);
    const sep = rest.match(/^\s*(?:\/|\||:|,|;|\t|\s-\s|\s)\s*/);
    if (sep) {
      const password = rest.slice(sep[0].length).trim();
      // With a bare space as separator the password must be a single token.
      if (!sep[0].trim() && /\s/.test(password)) return null;
      if (valid(em[0], password)) return { username: em[0], password, url };
    }
    return null;
  }

  if (strict) return null;
  // Plain username: split on the first, most specific separator.
  for (const sep of ["\t", " | ", "|", " / ", "/", " : ", ":", " "]) {
    const i = t.indexOf(sep);
    if (i > 0) {
      const username = t.slice(0, i).trim();
      const password = t.slice(i + sep.length).trim();
      // A plain space only separates "user pass" — never a sentence.
      if (sep === " " && /\s/.test(password)) return null;
      if (valid(username, password) && !/^https?$/i.test(username)) return { username, password, url };
      return null;
    }
  }
  return null;
}
