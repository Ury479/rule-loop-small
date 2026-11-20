import type { Metadata } from "next";
import Link from "next/link";
import { getLifespanSummary } from "@/app/actions/lifespan";
import { readDeadlines } from "@/app/actions/deadlines";
import { withAccount } from "@/lib/action";
import { readHabitDashboard } from "@/lib/habit-store";
import { HabitWorkspace } from "@/components/habit-workspace";
import { DeadlineWorkspace } from "@/components/deadline-workspace";
import { LifespanPanel } from "@/components/lifespan-panel";
import styles from "@/components/home-focus.module.css";

export const metadata: Metadata = { title: "首页" };

export default async function HomePage() {
  const [deadlines, habits, lifespan] = await Promise.all([
    readDeadlines(),
    withAccount(() => readHabitDashboard()),
    getLifespanSummary(),
  ]);
  return (
    <main className={styles.workspace}>
      <header className={styles.header}>
        <div>
          <h1>首页</h1>
          <p>安排下一件有期限的事，接着完成今天的习惯。</p>
        </div>
      </header>
      <DeadlineWorkspace data={deadlines} home>
        <HabitWorkspace data={habits} compact />
      </DeadlineWorkspace>
      <details
        className="mt-8 rounded-xl border border-border bg-card p-4"
        aria-label="寿命记录"
      >
        <summary className="flex min-h-11 cursor-pointer flex-wrap items-center justify-between gap-3 font-medium">
          <span>寿命记录</span>
          {lifespan.configured ? (
            <span className="font-mono text-sm text-muted-foreground">
              <span>剩余天数</span>
              <span className="ml-3" data-no-translate>
                {lifespan.daysRemaining.toLocaleString()}
              </span>
            </span>
          ) : (
            <span className="text-sm text-muted-foreground">设置出生日期</span>
          )}
        </summary>
        <div className="mt-5 grid gap-6">
          <LifespanPanel key={lifespan.today} initial={lifespan}>
            {null}
          </LifespanPanel>
          <Link
            href="/lifespan"
            className="inline-flex min-h-11 items-center text-sm underline underline-offset-4"
          >
            打开寿命页
          </Link>
        </div>
      </details>
    </main>
  );
}
