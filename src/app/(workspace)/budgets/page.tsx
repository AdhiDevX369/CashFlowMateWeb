import { redirect } from "next/navigation";
import { requireAuthenticatedUser } from "@/lib/supabase/server";
import { getDashboardSnapshot } from "@/lib/finance/queries";
import { BudgetsClient } from "@/components/workspace/BudgetsClient";

export const metadata = {
  title: "Budgets & Categories",
};

export default async function BudgetsPage() {
  const user = await requireAuthenticatedUser();
  if (!user) redirect("/login");

  const snapshot = await getDashboardSnapshot(user);
  return <BudgetsClient snapshot={snapshot} />;
}
