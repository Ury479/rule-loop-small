import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getActiveFocus, getFocusSession } from "@/app/actions/focus";
import { FocusTimerView } from "@/components/focus-workspace";

export const metadata: Metadata = { title: "专注计时" };

export default async function TimerPage({
  searchParams,
}: {
  searchParams: Promise<{ session?: string }>;
}) {
  let { session } = await searchParams;
  if (!session) {
    const active = await getActiveFocus();
    if (!active) redirect("/pomodoro");
    session = active.id;
  }
  const detail = await getFocusSession(session);
  if (!detail) notFound();
  return <FocusTimerView key={detail.session.id} initial={detail} />;
}
