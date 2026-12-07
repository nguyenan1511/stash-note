"use client";

import { useEffect, useState, type ImgHTMLAttributes, type ReactNode } from "react";
import { fileObjectUrl } from "@/lib/e2e";

// Files are stored encrypted, so <img src="/api/files/…"> can't show them: these fetch the file, decrypt it in the
// browser and point at the result (lib/e2e.ts fileObjectUrl, cached per file).

export function useFileUrl(id: string | null | undefined) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!id) return setUrl(null);
    let live = true;
    setUrl(null);
    fileObjectUrl(id).then((u) => live && setUrl(u)).catch(() => live && setUrl(null));
    return () => {
      live = false;
    };
  }, [id]);
  return url;
}

/** An image stored in Stash. Renders an empty placeholder of the same box until it has been decrypted. */
export function FileImg({ id, alt = "", ...rest }: { id: string } & Omit<ImgHTMLAttributes<HTMLImageElement>, "src">) {
  const url = useFileUrl(id);
  if (!url) return <span role="img" aria-label={alt} className={rest.className} style={{ display: "inline-block", ...rest.style }} />;
  return <img src={url} alt={alt} {...rest} />;
}

/** Open (images) or download (anything else) a stored file, decrypting it first. */
export async function openFile(id: string, name?: string) {
  const url = await fileObjectUrl(id);
  const a = document.createElement("a");
  a.href = url;
  if (name) a.download = name;
  else a.target = "_blank";
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/** A link-like button for a stored file. */
export function FileLink({ id, name, className, children, title }: { id: string; name?: string; className?: string; children: ReactNode; title?: string }) {
  return (
    <a
      href="#"
      title={title}
      className={className}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        openFile(id, name).catch(() => {});
      }}
    >
      {children}
    </a>
  );
}
