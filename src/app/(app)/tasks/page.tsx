"use client";

import { Suspense, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import useSWR from "swr";
import { ListTodo } from "lucide-react";
import { PageFrame } from "@/components/page-frame";
import { TaskBoard } from "@/components/tasks/task-board";
import { OPEN_TASKS_KEY, useToday } from "@/components/tasks/use-tasks";
import { dueGroup, type Task } from "@/lib/tasks";

export default function TasksPage() {
  return (
    <Suspense>
      <AllTasks />
    </Suspense>
  );
}

/** Every open task across my projects, grouped by due date. */
function AllTasks() {
  const router = useRouter();
  const search = useSearchParams();
  const { data: tasks } = useSWR<Task[]>(OPEN_TASKS_KEY);
  const today = useToday();
  const select = useCallback((id: string | null) => router.replace(id ? `/tasks?t=${encodeURIComponent(id)}` : "/tasks", { scroll: false }), [router]);
  const overdue = tasks?.filter((t) => dueGroup(t, today) === "overdue").length ?? 0;
  const projects = new Set(tasks?.map((t) => t.projectId)).size;
  return (
    <PageFrame
      bare
      icon={<ListTodo size={16} />}
      title="Tasks"
      subtitle={
        tasks
          ? `${tasks.length} open in ${projects} project${projects === 1 ? "" : "s"}${overdue ? ` · ${overdue} overdue` : ""}`
          : "Loading…"
      }
    >
      <TaskBoard
        tasks={tasks}
        selectedId={search.get("t")}
        onSelect={select}
        showProject
        emptyHint="No open tasks. Add tasks from a project's Tasks tab."
      />
    </PageFrame>
  );
}
