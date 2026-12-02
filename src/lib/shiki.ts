"use client";
// Code highlighting with Shiki (VS Code TextMate grammars + VS Code themes).
// Lazy: the core, each grammar and each theme load on first use, with the JS regex engine (no WASM).
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { HighlighterCore } from "shiki/core";

/* ----------------------------- themes ----------------------------- */

export const CODE_THEMES = {
  // Notion look: neutral card that follows the app's light/dark mode, GitHub token colours.
  notion: { label: "Notion (auto)", load: () => import("shiki/themes/github-dark-default.mjs") },
  "dark-plus": { label: "VS Code Dark+", load: () => import("shiki/themes/dark-plus.mjs") },
  "one-dark-pro": { label: "One Dark Pro", load: () => import("shiki/themes/one-dark-pro.mjs") },
  "github-dark-default": { label: "GitHub Dark", load: () => import("shiki/themes/github-dark-default.mjs") },
  dracula: { label: "Dracula", load: () => import("shiki/themes/dracula.mjs") },
  "tokyo-night": { label: "Tokyo Night", load: () => import("shiki/themes/tokyo-night.mjs") },
  "catppuccin-mocha": { label: "Catppuccin Mocha", load: () => import("shiki/themes/catppuccin-mocha.mjs") },
  "night-owl": { label: "Night Owl", load: () => import("shiki/themes/night-owl.mjs") },
  "material-theme-palenight": { label: "Palenight", load: () => import("shiki/themes/material-theme-palenight.mjs") },
  monokai: { label: "Monokai", load: () => import("shiki/themes/monokai.mjs") },
  nord: { label: "Nord", load: () => import("shiki/themes/nord.mjs") },
  "light-plus": { label: "VS Code Light+", load: () => import("shiki/themes/light-plus.mjs") },
  "github-light-default": { label: "GitHub Light", load: () => import("shiki/themes/github-light-default.mjs") },
  "one-light": { label: "One Light", load: () => import("shiki/themes/one-light.mjs") },
  "catppuccin-latte": { label: "Catppuccin Latte", load: () => import("shiki/themes/catppuccin-latte.mjs") },
} as const;
export type CodeTheme = keyof typeof CODE_THEMES;
export const DEFAULT_THEME: CodeTheme = "notion";

// Selected theme: one global choice, persisted per device, shared live by every code block.
const THEME_KEY = "pn:codeTheme";
const listeners = new Set<() => void>();
let current: CodeTheme | null = null;
function readTheme(): CodeTheme {
  if (current) return current;
  try {
    const v = localStorage.getItem(THEME_KEY);
    current = v && v in CODE_THEMES ? (v as CodeTheme) : DEFAULT_THEME;
  } catch {
    current = DEFAULT_THEME;
  }
  return current;
}
export function setCodeTheme(t: CodeTheme) {
  current = t;
  try {
    localStorage.setItem(THEME_KEY, t);
  } catch {}
  listeners.forEach((l) => l());
}
export function useCodeTheme(): CodeTheme {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    readTheme,
    () => DEFAULT_THEME,
  );
}

/** Is the app in dark mode (the `dark` class on <html>)? */
export function useAppDark(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const mo = new MutationObserver(cb);
      mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
      return () => mo.disconnect();
    },
    () => document.documentElement.classList.contains("dark"),
    () => false,
  );
}

/** The concrete Shiki theme to tokenise with (the Notion entry resolves per app mode). */
function useResolvedTheme(): Exclude<CodeTheme, "notion"> {
  const t = useCodeTheme();
  const dark = useAppDark();
  if (t === "notion") return dark ? "github-dark-default" : "github-light-default";
  return t;
}

/* ---------------------------- languages ---------------------------- */

const LANGS = {
  shellscript: () => import("shiki/langs/shellscript.mjs"),
  json: () => import("shiki/langs/json.mjs"),
  yaml: () => import("shiki/langs/yaml.mjs"),
  typescript: () => import("shiki/langs/typescript.mjs"),
  tsx: () => import("shiki/langs/tsx.mjs"),
  javascript: () => import("shiki/langs/javascript.mjs"),
  jsx: () => import("shiki/langs/jsx.mjs"),
  python: () => import("shiki/langs/python.mjs"),
  go: () => import("shiki/langs/go.mjs"),
  java: () => import("shiki/langs/java.mjs"),
  kotlin: () => import("shiki/langs/kotlin.mjs"),
  swift: () => import("shiki/langs/swift.mjs"),
  php: () => import("shiki/langs/php.mjs"),
  sql: () => import("shiki/langs/sql.mjs"),
  css: () => import("shiki/langs/css.mjs"),
  scss: () => import("shiki/langs/scss.mjs"),
  html: () => import("shiki/langs/html.mjs"),
  xml: () => import("shiki/langs/xml.mjs"),
  dockerfile: () => import("shiki/langs/dockerfile.mjs"),
  ini: () => import("shiki/langs/ini.mjs"),
  toml: () => import("shiki/langs/toml.mjs"),
  dotenv: () => import("shiki/langs/dotenv.mjs"),
  diff: () => import("shiki/langs/diff.mjs"),
  markdown: () => import("shiki/langs/markdown.mjs"),
  rust: () => import("shiki/langs/rust.mjs"),
  csharp: () => import("shiki/langs/csharp.mjs"),
  ruby: () => import("shiki/langs/ruby.mjs"),
  graphql: () => import("shiki/langs/graphql.mjs"),
  nginx: () => import("shiki/langs/nginx.mjs"),
} as const;
export type Lang = keyof typeof LANGS;

const ALIASES: Record<string, Lang> = {
  sh: "shellscript", bash: "shellscript", zsh: "shellscript", shell: "shellscript", console: "shellscript", terminal: "shellscript",
  ts: "typescript", js: "javascript", mjs: "javascript", cjs: "javascript", node: "javascript",
  yml: "yaml", py: "python", golang: "go", kt: "kotlin", rb: "ruby", rs: "rust", cs: "csharp", "c#": "csharp",
  docker: "dockerfile", env: "dotenv", properties: "ini", conf: "nginx", md: "markdown", gql: "graphql", htm: "html", svg: "xml",
  jsonc: "json", json5: "json", postgres: "sql", mysql: "sql", psql: "sql",
};

export function resolveLang(lang: string): Lang | null {
  const l = lang.trim().toLowerCase();
  if (!l) return null;
  if (l in LANGS) return l as Lang;
  return ALIASES[l] ?? null;
}

const SHELL_LINE =
  /^(\$ |# |sudo |npm |npx |pnpm |yarn |bun |git |docker |docker-compose |kubectl |helm |curl |wget |ssh |scp |rsync |brew |pip3? |python3? |node |chmod |chown |mkdir |rm -|cp |mv |tar |systemctl |journalctl |psql |mysql |redis-cli |terraform |aws |gcloud |az |cd [~./\w]|ls( -|$)|cat |grep |echo |export [A-Z_]+=|source |\.\/)/;

/** Guess a language for a block without a tag. */
export function guessLang(code: string): Lang | null {
  const s = code.trim();
  if (!s) return null;
  if (/^[{[]/.test(s) && /[}\]]$/.test(s) && /"[^"\n]*"\s*:/.test(s)) return "json";
  const lines = s.split("\n").filter((l) => l.trim());
  if (lines.every((l) => SHELL_LINE.test(l.trim()) || /^\s+\S/.test(l) || /\\$/.test(l.trim()))) if (SHELL_LINE.test(lines[0].trim())) return "shellscript";
  if (/^\s*(select|insert|update|delete|create|alter|with)\b[\s\S]*\b(from|into|table|set|where|as)\b/i.test(s)) return "sql";
  if (/^\s*<([a-z!][\w-]*)[\s>/]/i.test(s) && />\s*$/.test(s)) return "html";
  if (lines.every((l) => /^(FROM|RUN|COPY|ADD|WORKDIR|CMD|ENTRYPOINT|ENV|ARG|EXPOSE|USER|LABEL)\s|^\s|^#/.test(l))) return "dockerfile";
  if (/^\s*(def |class \w+(\(.*\))?:|import \w+$|from [\w.]+ import)/m.test(s)) return "python";
  if (/^\s*(package \w+|func \w+\(|import \()/m.test(s)) return "go";
  if (/\b(import|export|const|let|function|=>|interface|async|await|class)\b/.test(s) && /[;{}()]/.test(s)) {
    return /:\s*(string|number|boolean|void|any)\b|interface\s|type\s+\w+\s*=/.test(s) ? "typescript" : "javascript";
  }
  if (/^\s*[A-Z_][A-Z0-9_]*=\S/m.test(s) && lines.every((l) => /^\s*([A-Z_][A-Z0-9_]*=|#)/.test(l))) return "dotenv";
  return null;
}

/**
 * Is this pasted paragraph code (so it should be highlighted without ``` fences)?
 * Deliberately strict: ordinary notes like "GIT ENV: https://…" or Vietnamese sentences never match.
 */
export function detectCodeParagraph(para: string): Lang | null {
  const s = para.trim();
  if (s.length < 4) return null;
  const lines = s.split("\n");
  if (/^[{[]/.test(s) && /[}\]]$/.test(s) && /"[^"\n]*"\s*:/.test(s)) return "json";
  if (lines.every((l) => SHELL_LINE.test(l.trim()) || /^\s{2,}\S/.test(l) || /\\$/.test(l.trimEnd())) && SHELL_LINE.test(lines[0].trim()) && /\s\S/.test(lines[0].trim())) {
    return "shellscript";
  }
  if (/^\s*(select|insert\s+into|update\s+\w+\s+set|delete\s+from|create\s+(table|index|view)|alter\s+table|with\s+\w+\s+as)\b/i.test(s)) return "sql";
  if (lines.length >= 2 && lines.every((l) => /^(FROM|RUN|COPY|ADD|WORKDIR|CMD|ENTRYPOINT|ENV|ARG|EXPOSE|USER)\s|^\s|^#/.test(l)) && /^FROM\s/m.test(s)) return "dockerfile";
  if (/^\s*<([a-z!][\w-]*)[\s>/]/i.test(s) && /<\/?[a-z][\w-]*[^>]*>\s*$/i.test(s)) return "html";
  if (lines.length >= 2) {
    const codey = lines.filter((l) => /[;{}]\s*$|^\s*[)}\]]|=>|^\s*(import|export|const|let|var|function|class|def|return|if\s*\(|for\s*\(|while\s*\(|public|private|package|func|fn|async|await)\b/.test(l)).length;
    if (codey / lines.length >= 0.6) return guessLang(s) ?? "javascript";
  }
  return null;
}

/* ---------------------------- highlighter ---------------------------- */

let highlighter: Promise<HighlighterCore> | null = null;
let ready: HighlighterCore | null = null;
const loading = new Map<string, Promise<void>>();
const loadedLangs = new Set<string>();
const loadedThemes = new Set<string>();

function getHighlighter() {
  if (!highlighter) {
    highlighter = (async () => {
      const [{ createHighlighterCore }, { createJavaScriptRegexEngine }] = await Promise.all([import("shiki/core"), import("shiki/engine/javascript")]);
      ready = await createHighlighterCore({ themes: [], langs: [], engine: createJavaScriptRegexEngine() });
      return ready;
    })();
  }
  return highlighter;
}

function once(key: string, fn: () => Promise<void>) {
  if (!loading.has(key)) loading.set(key, fn());
  return loading.get(key)!;
}
const ensureLang = (lang: Lang) =>
  once("l:" + lang, async () => {
    const hl = await getHighlighter();
    await hl.loadLanguage((await LANGS[lang]()).default);
    loadedLangs.add(lang);
  });
const ensureTheme = (theme: Exclude<CodeTheme, "notion">) =>
  once("t:" + theme, async () => {
    const hl = await getHighlighter();
    await hl.loadTheme((await CODE_THEMES[theme].load()).default);
    loadedThemes.add(theme);
  });

export type Token = { content: string; color?: string; italic?: boolean; bold?: boolean; underline?: boolean };
export type ThemeInfo = { bg: string; fg: string; dark: boolean };

const FALLBACK: ThemeInfo = { bg: "#1e1e1e", fg: "#d4d4d4", dark: true };

/** Background / foreground / darkness of the selected theme (fallback until it loads). */
export function useThemeInfo(): ThemeInfo {
  const selected = useCodeTheme();
  const appDark = useAppDark();
  const theme = useResolvedTheme();
  const isReady = !!(ready && loadedThemes.has(theme));
  const [, rerender] = useState(0);
  useEffect(() => {
    if (isReady) return;
    let alive = true;
    ensureTheme(theme).then(() => alive && rerender((n) => n + 1)).catch(() => {});
    return () => {
      alive = false;
    };
  }, [theme, isReady]);
  return useMemo(() => {
    if (selected === "notion") return appDark ? { bg: "#202020", fg: "#d4d4d4", dark: true } : { bg: "#f7f6f3", fg: "#37352f", dark: false };
    if (!isReady || !ready) return FALLBACK;
    const t = ready.getTheme(theme);
    return { bg: t.bg, fg: t.fg, dark: t.type !== "light" };
  }, [isReady, theme, selected, appDark]);
}

/**
 * Tokens per line in the selected theme, or null while grammar/theme load (callers show plain text).
 * After loading, tokenising is synchronous, so typing never flickers.
 */
export function useTokens(code: string, langTag: string): Token[][] | null {
  const theme = useResolvedTheme();
  // An explicit tag we don't know (e.g. "text", "plain") means plain text; no tag means guess.
  const lang = langTag.trim() ? resolveLang(langTag) : guessLang(code);
  const isReady = !!(ready && lang && loadedLangs.has(lang) && loadedThemes.has(theme));
  const [, rerender] = useState(0);

  useEffect(() => {
    if (!lang || isReady) return;
    let alive = true;
    Promise.all([ensureLang(lang), ensureTheme(theme)])
      .then(() => alive && rerender((n) => n + 1))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [lang, theme, isReady]);

  return useMemo(() => {
    if (!isReady || !lang || !ready) return null;
    try {
      return ready.codeToTokens(code, { lang, theme }).tokens.map((line) =>
        line.map((t) => ({
          content: t.content,
          color: t.color,
          italic: !!(t.fontStyle && t.fontStyle & 1),
          bold: !!(t.fontStyle && t.fontStyle & 2),
          underline: !!(t.fontStyle && t.fontStyle & 4),
        })),
      );
    } catch {
      return null;
    }
  }, [isReady, lang, theme, code]);
}

/** Label shown on the block: the tag the user typed, or the guessed language. */
export function langLabel(code: string, langTag: string) {
  if (langTag.trim()) return langTag.trim();
  const g = guessLang(code);
  return g === "shellscript" ? "bash" : g ?? "";
}
export const shortLang = (l: Lang | null) => (l === "shellscript" ? "bash" : l ?? "");

/** Languages offered in the block's language menu: [fence tag, display name]. */
export const LANG_MENU: [string, string][] = [
  ["text", "Plain text"], ["bash", "Bash"], ["javascript", "JavaScript"], ["typescript", "TypeScript"], ["json", "JSON"],
  ["python", "Python"], ["sql", "SQL"], ["yaml", "YAML"], ["go", "Go"], ["java", "Java"], ["kotlin", "Kotlin"], ["swift", "Swift"],
  ["php", "PHP"], ["rust", "Rust"], ["csharp", "C#"], ["ruby", "Ruby"], ["html", "HTML"], ["css", "CSS"], ["scss", "SCSS"],
  ["xml", "XML"], ["dockerfile", "Dockerfile"], ["toml", "TOML"], ["dotenv", ".env"], ["ini", "INI"], ["nginx", "Nginx"],
  ["graphql", "GraphQL"], ["markdown", "Markdown"], ["diff", "Diff"], ["tsx", "TSX"], ["jsx", "JSX"],
];
export function langDisplay(tag: string, code: string): string {
  const t = tag.trim().toLowerCase();
  const resolved = t ? resolveLang(t) : guessLang(code);
  if (t && !resolved) return "Plain text";
  const hit = LANG_MENU.find(([k]) => (resolveLang(k) ?? k) === resolved);
  return hit ? hit[1] : resolved ? resolved : "Plain text";
}
