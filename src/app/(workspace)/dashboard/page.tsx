"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Boxes,
  CalendarDays,
  Clock3,
  HeartHandshake,
  House,
  PackageCheck,
  RefreshCw,
  ShieldCheck,
  Users,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";

import { ApiError, apiFetch, type ApiEnvelope } from "@/lib/api";
import { formatDate, formatLabel, formatNumber } from "@/lib/format";
import { useAuth, type UserRole } from "@/lib/auth-context";

interface AnalyticsOverview {
  generatedAt: string;
  periodDays: number;
  summary: {
    activeIncidents: number;
    totalAffectedPeople: number;
    pendingRequests: number;
    availableResourceUnits: number;
    activeShelters: number;
    availableVolunteers: number;
    assignedVolunteers: number;
    unavailableVolunteers: number;
    resourcesDistributed: number;
    averageResponseTimeMinutes: number | null;
  };
  incidentCategories: Array<{ category: string; count: number }>;
  emergencyRequestTrends: Array<{ date: string; count: number }>;
}

const chartColors = ["#0f766e", "#f59e0b", "#6366f1", "#ef4444", "#06b6d4", "#84cc16"];

const roleActions: Record<
  UserRole,
  Array<{ title: string; description: string; href: string; icon: typeof Activity }>
> = {
  system_admin: [
    { title: "Review incidents", description: "Monitor and coordinate active incidents.", href: "/incidents", icon: AlertTriangle },
    { title: "Manage organizations", description: "Review partner access and status.", href: "/organizations", icon: ShieldCheck },
    { title: "Platform settings", description: "Configure operational safeguards.", href: "/settings", icon: Activity },
  ],
  emergency_coordinator: [
    { title: "Review incidents", description: "Verify reports and coordinate response.", href: "/incidents", icon: AlertTriangle },
    { title: "Review requests", description: "Prioritize needs and coordinate support.", href: "/requests", icon: Activity },
    { title: "Create a task", description: "Assign available response volunteers.", href: "/tasks", icon: Users },
  ],
  relief_organization: [
    { title: "Manage inventory", description: "Track your available relief resources.", href: "/resources", icon: Boxes },
    { title: "Track allocations", description: "Follow distribution progress and history.", href: "/allocations", icon: PackageCheck },
    { title: "Emergency requests", description: "Review requests assigned to your organization.", href: "/requests", icon: Activity },
  ],
  volunteer: [
    { title: "My assigned tasks", description: "Review task location and instructions.", href: "/tasks", icon: Users },
    { title: "My volunteer profile", description: "Keep skills and availability up to date.", href: "/volunteers", icon: HeartHandshake },
    { title: "Operations map", description: "View response activity relevant to you.", href: "/map", icon: House },
  ],
  shelter_manager: [
    { title: "My shelters", description: "Review capacity and current occupancy.", href: "/shelters", icon: House },
    { title: "Operations map", description: "View nearby response activity.", href: "/map", icon: Activity },
    { title: "Profile settings", description: "Review your account information.", href: "/profile", icon: ShieldCheck },
  ],
  citizen: [
    { title: "Report an incident", description: "Share a verified location and urgent details.", href: "/incidents", icon: AlertTriangle },
    { title: "Request assistance", description: "Submit a request for emergency support.", href: "/requests", icon: HeartHandshake },
    { title: "Track my requests", description: "Review your request status and history.", href: "/requests", icon: Activity },
  ],
};

function responseTimeLabel(minutes: number | null): string {
  if (minutes === null) return "No data";
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return remainingMinutes ? `${hours}h ${remainingMinutes}m` : `${hours}h`;
}

function ChartEmptyState({ text }: { text: string }) {
  return (
    <div className="flex h-64 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-6 text-center dark:border-slate-700 dark:bg-slate-800/60">
      <BarChart3 size={27} className="mb-3 text-slate-400" />
      <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">No records to chart yet</p>
      <p className="mt-1 max-w-xs text-xs leading-5 text-slate-500 dark:text-slate-400">{text}</p>
    </div>
  );
}

function DashboardLoading() {
  return (
    <div className="space-y-6" aria-label="Loading dashboard">
      <div className="h-24 animate-pulse rounded-2xl bg-white dark:bg-slate-900" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 8 }, (_, index) => (
          <div key={index} className="h-32 animate-pulse rounded-2xl bg-white dark:bg-slate-900" />
        ))}
      </div>
      <div className="grid gap-5 xl:grid-cols-5">
        <div className="h-80 animate-pulse rounded-2xl bg-white dark:bg-slate-900 xl:col-span-3" />
        <div className="h-80 animate-pulse rounded-2xl bg-white dark:bg-slate-900 xl:col-span-2" />
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const router = useRouter();
  const { user, token } = useAuth();
  const query = useQuery({
    queryKey: ["analytics-overview", token, 30],
    queryFn: () =>
      apiFetch<ApiEnvelope<AnalyticsOverview>>(
        "/analytics/overview?days=30",
        token!,
      ),
    enabled: Boolean(token),
    refetchInterval: 60_000,
    placeholderData: (previous) => previous,
  });

  useEffect(() => {
    if (!query.error) return;
    if (query.error instanceof ApiError && query.error.status === 401) {
      toast.error("Your session expired. Please sign in again.");
      router.replace("/login");
      return;
    }
    toast.error(
      query.error instanceof Error
        ? query.error.message
        : "Dashboard data could not be loaded.",
      { id: "overview-error" },
    );
  }, [query.error, router]);

  if (!user || !token) return <DashboardLoading />;

  const actions = roleActions[user.role];
  const analytics = query.data?.data;
  const summary = analytics?.summary;

  const cards = summary
    ? [
        { label: "Active incidents", value: formatNumber(summary.activeIncidents), detail: "Incidents requiring response", icon: AlertTriangle, color: "bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300" },
        { label: "People affected", value: formatNumber(summary.totalAffectedPeople), detail: "Across active incidents", icon: Users, color: "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300" },
        { label: "Pending requests", value: formatNumber(summary.pendingRequests), detail: "Awaiting review or action", icon: Activity, color: "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300" },
        { label: "Available resources", value: formatNumber(summary.availableResourceUnits), detail: "Units ready for allocation", icon: Boxes, color: "bg-cyan-50 text-cyan-700 dark:bg-cyan-950/50 dark:text-cyan-300" },
        { label: "Active shelters", value: formatNumber(summary.activeShelters), detail: "Open or currently full", icon: House, color: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300" },
        { label: "Available volunteers", value: formatNumber(summary.availableVolunteers), detail: `${formatNumber(summary.assignedVolunteers)} currently assigned`, icon: HeartHandshake, color: "bg-violet-50 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300" },
        { label: "Resources distributed", value: formatNumber(summary.resourcesDistributed), detail: "Units recorded as distributed", icon: PackageCheck, color: "bg-orange-50 text-orange-700 dark:bg-orange-950/50 dark:text-orange-300" },
        { label: "Average response time", value: responseTimeLabel(summary.averageResponseTimeMinutes), detail: "From incident report to response start", icon: Clock3, color: "bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300" },
      ]
    : [];

  const allSummaryValues = summary
    ? Object.values(summary).filter((value): value is number => typeof value === "number")
    : [];
  const emptyAnalytics =
    analytics &&
    allSummaryValues.every((value) => value === 0) &&
    analytics.incidentCategories.length === 0 &&
    analytics.emergencyRequestTrends.length === 0;

  return (
    <div className="space-y-7">
      <section className="flex flex-col justify-between gap-5 rounded-3xl bg-gradient-to-br from-[#153b38] via-[#174d48] to-[#0f766e] p-6 text-white shadow-lg shadow-emerald-950/10 sm:flex-row sm:items-end sm:p-8">
        <div>
          <p className="text-sm font-medium text-emerald-200">ReliefGrid operations</p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
            Welcome{user.name ? `, ${user.name.split(" ")[0]}` : " back"}
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-emerald-50/80">
            A live view of incident response, community needs, and operational capacity.
          </p>
        </div>
        {user && (
          <button
            onClick={() => void query.refetch()}
            disabled={query.isFetching}
            className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 text-sm font-semibold text-white transition hover:bg-white/15 disabled:opacity-60"
          >
            <RefreshCw size={16} className={query.isFetching ? "animate-spin" : ""} />
            Refresh data
          </button>
        )}
      </section>

      {query.isPending ? (
        <DashboardLoading />
      ) : query.error && !analytics ? (
        <section className="rounded-2xl border border-rose-200 bg-rose-50 p-6 dark:border-rose-900 dark:bg-rose-950/30">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 text-rose-700 dark:text-rose-300" size={20} />
            <div>
              <h3 className="font-semibold text-rose-900 dark:text-rose-200">Dashboard unavailable</h3>
              <p className="mt-1 text-sm text-rose-800 dark:text-rose-300">
                {query.error.message}. Check that the backend is running and try again.
              </p>
              <button
                onClick={() => void query.refetch()}
                className="mt-4 rounded-lg bg-rose-800 px-3 py-2 text-sm font-semibold text-white hover:bg-rose-900"
              >
                Try again
              </button>
            </div>
          </div>
        </section>
      ) : (
        <>
          {emptyAnalytics && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
              No operational records yet. Dashboard metrics will populate when incidents, requests, resources, and response activity are recorded.
            </div>
          )}

          {summary ? (
            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {cards.map(({ label, value, detail, icon: Icon, color }, index) => (
                <motion.article
                  key={label}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, delay: index * 0.035 }}
                  className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-500 dark:text-slate-400">{label}</p>
                      <p className="mt-3 truncate text-3xl font-semibold tracking-tight text-slate-950 dark:text-slate-50">{value}</p>
                    </div>
                    <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${color}`}>
                      <Icon size={19} />
                    </span>
                  </div>
                  <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">{detail}</p>
                </motion.article>
              ))}
            </section>
          ) : null}

          {analytics ? (
            <section className="grid gap-5 xl:grid-cols-5">
              <article className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6 xl:col-span-3">
                <div className="mb-5 flex items-start justify-between gap-4">
                  <div>
                    <h3 className="font-semibold text-slate-900 dark:text-slate-100">Emergency request trend</h3>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Submissions over the last {analytics.periodDays} days</p>
                  </div>
                  <span className="rounded-lg bg-emerald-50 p-2 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
                    <CalendarDays size={18} />
                  </span>
                </div>
                {analytics.emergencyRequestTrends.length === 0 ? (
                  <ChartEmptyState text="Request submissions will appear when requests are recorded." />
                ) : (
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={analytics.emergencyRequestTrends} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                        <defs>
                          <linearGradient id="requestTrendFill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#0f766e" stopOpacity={0.22} />
                            <stop offset="95%" stopColor="#0f766e" stopOpacity={0.01} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid stroke="#e8eeec" strokeDasharray="4 4" vertical={false} />
                        <XAxis
                          dataKey="date"
                          tickFormatter={(value: string) => formatDate(`${value}T00:00:00Z`, { month: "short", day: "numeric", timeZone: "UTC" })}
                          tickLine={false}
                          axisLine={false}
                          tick={{ fill: "#64748b", fontSize: 11 }}
                          minTickGap={24}
                        />
                        <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: "#64748b", fontSize: 11 }} />
                        <Tooltip
                          labelFormatter={(label) => formatDate(`${String(label)}T00:00:00Z`, { dateStyle: "medium", timeZone: "UTC" })}
                          contentStyle={{ borderRadius: 12, border: "1px solid #e2e8f0", boxShadow: "0 8px 24px rgba(15, 23, 42, .08)" }}
                        />
                        <Area type="monotone" dataKey="count" name="Requests" stroke="#0f766e" strokeWidth={2.5} fill="url(#requestTrendFill)" activeDot={{ r: 5 }} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </article>

              <article className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6 xl:col-span-2">
                <div className="mb-5">
                  <h3 className="font-semibold text-slate-900 dark:text-slate-100">Incident categories</h3>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Active incidents by type</p>
                </div>
                {analytics.incidentCategories.length === 0 ? (
                  <ChartEmptyState text="There are no active incidents to display by category." />
                ) : (
                  <>
                    <div className="h-56 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie data={analytics.incidentCategories} dataKey="count" nameKey="category" innerRadius={56} outerRadius={88} paddingAngle={3}>
                            {analytics.incidentCategories.map((entry, index) => (
                              <Cell key={entry.category} fill={chartColors[index % chartColors.length]} />
                            ))}
                          </Pie>
                          <Tooltip formatter={(value) => formatNumber(Number(value))} />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2">
                      {analytics.incidentCategories.map((entry, index) => (
                        <div key={entry.category} className="flex min-w-0 items-center gap-2">
                          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: chartColors[index % chartColors.length] }} />
                          <span className="truncate text-xs text-slate-600 dark:text-slate-300">{formatLabel(entry.category)}</span>
                          <span className="ml-auto text-xs font-semibold text-slate-800 dark:text-slate-100">{formatNumber(entry.count)}</span>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </article>
            </section>
          ) : null}

          <section>
            <div className="mb-4 flex items-end justify-between gap-4">
              <div>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Your workspace</h3>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Quick access to the tools available for your role.</p>
              </div>
              {analytics && (
                <p className="hidden text-xs text-slate-500 dark:text-slate-400 sm:block">
                  Updated {formatDate(analytics.generatedAt, { hour: "numeric", minute: "2-digit" })}
                </p>
              )}
            </div>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {actions.map(({ title, description, href, icon: Icon }, index) => (
                <motion.div key={href} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.05 }}>
                  <Link href={href} className="group flex h-full items-start gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-emerald-800">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-800 transition group-hover:bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-200">
                      <Icon size={20} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-3 font-semibold text-slate-900 dark:text-slate-100">
                        {title}
                        <ArrowRight size={16} className="shrink-0 text-slate-400 transition group-hover:translate-x-1 group-hover:text-emerald-700" />
                      </span>
                      <span className="mt-1 block text-sm leading-5 text-slate-500 dark:text-slate-400">{description}</span>
                    </span>
                  </Link>
                </motion.div>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
