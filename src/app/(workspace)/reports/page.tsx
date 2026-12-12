import { redirect } from "next/navigation";
import { requireAuthenticatedUser } from "@/lib/supabase/server";
import { getDashboardSnapshot } from "@/lib/finance/queries";
import { ReportClient } from "@/components/workspace/ReportClient";

export const metadata = {
  title: "Financial Reports & PDF",
};

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireAuthenticatedUser();
  if (!user) redirect("/login");

  const params = await searchParams;
  const from = typeof params.from === "string" ? params.from : undefined;
  const to = typeof params.to === "string" ? params.to : undefined;

  const snapshot = await getDashboardSnapshot(user, { from, to });
  return <ReportClient snapshot={snapshot} />;
}
