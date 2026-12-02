"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { mutate } from "swr";
import clsx from "clsx";
import { Button, Field, Input, Modal, PROJECT_COLOR_CLASSES, Textarea } from "./ui/primitives";
import { useToast } from "./ui/toast";
import { api, type Project } from "@/lib/api";
import { PROJECT_COLORS } from "@/lib/validation";
import { iconKey, PROJECT_ICON_KEYS, ProjectIcon } from "./project-icon";

const ICONS = PROJECT_ICON_KEYS;

export function ProjectDialog({ open, onClose, project }: { open: boolean; onClose: () => void; project?: Project }) {
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [icon, setIcon] = useState(ICONS[0]);
  const [color, setColor] = useState<string>("indigo");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(project?.name ?? "");
    setDescription(project?.description ?? "");
    setIcon(project ? iconKey(project.icon) : ICONS[Math.floor(Math.random() * 6)]);
    setColor(project?.color ?? PROJECT_COLORS[Math.floor(Math.random() * 9)]);
  }, [open, project]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const body = { name, description, icon, color };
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
          <Input autoFocus required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Shortlink" />
        </Field>
        <Field label="Description (optional)">
          <Textarea rows={2} maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What is this project about?" />
        </Field>
        <Field label="Icon">
          <div className="flex flex-wrap gap-1.5">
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
            {PROJECT_COLORS.map((c) => (
              <button
                type="button"
                key={c}
                onClick={() => setColor(c)}
                aria-label={c}
                className={clsx("h-7 w-7 rounded-full transition", PROJECT_COLOR_CLASSES[c].dot, color === c ? "ring-2 ring-fg ring-offset-2 ring-offset-panel" : "opacity-70 hover:opacity-100")}
              />
            ))}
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
