import type { Metadata } from "next";
import Link from "next/link";
import { getLifespanSummary } from "@/app/actions/lifespan";
import { LifeWeeksHeatmap } from "@/components/life-weeks-heatmap";

export const metadata: Metadata = { title: "人生热力图" };

export default async function LifeWeeksPage() {
  const summary = await getLifespanSummary();
  return (
    <main className="grid gap-4">
      <LifeWeeksHeatmap standalone progress={summary.configured ? summary : null} />
      <Link className="inline-flex min-h-11 items-center text-sm underline underline-offset-4" href={summary.configured ? "/lifespan" : "/settings#lifespan-preferences"}>
        {summary.configured ? "打开寿命页" : "设置出生日期"}
      </Link>
    </main>
  );
}
