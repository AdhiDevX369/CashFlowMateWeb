import { redirect } from "next/navigation";
import { requireAuthenticatedUser } from "@/lib/supabase/server";
import {
  ensureUserWorkspace,
  getUserCategories,
  listTransactionsKeyset,
} from "@/lib/finance/queries";
import { TransactionsClient } from "@/components/workspace/TransactionsClient";

export const metadata = {
  title: "Transactions Ledger",
};

export default async function TransactionsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireAuthenticatedUser();
  if (!user) redirect("/login");

  const params = await searchParams;
  const pick = (k: string) =>
    typeof params[k] === "string" ? (params[k] as string) : undefined;

  const profile = await ensureUserWorkspace(user);
  const [categories, page] = await Promise.all([
    getUserCategories(profile.id),
    listTransactionsKeyset(profile.id, {
      cursor: pick("cursor"),
      q: pick("q"),
      kind: (pick("kind") as "income" | "expense" | "all") || "all",
      status:
        (pick("status") as "done" | "ongoing" | "pending" | "all") || "all",
      groupType: pick("groupType"),
      categoryId: pick("categoryId"),
      from: pick("from"),
      to: pick("to"),
      limit: 20,
    }),
  ]);

  return (
    <TransactionsClient
      items={page.items}
      categories={categories}
      currency={profile.preferredCurrency}
      nextCursor={page.nextCursor}
      hasMore={page.hasMore}
      activeFilters={{
        q: pick("q"),
        kind: pick("kind"),
        status: pick("status"),
        groupType: pick("groupType"),
        categoryId: pick("categoryId"),
        from: pick("from"),
        to: pick("to"),
      }}
    />
  );
}
