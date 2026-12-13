"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Home,
  PieChart,
  CreditCard,
  ArrowLeftRight,
  UserRound,
  LogOut,
  Menu,
  X,
  Sparkles,
  Search,
  Bell,
} from "lucide-react";
import type { CategoryDTO, UserWorkspaceProfile } from "@/lib/finance/queries";
import { CashBotWidget } from "./CashBotWidget";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Home", icon: Home },
  { href: "/reports", label: "Analysis", icon: PieChart },
  { href: "/budgets", label: "Cards", icon: CreditCard },
  { href: "/transactions", label: "Transfers", icon: ArrowLeftRight },
  { href: "/settings", label: "Profile", icon: UserRound },
] as const;

function greetingForHour(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "CF";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
}

export function AppShell({
  profile,
  children,
}: {
  profile: UserWorkspaceProfile;
  categories: CategoryDTO[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const mobileDrawerRef = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const [isNavigating, startNav] = useTransition();

  const greeting = useMemo(() => greetingForHour(new Date().getHours()), []);
  const firstName = profile.displayName.split(/\s+/)[0] || profile.displayName;
  const isAdvisor = pathname.startsWith("/advisor");

  useEffect(() => {
    setPendingHref(null);
  }, [pathname]);

  useEffect(() => {
    for (const item of NAV_ITEMS) {
      router.prefetch(item.href);
    }
    router.prefetch("/advisor");
  }, [router]);

  const openMobileMenu = () => mobileDrawerRef.current?.showModal();
  const closeMobileMenu = () => mobileDrawerRef.current?.close();

  const go = (href: string, onDone?: () => void) => {
    if (href === pathname) {
      onDone?.();
      return;
    }
    setPendingHref(href);
    onDone?.();
    startNav(() => {
      router.push(href);
    });
  };

  const onSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    go(q ? `/transactions?q=${encodeURIComponent(q)}` : "/transactions");
  };

  const isActive = (href: string) => {
    const current = pendingHref || pathname;
    return current === href || current.startsWith(`${href}/`);
  };

  const nav = (onNavigate?: () => void) => (
    <ul className="space-y-1" role="list">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = isActive(item.href);
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              prefetch
              aria-current={active ? "page" : undefined}
              onClick={(e) => {
                e.preventDefault();
                go(item.href, onNavigate);
              }}
              className="cfm-nav-link"
            >
              <Icon className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );

  return (
    <div className="min-h-dvh bg-[var(--bg-canvas)] lg:grid lg:grid-cols-[15rem_1fr] xl:grid-cols-[16rem_1fr]">
      {(isNavigating || pendingHref) && (
        <div
          className="cfm-nav-progress"
          role="progressbar"
          aria-label="Loading page"
        />
      )}

      <aside className="no-print hidden lg:flex flex-col bg-[var(--sidebar-bg)] m-3 mr-0 rounded-[1.75rem] p-5 justify-between sticky top-3 h-[calc(100dvh-1.5rem)]">
        <div className="space-y-9">
          <Link
            href="/dashboard"
            prefetch
            onClick={(e) => {
              e.preventDefault();
              go("/dashboard");
            }}
            className="flex items-center gap-3 px-1"
          >
            <span className="w-9 h-9 rounded-full bg-[var(--accent-red)] text-white grid place-items-center text-[13px] font-extrabold tracking-tight">
              CF
            </span>
            <span className="text-white text-[1.2rem] font-extrabold tracking-tight">
              CashFlow
            </span>
          </Link>
          <nav aria-label="Workspace">{nav()}</nav>
        </div>

        <div className="space-y-3">
          <Link
            href="/advisor"
            prefetch
            onClick={(e) => {
              e.preventDefault();
              go("/advisor");
            }}
            className="flex items-center gap-3 rounded-2xl bg-white/[0.06] p-3.5 hover:bg-white/[0.09] transition-colors"
          >
            <span className="w-10 h-10 rounded-xl bg-[var(--accent-yellow)] text-[#171717] grid place-items-center shrink-0">
              <Sparkles className="w-5 h-5" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block text-white text-sm font-semibold leading-tight">
                Ask advisor
              </span>
              <span className="block text-white/45 text-xs mt-0.5">
                Money questions, grounded
              </span>
            </span>
          </Link>

          <form action="/api/auth/logout" method="POST">
            <button
              type="submit"
              className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-full text-sm text-white/45 hover:text-white/90 hover:bg-white/[0.06] cursor-pointer transition-colors"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              Sign out
            </button>
          </form>
        </div>
      </aside>

      <dialog
        ref={mobileDrawerRef}
        aria-label="Navigation"
        className="!m-0 !max-w-[17.5rem] !h-dvh !max-h-dvh !rounded-none !rounded-r-3xl !bg-[var(--sidebar-bg)] !border-0 !text-white"
      >
        <div className="h-full flex flex-col justify-between p-5">
          <div className="space-y-7">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2.5 font-extrabold text-lg">
                <span className="w-8 h-8 rounded-full bg-[var(--accent-red)] grid place-items-center text-sm">
                  CF
                </span>
                CashFlow
              </span>
              <button
                type="button"
                onClick={closeMobileMenu}
                aria-label="Close menu"
                className="p-2 rounded-full hover:bg-white/10"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            <nav aria-label="Mobile workspace">{nav(closeMobileMenu)}</nav>
            <Link
              href="/advisor"
              prefetch
              onClick={(e) => {
                e.preventDefault();
                go("/advisor", closeMobileMenu);
              }}
              className="flex items-center gap-3 rounded-2xl bg-white/[0.06] p-3.5"
            >
              <span className="w-9 h-9 rounded-xl bg-[var(--accent-yellow)] text-[#171717] grid place-items-center">
                <Sparkles className="w-4 h-4" aria-hidden="true" />
              </span>
              <span className="text-sm font-semibold">Ask advisor</span>
            </Link>
          </div>
          <form action="/api/auth/logout" method="POST">
            <button
              type="submit"
              className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-full text-sm text-white/55"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              Sign out
            </button>
          </form>
        </div>
      </dialog>

      <div className="min-w-0 flex flex-col min-h-0">
        <header
          className={`no-print sticky top-0 z-20 px-4 sm:px-6 xl:px-8 bg-[var(--bg-canvas)]/85 backdrop-blur-md ${
            isAdvisor ? "pt-3 pb-1" : "pt-5 pb-2"
          }`}
        >
          <div className="flex items-center justify-between gap-4 max-w-[1180px]">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={openMobileMenu}
                aria-label="Open menu"
                className="lg:hidden cfm-icon-btn"
              >
                <Menu className="w-5 h-5" aria-hidden="true" />
              </button>
              <h1 className="text-[1.35rem] sm:text-[1.65rem] font-extrabold tracking-tight truncate">
                {isAdvisor ? "Advisor" : `${greeting}, ${firstName}`}
              </h1>
            </div>

            <div className="flex items-center gap-2 sm:gap-2.5">
              <form
                onSubmit={onSearch}
                className="hidden md:flex items-center relative"
              >
                <Search
                  className="absolute left-3.5 w-4 h-4 text-[var(--text-soft)] pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search"
                  aria-label="Search transactions"
                  className="cfm-input !rounded-full !pl-10 !pr-4 !py-2.5 w-52 lg:w-60 text-sm !bg-[var(--bg-surface)]"
                />
              </form>

              <button
                type="button"
                className="cfm-icon-btn"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" aria-hidden="true" />
              </button>

              <Link
                href="/settings"
                prefetch
                onClick={(e) => {
                  e.preventDefault();
                  go("/settings");
                }}
                className="w-[42px] h-[42px] rounded-full bg-[var(--sidebar-bg)] text-white grid place-items-center text-[11px] font-bold shrink-0"
                aria-label="Profile"
              >
                {initials(profile.displayName)}
              </Link>
            </div>
          </div>
        </header>

        <main
          className={`flex-1 w-full transition-opacity duration-150 ${
            isAdvisor
              ? "px-4 sm:px-6 xl:px-8 pb-8 pt-3 max-w-[1180px]"
              : "px-4 sm:px-6 xl:px-8 pb-8 pt-3 max-w-[1180px]"
          } ${isNavigating ? "opacity-60" : "opacity-100"}`}
        >
          {children}
        </main>
      </div>

      <CashBotWidget profile={profile} />
    </div>
  );
}
