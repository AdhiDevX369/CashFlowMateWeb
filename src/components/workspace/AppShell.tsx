"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Wallet,
  ArrowLeftRight,
  FileText,
  Sparkles,
  Settings,
  LogOut,
  Menu,
  X,
  Plus,
  ShieldCheck,
} from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { TransactionDialog } from "./TransactionDialog";
import type { CategoryDTO, UserWorkspaceProfile } from "@/lib/finance/queries";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/budgets", label: "Budgets (BAPP)", icon: Wallet },
  { href: "/transactions", label: "Transactions", icon: ArrowLeftRight },
  { href: "/reports", label: "Reports & PDF", icon: FileText },
  { href: "/advisor", label: "AI Advisor (RAG)", icon: Sparkles },
  { href: "/settings", label: "Settings", icon: Settings },
] as const;

export function AppShell({
  profile,
  categories,
  children,
}: {
  profile: UserWorkspaceProfile;
  categories: CategoryDTO[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const mobileDrawerRef = useRef<HTMLDialogElement>(null);
  const [quickTxOpen, setQuickTxOpen] = useState(false);

  const openMobileMenu = () => {
    mobileDrawerRef.current?.showModal();
  };

  const closeMobileMenu = () => {
    mobileDrawerRef.current?.close();
  };

  const renderNavLinks = (onNavigate?: () => void) => (
    <ul className="space-y-1" role="list">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active =
          pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              onClick={onNavigate}
              className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
                active
                  ? "bg-[#2b7563] text-white shadow-xs"
                  : "text-[var(--text-muted)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-main)]"
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{item.label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );

  return (
    <div className="min-h-dvh flex">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 justify-between">
        <div className="space-y-6">
          <div className="flex items-center justify-between px-2 pt-1">
            <Link
              href="/dashboard"
              className="flex items-center gap-2.5 font-extrabold text-lg"
            >
              <span className="w-8 h-8 rounded-lg bg-[#2b7563] text-white grid place-items-center text-sm">
                CF
              </span>
              <span>
                CF<span className="text-[var(--brand)]">MATE</span>
              </span>
            </Link>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-[var(--bg-muted)] text-[var(--text-muted)]">
              {profile.preferredCurrency}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setQuickTxOpen(true)}
            className="cfm-btn-primary w-full text-sm"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            New Transaction
          </button>

          <nav aria-label="Workspace">{renderNavLinks()}</nav>
        </div>

        <div className="space-y-3 pt-4 border-t border-[var(--border-subtle)]">
          <div className="px-3 py-2.5 rounded-xl bg-[var(--bg-muted)] text-xs space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-[var(--brand)]">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              PostgreSQL RLS Active
            </div>
            <p className="text-[var(--text-muted)] truncate">
              {profile.displayName}
            </p>
          </div>

          <form action="/api/auth/logout" method="POST">
            <button
              type="submit"
              className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              Sign out
            </button>
          </form>
        </div>
      </aside>

      {/* Mobile Modal Navigation Drawer */}
      <dialog
        ref={mobileDrawerRef}
        aria-label="Workspace navigation menu"
        className="!m-0 !max-w-[18rem] !h-dvh !max-h-dvh !rounded-none !rounded-r-2xl"
      >
        <div className="h-full flex flex-col justify-between p-4">
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <span className="font-extrabold text-lg">
                CF<span className="text-[var(--brand)]">MATE</span>
              </span>
              <button
                type="button"
                onClick={closeMobileMenu}
                aria-label="Close navigation menu"
                className="p-2 rounded-lg hover:bg-[var(--bg-muted)]"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                closeMobileMenu();
                setQuickTxOpen(true);
              }}
              className="cfm-btn-primary w-full text-sm"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              New Transaction
            </button>

            <nav aria-label="Mobile workspace">
              {renderNavLinks(closeMobileMenu)}
            </nav>
          </div>

          <form action="/api/auth/logout" method="POST">
            <button
              type="submit"
              className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              Sign out
            </button>
          </form>
        </div>
      </dialog>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="no-print sticky top-0 z-20 h-16 backdrop-blur-md bg-[var(--bg-canvas)]/85 border-b border-[var(--border-subtle)] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={openMobileMenu}
              aria-label="Open navigation menu"
              className="lg:hidden cfm-btn-secondary !px-2.5 !py-2"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
            <p className="text-sm text-[var(--text-muted)]">
              Workspace ·{" "}
              <strong className="text-[var(--text-main)]">
                {profile.displayName}
              </strong>
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setQuickTxOpen(true)}
              className="cfm-btn-primary text-xs sm:text-sm !py-2 !px-3.5 lg:hidden"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              Add
            </button>
            <ThemeToggle />
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      <TransactionDialog
        open={quickTxOpen}
        onClose={() => setQuickTxOpen(false)}
        categories={categories}
        currency={profile.preferredCurrency}
      />
    </div>
  );
}
