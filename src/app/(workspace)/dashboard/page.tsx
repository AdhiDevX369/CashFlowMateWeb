import { redirect } from "next/navigation";
import { requireAuthenticatedUser } from "@/lib/supabase/server";
import {
  computeCalendarMonthWindow,
  getDashboardSnapshot,
} from "@/lib/finance/queries";
import { DashboardClient } from "@/components/workspace/DashboardClient";

export const metadata = {
  title: "Dashboard",
};

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireAuthenticatedUser();
  if (!user) redirect("/login");

  const params = await searchParams;
  const monthRaw = typeof params.month === "string" ? params.month : undefined;
  const now = new Date();
  const fallbackMonth = `${now.getUTCFullYear()}-${String(
    now.getUTCMonth() + 1
  ).padStart(2, "0")}`;
  const activeMonth =
    monthRaw && computeCalendarMonthWindow(monthRaw) ? monthRaw : fallbackMonth;
  const monthWindow = computeCalendarMonthWindow(activeMonth)!;

  const snapshot = await getDashboardSnapshot(user, {
    from: monthWindow.periodStart,
    to: monthWindow.periodEnd,
  });

  return <DashboardClient snapshot={snapshot} activeMonth={activeMonth} />;
}
