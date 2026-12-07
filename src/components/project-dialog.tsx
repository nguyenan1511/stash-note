"use client";

import { useEffect, useRef, useState } from "react";
import { ImagePlus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { mutate } from "swr";
import clsx from "clsx";
import { Button, Field, Input, Modal, PROJECT_COLOR_CLASSES, Textarea } from "./ui/primitives";
import { useToast } from "./ui/toast";
import { api, type Project } from "@/lib/api";
import { PROJECT_COLORS } from "@/lib/validation";
import { iconKey, LOGO_PREFIX, logoId, PROJECT_ICON_KEYS, ProjectIcon } from "./project-icon";
import { makeLogo } from "@/lib/image";
import { useFileUrl } from "./file-img";

const ICONS = PROJECT_ICON_KEYS;
const PENDING = "logo:new"; // a picked logo that uploads when the form is saved

export function ProjectDialog({ open, onClose, project }: { open: boolean; onClose: () => void; project?: Project }) {
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [icon, setIcon] = useState(ICONS[0]);
  const [color, setColor] = useState<string>("indigo");
  const [busy, setBusy] = useState(false);
  // A newly picked logo (already shrunk to a small square) and its preview URL.
  const [logo, setLogo] = useState<{ file: File; url: string } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [dropSaved, setDropSaved] = useState(false); // ✕ on the logo this project already has
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setName(project?.name ?? "");
    setDescription(project?.description ?? "");
    setIcon(project ? (logoId(project.icon) ? project.icon : iconKey(project.icon)) : ICONS[Math.floor(Math.random() * 6)]);
    setColor(project?.color ?? "default");
    setLogo(null);
    setDropSaved(false);
  }, [open, project]);
  useEffect(() => () => { if (logo) URL.revokeObjectURL(logo.url); }, [logo]);

  const savedLogo = project && logoId(project.icon) && !dropSaved ? project.icon : null;
  const savedLogoUrl = useFileUrl(savedLogo ? logoId(savedLogo) : null);
  const logoSrc = logo?.url ?? (savedLogo ? savedLogoUrl : null);
  const usingLogo = icon === PENDING || !!logoId(icon);

  async function pick(file?: File | null) {
    if (!file) return;
    if (!file.type.startsWith("image/")) return toast("Choose an image file (PNG, JPG, WebP, SVG…)", "error");
    try {
      const small = await makeLogo(file);
      setLogo({ file: small, url: URL.createObjectURL(small) });
      setIcon(PENDING);
    } catch (err) {
      toast((err as Error).message, "error");
    }
  }

  function removeLogo() {
    setLogo(null);
    setDropSaved(true);
    setIcon(project && !logoId(project.icon) ? iconKey(project.icon) : "folder");
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      let finalIcon = icon;
      if (icon === PENDING && logo) {
        const form = new FormData();
        form.append("file", logo.file);
        const { id } = await api<{ id: string }>("/api/files", { method: "POST", body: form });
        finalIcon = LOGO_PREFIX + id;
      }
      const body = { name, description, icon: finalIcon, color };
      if (project) {
        await api(`/api/projects/${project.id}`, { method: "PATCH", json: body });
        mutate(`/api/projects/${project.id}`);
      } else {
        const p = await api<Project>("/api/projects", { method: "POST", json: body });
        router.push(`/projects/${p.id}`);
      }
      mutate("/api/projects");
      onClose();
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={project ? "Edit project" : "New project"}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Name">
          <Input autoFocus required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Lumen CRM" />
        </Field>
        <Field label="Description (optional)">
          <Textarea rows={2} maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What is this project about?" />
        </Field>
        <Field label="Logo or icon" hint="Upload your project's logo (PNG, JPG, WebP, SVG — drop it on the first tile), or pick an icon.">
          <div className="flex flex-wrap gap-1.5">
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
              className="hidden"
              onChange={(e) => {
                pick(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            {logoSrc ? (
              <span className="relative">
                <button
                  type="button"
                  onClick={() => (usingLogo ? fileRef.current?.click() : setIcon(logo ? PENDING : savedLogo!))}
                  onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(e) => { e.preventDefault(); setDragging(false); pick(e.dataTransfer.files?.[0]); }}
                  title={usingLogo ? "Change logo" : "Use logo"}
                  aria-label={usingLogo ? "Change logo" : "Use logo"}
                  className={clsx("press grid h-9 w-9 place-items-center rounded-[10px]", usingLogo ? "bg-accent" : "hover:bg-fg/[0.06]", dragging && "ring-2 ring-accent")}
                >
                  <img src={logoSrc} alt="" className="h-7 w-7 rounded-[7px] object-cover" />
                </button>
                <button
                  type="button"
                  onClick={removeLogo}
                  aria-label="Remove logo"
                  title="Remove logo"
                  className="press absolute -right-1.5 -top-1.5 grid h-[18px] w-[18px] place-items-center rounded-full bg-fg text-panel shadow"
                >
                  <X size={11} strokeWidth={3} />
                </button>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => { e.preventDefault(); setDragging(false); pick(e.dataTransfer.files?.[0]); }}
                title="Upload a logo"
                aria-label="Upload a logo"
                className={clsx(
                  "press grid h-9 w-9 place-items-center rounded-[10px] border border-dashed text-muted hover:border-accent hover:text-accent",
                  dragging ? "border-accent bg-accent-soft text-accent" : "border-line",
                )}
              >
                <ImagePlus size={17} />
              </button>
            )}
            <span className="mx-0.5 my-1.5 w-px bg-line" aria-hidden />
            {ICONS.map((i) => (
              <button
                type="button"
                key={i}
                onClick={() => setIcon(i)}
                aria-label={i}
                className={clsx("press grid h-9 w-9 place-items-center rounded-[10px]", icon === i ? "bg-accent text-on-accent" : "text-muted hover:bg-fg/[0.06] hover:text-fg")}
              >
                <ProjectIcon value={i} size={17} />
              </button>
            ))}
          </div>
        </Field>
        <Field label="Color">
          <div className="flex flex-wrap gap-2">
            {PROJECT_COLORS.map((c) =>
              c === "default" ? (
                <button
                  type="button"
                  key={c}
                  onClick={() => setColor(c)}
                  aria-label="Default (no colour)"
                  title="Default — no colour"
                  className={clsx(
                    "flex h-7 items-center gap-1.5 rounded-full border border-line px-2.5 text-[12px] font-medium text-muted transition hover:text-fg",
                    color === c ? "text-fg ring-2 ring-fg ring-offset-2 ring-offset-panel" : "opacity-80 hover:opacity-100",
                  )}
                >
                  <span className="h-3 w-3 rounded-full border border-fg/40" /> Default
                </button>
              ) : (
                <button
                  type="button"
                  key={c}
                  onClick={() => setColor(c)}
                  aria-label={c}
                  title={c}
                  className={clsx("h-7 w-7 rounded-full transition", PROJECT_COLOR_CLASSES[c].dot, color === c ? "ring-2 ring-fg ring-offset-2 ring-offset-panel" : "opacity-70 hover:opacity-100")}
                />
              ),
            )}
          </div>
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={busy}>{project ? "Save" : "Create project"}</Button>
        </div>
      </form>
    </Modal>
  );
}
