import { redirect } from "next/navigation";
import { requireAuthenticatedUser } from "@/lib/supabase/server";
import { ensureUserWorkspace } from "@/lib/finance/queries";
import { SettingsClient } from "@/components/workspace/SettingsClient";

export const metadata = {
  title: "Settings & AI Privacy",
};

export default async function SettingsPage() {
  const user = await requireAuthenticatedUser();
  if (!user) redirect("/login");

  const profile = await ensureUserWorkspace(user);
  return <SettingsClient profile={profile} />;
}
