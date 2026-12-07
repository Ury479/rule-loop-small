import type { Metadata } from "next";
import Link from "next/link";
import { readDeadlines } from "@/app/actions/deadlines";
import { DeadlineWorkspace } from "@/components/deadline-workspace";
import styles from "@/components/home-focus.module.css";
import { getTaskTreeData } from "@/app/actions/tree-tasks";
import { TaskTree } from "@/components/task-tree";
import { OkrPanel } from "@/components/okr-panel";
import { Progress } from "@/components/ui/progress";
import { Card, CardContent } from "@/components/ui/card";
import { ListTree } from "lucide-react";
import { appTimeZone } from "@/lib/calendar";

export const metadata: Metadata = {
  title: "关键任务分解 | 关键动作确认系统",
  description: "目标 → 拆解 → 执行 → 量化 → 反馈的任务闭环",
};

export default async function TasksPage({
  searchParams,
}: {
  searchParams: Promise<{ task?: string | string[]; view?: string }>;
}) {
  const [data, { task, view }, deadlines] = await Promise.all([
    getTaskTreeData(),
    searchParams,
    readDeadlines(),
  ]);
  const requestedId =
    typeof task === "string" && /^[1-9]\d*$/.test(task) ? Number(task) : null;
  const focusedTaskId =
    data.tasks.find(({ id }) => id === requestedId)?.id ?? null;

  const showDeadlines = view === "deadlines" && focusedTaskId === null;
  const viewLinks = (
    <nav className={styles.tabs} aria-label="任务视图">
      <Link
        className={styles.quiet}
        aria-current={showDeadlines ? "page" : undefined}
        href="/tasks?view=deadlines"
      >
        DDL
      </Link>
      <Link
        className={styles.quiet}
        aria-current={!showDeadlines ? "page" : undefined}
        href="/tasks"
      >
        任务树
      </Link>
    </nav>
  );
  if (showDeadlines)
    return (
      <main className={styles.workspace}>
        <h1>任务</h1>
        {viewLinks}
        <DeadlineWorkspace data={deadlines} />
      </main>
    );

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <ListTree className="size-5 text-primary" aria-hidden="true" />
          <h1 className="text-2xl font-semibold tracking-tight">
            关键任务分解
          </h1>
        </div>
        <p className="text-sm leading-relaxed text-muted-foreground text-pretty">
          把复杂目标逐层拆解为可执行任务,完成率由系统自动计算,不靠手填。
        </p>
      </header>
      {viewLinks}

      <Card className="py-4">
        <CardContent className="flex flex-col gap-2 px-4">
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium">总体进度</span>
            <span className="tabular-nums text-muted-foreground">
              {data.overall.progress}% · 已完成 {data.overall.done}/
              {data.overall.total} 个执行项
            </span>
          </div>
          <Progress value={data.overall.progress} aria-label="总体进度" />
        </CardContent>
      </Card>

      <OkrPanel objectives={data.objectives} />
      <TaskTree
        key={focusedTaskId ?? "list"}
        data={data}
        focusedTaskId={focusedTaskId}
        timeZone={appTimeZone()}
      />
    </div>
  );
}
