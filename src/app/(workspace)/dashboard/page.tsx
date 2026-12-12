import { redirect } from "next/navigation";
import { requireAuthenticatedUser } from "@/lib/supabase/server";
import { getDashboardSnapshot } from "@/lib/finance/queries";
import { DashboardClient } from "@/components/workspace/DashboardClient";

export const metadata = {
  title: "Dashboard",
};

export default async function DashboardPage() {
  const user = await requireAuthenticatedUser();
  if (!user) redirect("/login");

  const snapshot = await getDashboardSnapshot(user);
  return <DashboardClient snapshot={snapshot} />;
}
