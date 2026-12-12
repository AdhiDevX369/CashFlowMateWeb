import { redirect } from "next/navigation";
import { requireAuthenticatedUser } from "@/lib/supabase/server";
import {
  ensureUserWorkspace,
  getUserCategories,
} from "@/lib/finance/queries";
import { AppShell } from "@/components/workspace/AppShell";

export default async function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireAuthenticatedUser();
  if (!user) {
    redirect("/login");
  }

  const profile = await ensureUserWorkspace(user);
  const categories = await getUserCategories(profile.id);

  return (
    <AppShell profile={profile} categories={categories}>
      {children}
    </AppShell>
  );
}
