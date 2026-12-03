"use client";

import { useCallback, useEffect, useState } from "react";
import { mutate } from "swr";
import { api } from "@/lib/api";
import { ymd, type Task } from "@/lib/tasks";
import { useToast } from "../ui/toast";

/** SWR keys whose data holds tasks: a project's list ({ tasks }) and my open tasks (Task[]). */
export const projectTasksKey = (projectId: string) => `/api/projects/${projectId}/tasks`;
export const OPEN_TASKS_KEY = "/api/tasks";

type ListData = { tasks: Task[]; shareCount?: number } | Task[] | undefined;

function mapTasks(data: ListData, fn: (tasks: Task[]) => Task[]): ListData {
  if (!data) return data;
  if (Array.isArray(data)) return fn(data);
  return { ...data, tasks: fn(data.tasks) };
}

const keysFor = (t: Pick<Task, "projectId">) => [projectTasksKey(t.projectId), OPEN_TASKS_KEY];

/** Write to every cached list a task may appear in (project list + open-tasks view). */
function patchCaches(t: Pick<Task, "projectId">, fn: (tasks: Task[]) => Task[]) {
  for (const k of keysFor(t)) mutate(k, (d: ListData) => mapTasks(d, fn), false);
}

/** Optimistic task mutations shared by every task view. */
export function useTaskActions() {
  const toast = useToast();

  const replace = useCallback((t: Task) => patchCaches(t, (list) => list.map((x) => (x.id === t.id ? { ...t, project: x.project ?? t.project } : x))), []);

  const update = useCallback(
    async (task: Task, patch: Partial<Task>) => {
      const local: Partial<Task> = { ...patch };
      if (patch.status && patch.status !== task.status) local.completedAt = patch.status === "done" ? new Date().toISOString() : null;
      patchCaches(task, (list) => list.map((x) => (x.id === task.id ? { ...x, ...local } : x)));
      try {
        const body: Record<string, unknown> = {};
        for (const k of ["title", "status", "priority", "dueDate", "notes", "tags", "position"] as const) if (k in patch) body[k] = patch[k];
        const saved = await api<Task>(`/api/tasks/${task.id}`, { method: "PATCH", json: body });
        replace(saved);
        return saved;
      } catch (e) {
        toast((e as Error).message, "error");
        keysFor(task).forEach((k) => mutate(k));
      }
    },
    [replace, toast],
  );

  const create = useCallback(
    async (projectId: string, input: Partial<Task> & { title: string }) => {
      try {
        const t = await api<Task>(projectTasksKey(projectId), { method: "POST", json: input });
        patchCaches(t, (list) => [t, ...list]);
        mutate(OPEN_TASKS_KEY);
        return t;
      } catch (e) {
        toast((e as Error).message, "error");
      }
    },
    [toast],
  );

  const remove = useCallback(
    async (task: Task) => {
      patchCaches(task, (list) => list.filter((x) => x.id !== task.id));
      try {
        await api(`/api/tasks/${task.id}`, { method: "DELETE" });
      } catch (e) {
        toast((e as Error).message, "error");
        keysFor(task).forEach((k) => mutate(k));
      }
    },
    [toast],
  );

  const addResource = useCallback(
    async (task: Task, body: { kind: "link"; url: string; label?: string } | { kind: "item"; itemId: string } | { kind: "file"; fileId: string; label: string }) => {
      try {
        replace(await api<Task>(`/api/tasks/${task.id}/resources`, { method: "POST", json: body }));
        return true;
      } catch (e) {
        toast((e as Error).message, "error");
        return false;
      }
    },
    [replace, toast],
  );

  const removeResource = useCallback(
    async (task: Task, rid: string) => {
      patchCaches(task, (list) => list.map((x) => (x.id === task.id ? { ...x, resources: x.resources.filter((r) => r.id !== rid) } : x)));
      try {
        replace(await api<Task>(`/api/tasks/${task.id}/resources/${rid}`, { method: "DELETE" }));
      } catch (e) {
        toast((e as Error).message, "error");
        keysFor(task).forEach((k) => mutate(k));
      }
    },
    [replace, toast],
  );

  return { update, create, remove, addResource, removeResource };
}

/** Today's local date (YYYY-MM-DD); rolls over at midnight and when the tab regains focus. */
export function useToday() {
  const [today, setToday] = useState(() => ymd(new Date()));
  useEffect(() => {
    const tick = () => setToday(ymd(new Date()));
    const id = setInterval(tick, 60_000);
    window.addEventListener("focus", tick);
    return () => {
      clearInterval(id);
      window.removeEventListener("focus", tick);
    };
  }, []);
  return today;
}
