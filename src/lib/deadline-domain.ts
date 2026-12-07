import { calendarToday } from "@/lib/calendar";

export type DeadlineItem = {
  id: string;
  kind: "task" | "date";
  title: string;
  day: string;
  dueAt: string | null;
  completed: boolean;
  revision: number;
  hasChildren: boolean;
};

const DAY_MS = 86_400_000;

export function deadlineState(
  item: DeadlineItem,
  now: number,
  timeZone: string,
) {
  const today = calendarToday(new Date(now), timeZone);
  const days = Math.round(
    (Date.parse(item.day + "T00:00:00Z") - Date.parse(today + "T00:00:00Z")) /
      DAY_MS,
  );
  const remainingMs = item.dueAt ? Date.parse(item.dueAt) - now : days * DAY_MS;
  const overdue = item.dueAt ? remainingMs <= 0 : days < 0;
  return {
    days,
    remainingMs,
    overdue,
    urgent: !overdue && remainingMs <= DAY_MS && item.dueAt !== null,
    near: !overdue && remainingMs <= 7 * DAY_MS,
  };
}

export function orderDeadlines(
  items: DeadlineItem[],
  now: number,
  timeZone: string,
) {
  const active = items.filter((item) => !item.completed);
  const sort = (a: DeadlineItem, b: DeadlineItem) =>
    a.day.localeCompare(b.day) ||
    (a.dueAt ? Date.parse(a.dueAt) : Infinity) -
      (b.dueAt ? Date.parse(b.dueAt) : Infinity) ||
    a.id.localeCompare(b.id);
  const upcoming = active
    .filter((item) => !deadlineState(item, now, timeZone).overdue)
    .sort(sort);
  const overdue = active
    .filter((item) => deadlineState(item, now, timeZone).overdue)
    .sort((a, b) => sort(b, a));
  return { upcoming, overdue, primary: upcoming[0] ?? overdue[0] ?? null };
}
