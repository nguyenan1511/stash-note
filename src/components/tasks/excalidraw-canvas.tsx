"use client";

// Loaded lazily (next/dynamic, ssr:false) — Excalidraw is heavy, so it is only fetched when a sketch is opened.
import "@excalidraw/excalidraw/index.css";
import { useEffect, useMemo, useRef } from "react";
import { Excalidraw, exportToSvg, getSceneVersion } from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI, ExcalidrawInitialDataState, BinaryFiles } from "@excalidraw/excalidraw/types";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";

export type Scene = { elements: readonly ExcalidrawElement[]; appState?: { viewBackgroundColor?: string; gridSize?: number | null }; files?: BinaryFiles };

/** Serialise only what we need to restore the drawing (live elements + the files they reference). */
export async function snapshot(elements: readonly ExcalidrawElement[], files: BinaryFiles, viewBackgroundColor: string) {
  const live = elements.filter((e) => !e.isDeleted);
  const used = new Set<string>(live.flatMap((e) => ("fileId" in e && e.fileId ? [e.fileId as string] : [])));
  const keptFiles = Object.fromEntries(Object.entries(files).filter(([id]) => used.has(id))) as BinaryFiles;
  const data = JSON.stringify({ type: "excalidraw", version: 2, elements: live, appState: { viewBackgroundColor }, files: keptFiles });
  let preview = "";
  if (live.length) {
    try {
      const svg = await exportToSvg({
        elements: live,
        appState: { exportBackground: true, viewBackgroundColor: "#ffffff", exportWithDarkMode: false, exportPadding: 16 },
        files: keptFiles,
        skipInliningFonts: true,
      });
      // The thumbnail is shown through <img>, which can't load fonts anyway — drop the @font-face block
      // (it lists every font with a CDN fallback URL; leaving it in makes browsers attempt those loads).
      preview = svg.outerHTML.replace(/<style[^>]*>[\s\S]*?@font-face[\s\S]*?<\/style>/g, "").replace(/@font-face\s*\{[^}]*\}/g, "");
      // keep thumbnails light: drop embedded images if the SVG got big
      if (preview.length > 380_000) preview = preview.replace(/<image\b[^>]*>(<\/image>)?/g, "");
    } catch {
      preview = "";
    }
  }
  return { data, preview, version: getSceneVersion(live) };
}

export default function ExcalidrawCanvas({
  initial,
  dark,
  readOnly,
  onChange,
}: {
  initial: Scene | null;
  dark: boolean;
  readOnly?: boolean;
  /** called with the live scene whenever the drawing itself changes (not on pan / zoom / selection) */
  onChange?: (elements: readonly ExcalidrawElement[], files: BinaryFiles, viewBackgroundColor: string) => void;
}) {
  const apiRef = useRef<ExcalidrawImperativeAPI | null>(null);
  const lastVersion = useRef(initial ? getSceneVersion(initial.elements) : 0);
  const lastFiles = useRef(Object.keys(initial?.files ?? {}).length);

  const initialData = useMemo<ExcalidrawInitialDataState>(
    () => ({
      elements: initial?.elements ?? [],
      files: initial?.files,
      appState: { viewBackgroundColor: initial?.appState?.viewBackgroundColor, currentItemFontFamily: 1 },
      scrollToContent: true,
    }),
    [initial],
  );

  // follow the app's light / dark mode
  useEffect(() => apiRef.current?.updateScene({ appState: { theme: dark ? "dark" : "light" } }), [dark]);

  return (
    <Excalidraw
      excalidrawAPI={(api) => (apiRef.current = api)}
      initialData={initialData}
      theme={dark ? "dark" : "light"}
      viewModeEnabled={readOnly}
      name="Task sketch"
      UIOptions={{
        canvasActions: { loadScene: false, saveToActiveFile: false, toggleTheme: false, export: { saveFileToDisk: true } },
      }}
      onChange={(elements, appState, files) => {
        if (!onChange) return;
        const v = getSceneVersion(elements);
        const n = Object.keys(files).length;
        if (v === lastVersion.current && n === lastFiles.current) return; // only real edits
        lastVersion.current = v;
        lastFiles.current = n;
        onChange(elements, files, appState.viewBackgroundColor);
      }}
    />
  );
}
