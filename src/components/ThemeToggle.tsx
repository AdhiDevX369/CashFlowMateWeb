"use client";

import { useEffect, useState } from "react";
import { Moon, Sun, Monitor } from "lucide-react";

type SchemeSetting = "light dark" | "light" | "dark";

function getSystemScheme(): "light" | "dark" {
  if (typeof window === "undefined") return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function applyMetaScheme(scheme: SchemeSetting) {
  if (typeof document === "undefined") return;
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.setAttribute("content", scheme);
  }
}

export function ThemeToggle({
  variant = "compact",
}: {
  variant?: "compact" | "segmented";
}) {
  const [stored, setStored] = useState<SchemeSetting>("light dark");
  const [systemScheme, setSystemScheme] = useState<"light" | "dark">("light");

  useEffect(() => {
    try {
      const val = localStorage.getItem("color-scheme");
      if (val === "light" || val === "dark") {
        setStored(val);
        applyMetaScheme(val);
      }
    } catch {
      // Ignore blocked storage
    }

    setSystemScheme(getSystemScheme());
    const mql = window.matchMedia("(prefers-color-scheme: dark)");
    const onSystemChange = (e: MediaQueryListEvent) => {
      setSystemScheme(e.matches ? "dark" : "light");
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === "color-scheme") {
        const next: SchemeSetting =
          e.newValue === "light" || e.newValue === "dark"
            ? e.newValue
            : "light dark";
        setStored(next);
        applyMetaScheme(next);
      }
    };

    mql.addEventListener("change", onSystemChange);
    window.addEventListener("storage", onStorage);
    return () => {
      mql.removeEventListener("change", onSystemChange);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const renderedScheme = stored === "light dark" ? systemScheme : stored;

  // Modern Web Guidance dark-mode-toggle two-state divergence rule
  const handleCompactToggle = () => {
    const target: "light" | "dark" =
      renderedScheme === "dark" ? "light" : "dark";
    const currentSys = getSystemScheme();

    try {
      if (target === currentSys) {
        localStorage.removeItem("color-scheme");
        setStored("light dark");
        applyMetaScheme("light dark");
      } else {
        localStorage.setItem("color-scheme", target);
        setStored(target);
        applyMetaScheme(target);
      }
    } catch {
      setStored(target);
      applyMetaScheme(target);
    }
  };

  const handleExplicitSelect = (choice: SchemeSetting) => {
    try {
      if (choice === "light dark") {
        localStorage.removeItem("color-scheme");
      } else {
        localStorage.setItem("color-scheme", choice);
      }
    } catch {
      // Ignore blocked storage
    }
    setStored(choice);
    applyMetaScheme(choice);
  };

  if (variant === "segmented") {
    return (
      <div
        role="group"
        aria-label="Color theme preference"
        className="inline-flex rounded-lg p-1 border border-[var(--border-subtle)] bg-[var(--bg-muted)] gap-1"
      >
        {(
          [
            {
              key: "light dark",
              label: `System (${systemScheme})`,
              icon: Monitor,
            },
            { key: "light", label: "Light", icon: Sun },
            { key: "dark", label: "Dark", icon: Moon },
          ] as const
        ).map((opt) => {
          const Icon = opt.icon;
          const active = stored === opt.key;
          return (
            <button
              key={opt.key}
              type="button"
              aria-pressed={active}
              onClick={() => handleExplicitSelect(opt.key)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition ${
                active
                  ? "bg-[var(--accent-red)] text-white shadow-xs"
                  : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
              }`}
            >
              <Icon className="w-4 h-4" aria-hidden="true" />
              {opt.label}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={handleCompactToggle}
      aria-label={
        renderedScheme === "dark"
          ? "Switch to light theme"
          : "Switch to dark theme"
      }
      className="cfm-btn-secondary !px-2.5 !py-2"
    >
      {renderedScheme === "dark" ? (
        <Sun className="w-4 h-4 text-amber-400" aria-hidden="true" />
      ) : (
        <Moon className="w-4 h-4 text-[var(--text-main)]" aria-hidden="true" />
      )}
      <span className="visually-hidden">
        {renderedScheme === "dark"
          ? "Switch to light theme"
          : "Switch to dark theme"}
      </span>
    </button>
  );
}
