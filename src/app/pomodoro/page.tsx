import type { Metadata } from "next";
import { getFocusDashboard, getFocusSession } from "@/app/actions/focus";
import { getFocusAccess } from "@/app/actions/focus-access";
import { FocusWorkspace } from "@/components/focus-workspace";

export const metadata: Metadata = { title: "专注" };

export default async function PomodoroPage({
  searchParams,
}: {
  searchParams: Promise<{ review?: string }>;
}) {
  const { review } = await searchParams;
  const [data, detail, access] = await Promise.all([
    getFocusDashboard(),
    review ? getFocusSession(review) : null,
    getFocusAccess(),
  ]);
  return <FocusWorkspace data={data} detail={detail} access={access} />;
}
