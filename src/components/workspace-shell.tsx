"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "motion/react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Boxes,
  Building2,
  ChevronDown,
  ClipboardList,
  HeartHandshake,
  LayoutDashboard,
  LogOut,
  Map,
  Menu,
  Moon,
  PackageCheck,
  Settings2,
  Shield,
  Sun,
  Users,
  X,
  House,
  Bell,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";

import { apiBaseUrl } from "@/lib/api";
import { useAuth, type UserRole } from "@/lib/auth-context";
import { formatLabel, titleInitials } from "@/lib/format";

const navigation = [
  { label: "Overview", href: "/dashboard", icon: LayoutDashboard, roles: null },
  { label: "Incidents", href: "/incidents", icon: AlertTriangle, roles: null },
  {
    label: "Requests",
    href: "/requests",
    icon: ClipboardList,
    roles: [
      "system_admin",
      "emergency_coordinator",
      "relief_organization",
      "citizen",
    ] as UserRole[],
  },
  {
    label: "Resources",
    href: "/resources",
    icon: Boxes,
    roles: ["system_admin", "emergency_coordinator", "relief_organization"] as UserRole[],
  },
  {
    label: "Allocations",
    href: "/allocations",
    icon: PackageCheck,
    roles: ["system_admin", "emergency_coordinator", "relief_organization"] as UserRole[],
  },
  {
    label: "Shelters",
    href: "/shelters",
    icon: House,
    roles: ["system_admin", "emergency_coordinator", "shelter_manager"] as UserRole[],
  },
  {
    label: "Volunteers",
    href: "/volunteers",
    icon: HeartHandshake,
    roles: ["system_admin", "emergency_coordinator", "volunteer"] as UserRole[],
  },
  {
    label: "Teams",
    href: "/teams",
    icon: Users,
    roles: ["system_admin", "emergency_coordinator", "volunteer"] as UserRole[],
  },
  {
    label: "Tasks",
    href: "/tasks",
    icon: ClipboardList,
    roles: ["system_admin", "emergency_coordinator", "volunteer"] as UserRole[],
  },
  {
    label: "Verify delivery",
    href: "/verify-delivery",
    icon: Shield,
    roles: ["system_admin", "emergency_coordinator", "citizen"] as UserRole[],
  },
  { label: "Operations map", href: "/map", icon: Map, roles: null },
  {
    label: "Analytics & reports",
    href: "/reports",
    icon: BarChart3,
    roles: ["system_admin", "emergency_coordinator"] as UserRole[],
  },
  {
    label: "Notifications",
    href: "/notifications",
    icon: Bell,
    roles: null,
  },
  {
    label: "Activity log",
    href: "/activity",
    icon: Activity,
    roles: ["system_admin", "emergency_coordinator"] as UserRole[],
  },
  {
    label: "Organizations",
    href: "/organizations",
    icon: Building2,
    roles: ["system_admin"] as UserRole[],
  },
  {
    label: "User management",
    href: "/users",
    icon: Shield,
    roles: ["system_admin"] as UserRole[],
  },
  {
    label: "Platform settings",
    href: "/settings",
    icon: Settings2,
    roles: ["system_admin"] as UserRole[],
  },
];

const themeEvent = "reliefgrid-theme-change";

function subscribeTheme(onStoreChange: () => void): () => void {
  window.addEventListener("storage", onStoreChange);
  window.addEventListener(themeEvent, onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener(themeEvent, onStoreChange);
  };
}

function getThemeSnapshot(): boolean {
  return window.localStorage.getItem("reliefgrid-theme") === "dark";
}

function getServerThemeSnapshot(): boolean {
  return false;
}

export function WorkspaceShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, token, isLoading, signOut } = useAuth();
  const queryClient = useQueryClient();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [streamState, setStreamState] = useState<
    "connecting" | "connected" | "reconnecting"
  >("connecting");
  const darkMode = useSyncExternalStore(
    subscribeTheme,
    getThemeSnapshot,
    getServerThemeSnapshot,
  );

  const items = useMemo(
    () =>
      navigation.filter(
        (item) => item.roles === null || (user && item.roles.includes(user.role)),
      ),
    [user],
  );
  const currentPage =
    items.find((item) => pathname === item.href || pathname.startsWith(`${item.href}/`))
      ?.label ?? "ReliefGrid";

  useEffect(() => {
    if (!isLoading && !user) router.replace("/login");
  }, [isLoading, user, router]);

  useEffect(() => {
    if (!token) return;

    let stopped = false;
    let controller: AbortController | undefined;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let retryDelay = 1000;

    async function connect() {
      while (!stopped) {
        controller = new AbortController();
        try {
          const response = await fetch(`${apiBaseUrl}/api/notifications/stream`, {
            headers: { Authorization: `Bearer ${token}` },
            cache: "no-store",
            signal: controller.signal,
          });
          if (!response.ok || !response.body) {
            throw new Error("The live updates stream is unavailable.");
          }

          const reader = response.body.getReader();
          const decoder = new TextDecoder();
          let buffer = "";
          while (!stopped) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const frames = buffer.split(/\r?\n\r?\n/);
            buffer = frames.pop() ?? "";
            for (const frame of frames) {
              const event = frame.match(/^event:\s*(.+)$/m)?.[1]?.trim();
              if (event === "connected") {
                retryDelay = 1000;
                setStreamState("connected");
              } else if (
                event === "operations_changed" ||
                event === "notifications"
              ) {
                void queryClient.invalidateQueries();
              } else if (event === "error") {
                setStreamState("reconnecting");
              }
            }
          }
        } catch {
          if (stopped) break;
        }

        if (!stopped) {
          setStreamState("reconnecting");
          await new Promise<void>((resolve) => {
            retryTimer = setTimeout(resolve, retryDelay);
          });
          retryDelay = Math.min(retryDelay * 2, 30_000);
        }
      }
    }

    void connect();
    return () => {
      stopped = true;
      controller?.abort();
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, [queryClient, token]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
  }, [darkMode]);

  function toggleTheme() {
    const next = !darkMode;
    window.localStorage.setItem("reliefgrid-theme", next ? "dark" : "light");
    window.dispatchEvent(new Event(themeEvent));
  }

  async function handleSignOut() {
    try {
      await signOut();
      toast.success("You have signed out.");
      router.replace("/login");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not sign out.");
    }
  }

  if (isLoading || !user) {
    return (
      <div className="grid min-h-screen place-items-center bg-slate-50 dark:bg-slate-950">
        <div className="flex items-center gap-3 text-sm font-medium text-slate-600 dark:text-slate-300">
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-700 border-t-transparent" />
          Loading your secure workspace…
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f4f7f6] text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {mobileOpen && (
        <button
          aria-label="Close navigation"
          className="fixed inset-0 z-40 bg-slate-950/40 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[278px] flex-col border-r border-slate-200 bg-white transition-transform dark:border-slate-800 dark:bg-slate-900 lg:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-[76px] items-center justify-between border-b border-slate-100 px-5 dark:border-slate-800">
          <Link href="/dashboard" className="flex items-center gap-3" onClick={() => setMobileOpen(false)}>
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#153b38] text-emerald-300">
              <HeartHandshake size={22} />
            </span>
            <span>
              <span className="block text-base font-bold tracking-tight">ReliefGrid</span>
              <span className="block text-[10px] font-semibold uppercase tracking-[0.15em] text-slate-400">
                Response network
              </span>
            </span>
          </Link>
          <button
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation"
            className="grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 lg:hidden"
          >
            <X size={18} />
          </button>
        </div>

        <div className="border-b border-slate-100 px-4 py-4 dark:border-slate-800">
          <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-emerald-100 text-sm font-bold text-emerald-900 dark:bg-emerald-900 dark:text-emerald-100">
              {titleInitials(user.name || user.email)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
                {user.name || user.email}
              </span>
              <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                {formatLabel(user.role)}
              </span>
            </span>
            <ChevronDown size={15} className="text-slate-400" />
          </div>
        </div>

        <nav aria-label="Main navigation" className="flex-1 space-y-1 overflow-y-auto px-3 py-5">
          <p className="px-3 pb-2 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
            Workspace
          </p>
          {items.slice(0, 9).map(({ label, href, icon: Icon }) => {
            const active = pathname === href || pathname.startsWith(`${href}/`);
            return (
              <Link
                key={href}
                href={href}
                onClick={() => setMobileOpen(false)}
                className={`relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  active
                    ? "bg-emerald-50 text-emerald-900 dark:bg-emerald-950/70 dark:text-emerald-200"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-slate-800"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="active-nav"
                    className="absolute inset-y-2 left-0 w-1 rounded-full bg-emerald-700"
                  />
                )}
                <Icon size={18} strokeWidth={active ? 2.2 : 1.8} />
                <span>{label}</span>
              </Link>
            );
          })}

          {items.length > 9 && (
            <>
              <p className="px-3 pb-2 pt-6 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
                Management
              </p>
              {items.slice(9).map(({ label, href, icon: Icon }) => {
                const active = pathname === href || pathname.startsWith(`${href}/`);
                return (
                  <Link
                    key={href}
                    href={href}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                      active
                        ? "bg-emerald-50 text-emerald-900 dark:bg-emerald-950/70 dark:text-emerald-200"
                        : "text-slate-600 hover:bg-slate-50 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-slate-800"
                    }`}
                  >
                    <Icon size={18} />
                    <span>{label}</span>
                  </Link>
                );
              })}
            </>
          )}
        </nav>

        <div className="border-t border-slate-100 p-3 dark:border-slate-800">
          <Link
            href="/profile"
            onClick={() => setMobileOpen(false)}
            className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <UserRound size={18} />
            Profile settings
          </Link>
          <button
            onClick={toggleTheme}
            className="mt-1 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            {darkMode ? <Sun size={18} /> : <Moon size={18} />}
            {darkMode ? "Light appearance" : "Dark appearance"}
          </button>
          <button
            onClick={handleSignOut}
            className="mt-1 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-rose-700 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-950/40"
          >
            <LogOut size={18} />
            Sign out
          </button>
        </div>
      </aside>

      <div className="min-h-screen lg:pl-[278px]">
        <header className="sticky top-0 z-30 flex h-[68px] items-center justify-between border-b border-slate-200/80 bg-white/90 px-4 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90 sm:px-7">
          <div className="flex min-w-0 items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-200 lg:hidden"
            >
              <Menu size={19} />
            </button>
            <div className="min-w-0">
              <p className="hidden text-[11px] font-medium text-slate-400 sm:block">
                ReliefGrid / Operations
              </p>
              <h1 className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100 sm:text-base">
                {currentPage}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-4">
            <span className={`hidden rounded-full px-3 py-1.5 text-xs font-semibold md:inline-flex ${
              streamState === "connected"
                ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
                : "bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-200"
            }`}>
              <span className={`mr-2 mt-1 h-1.5 w-1.5 rounded-full ${
                streamState === "connected" ? "bg-emerald-500" : "bg-amber-500"
              }`} />
              {streamState === "connected"
                ? "Live updates connected"
                : streamState === "connecting"
                  ? "Connecting live updates…"
                  : "Reconnecting live updates"}
            </span>
            <div className="hidden text-right sm:block">
              <p className="max-w-48 truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                {user.email}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {formatLabel(user.role)}
              </p>
            </div>
            <span className="grid h-9 w-9 place-items-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-900 dark:bg-emerald-900 dark:text-emerald-100">
              {titleInitials(user.name || user.email)}
            </span>
          </div>
        </header>

        <motion.main
          key={pathname}
          initial={{ opacity: 0, y: 7 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18 }}
          className="mx-auto w-full max-w-[1600px] p-4 sm:p-7 xl:p-9"
        >
          {children}
        </motion.main>
      </div>
    </div>
  );
}
