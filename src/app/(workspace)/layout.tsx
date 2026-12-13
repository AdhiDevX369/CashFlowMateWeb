import Link from "next/link";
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

  try {
    const profile = await ensureUserWorkspace(user);
    const categories = await getUserCategories(profile.id);

    return (
      <AppShell profile={profile} categories={categories}>
        {children}
      </AppShell>
    );
  } catch (err) {
    const detail =
      err instanceof Error ? err.message.slice(0, 220) : "Unknown database error";

    return (
      <div className="min-h-dvh bg-[var(--bg-canvas)] flex items-center justify-center p-6">
        <div className="cfm-card max-w-lg w-full p-7 space-y-4">
          <p className="text-sm font-semibold text-[var(--accent-red)]">
            Workspace unavailable
          </p>
          <h1 className="text-2xl font-extrabold tracking-tight">
            Couldn&apos;t reach your ledger
          </h1>
          <p className="text-sm text-[var(--text-muted)] leading-relaxed">
            The app authenticated you, but Postgres is not responding. On Vercel,
            set <code className="text-xs px-1.5 py-0.5 rounded bg-[var(--bg-muted)]">DBURI</code>{" "}
            to the Supabase Transaction Pooler connection (port{" "}
            <strong>6543</strong>), then redeploy.
          </p>
          <p className="text-xs font-mono text-[var(--text-soft)] break-words">
            {detail}
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <Link href="/api/health" className="cfm-btn-secondary text-sm">
              Check /api/health
            </Link>
            <Link href="/" className="cfm-btn-primary text-sm">
              Back home
            </Link>
          </div>
        </div>
      </div>
    );
  }
}
