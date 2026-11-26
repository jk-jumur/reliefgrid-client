"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Activity, FileSpreadsheet, FileText, RefreshCw, TrendingUp } from "lucide-react";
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

import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/ui";
import { apiBaseUrl, apiFetch, type ApiEnvelope } from "@/lib/api";
import { formatNumber } from "@/lib/format";
import { useAuth } from "@/lib/auth-context";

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

interface DemandForecast {
  generatedAt: string;
  lookbackDays: number;
  horizonDays: number;
  forecastMethod: string;
  totalProjectedRequests: number;
  byCategory: Array<{
    requestType: string;
    historyDays: number;
    averageDailyRequests: number;
    trendPerDay: number;
    projectedRequests: number;
    daysWithDemand: number;
  }>;
}

const chartColors = ["#0f766e", "#0ea5e9", "#f59e0b", "#f97316", "#e11d48", "#8b5cf6"];

function MetricCard({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <article className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</p>
      <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">{value}</p>
      <p className="mt-1 text-xs text-slate-400">{note}</p>
    </article>
  );
}

export default function ReportsPage() {
  const { token } = useAuth();
  const [days, setDays] = useState(30);
  const [lookbackDays, setLookbackDays] = useState(30);
  const [horizonDays, setHorizonDays] = useState(7);
  const overviewQuery = useQuery({
    queryKey: ["analytics-overview", token, days],
    queryFn: () =>
      apiFetch<ApiEnvelope<AnalyticsOverview>>(`/analytics/overview?days=${days}`, token!),
    enabled: Boolean(token),
  });
  const forecastQuery = useQuery({
    queryKey: ["demand-forecast", token, lookbackDays, horizonDays],
    queryFn: () =>
      apiFetch<ApiEnvelope<DemandForecast>>(
        `/analytics/demand-forecast?lookbackDays=${lookbackDays}&horizonDays=${horizonDays}`,
        token!,
      ),
    enabled: Boolean(token),
  });

  async function downloadFile(path: string, fallbackName: string) {
    try {
      const response = await fetch(`${apiBaseUrl}/api${path}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      if (!response.ok) {
        let message = response.statusText || "The report could not be downloaded.";
        try {
          const payload: unknown = await response.json();
          if (typeof payload === "object" && payload !== null && "message" in payload && typeof payload.message === "string") {
            message = payload.message;
          }
        } catch {
          // Keep the HTTP status message if the server response is not JSON.
        }
        throw new Error(message);
      }
      const blob = await response.blob();
      const disposition = response.headers.get("content-disposition");
      const filename = disposition?.match(/filename="?([^";]+)"?/i)?.[1] || fallbackName;
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.append(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast.success(`${filename} downloaded.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The report could not be downloaded.");
    }
  }

  const overview = overviewQuery.data?.data;
  const forecast = forecastQuery.data?.data;
  const summary = overview?.summary;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Live operational intelligence"
        title="Analytics & reports"
        description="Decision-support metrics and exportable reports generated from persisted operational records."
        action={
          <button type="button" onClick={() => { void overviewQuery.refetch(); void forecastQuery.refetch(); }} disabled={overviewQuery.isFetching || forecastQuery.isFetching} className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
            <RefreshCw size={15} className={overviewQuery.isFetching || forecastQuery.isFetching ? "animate-spin" : ""} />
            Refresh analytics
          </button>
        }
      />

      <section className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:flex-row sm:items-end sm:justify-between dark:border-slate-800 dark:bg-slate-900">
        <label className="max-w-xs text-xs font-medium text-slate-600 dark:text-slate-300">
          Analytics window
          <select value={days} onChange={(event) => setDays(Number(event.target.value))} className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950">
            {[7, 30, 90, 180, 365].map((value) => <option key={value} value={value}>{value} days</option>)}
          </select>
        </label>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => void downloadFile(`/exports/emergency-report.pdf?days=${days}`, "reliefgrid-emergency-report.pdf")} className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
            <FileText size={16} />
            Download PDF report
          </button>
          {[
            ["incidents", "Incidents"],
            ["emergency-requests", "Requests"],
            ["resources", "Resources"],
            ["volunteers", "Volunteers"],
          ].map(([dataset, label]) => (
            <button key={dataset} onClick={() => void downloadFile(`/exports/${dataset}?format=csv&limit=5000`, `${dataset}.csv`)} className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#153b38] px-3 text-xs font-semibold text-white hover:bg-[#1c504b]">
              <FileSpreadsheet size={15} />
              {label} CSV
            </button>
          ))}
        </div>
      </section>

      {overviewQuery.isPending ? (
        <LoadingState label="Calculating live analytics…" />
      ) : overviewQuery.error ? (
        <ErrorState message={overviewQuery.error.message} onRetry={() => void overviewQuery.refetch()} />
      ) : summary ? (
        <>
          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <MetricCard label="Active incidents" value={formatNumber(summary.activeIncidents)} note="Unresolved operational records" />
            <MetricCard label="People affected" value={formatNumber(summary.totalAffectedPeople)} note="Across active incidents" />
            <MetricCard label="Pending requests" value={formatNumber(summary.pendingRequests)} note="Awaiting review" />
            <MetricCard label="Available resources" value={formatNumber(summary.availableResourceUnits)} note="Current inventory units" />
            <MetricCard label="Response time" value={summary.averageResponseTimeMinutes === null ? "—" : `${formatNumber(summary.averageResponseTimeMinutes)} min`} note="Average time to response start" />
          </section>

          <section className="grid gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(300px,0.8fr)]">
            <article className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-5">
                <h2 className="font-semibold text-slate-900 dark:text-white">Daily emergency requests</h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Recorded submissions in the selected {days}-day period</p>
              </div>
              {overview.emergencyRequestTrends.length === 0 ? (
                <EmptyState title="No request trend data" description="Daily submissions will appear when requests have been recorded." />
              ) : (
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={overview.emergencyRequestTrends} margin={{ top: 8, right: 12, bottom: 0, left: -20 }}>
                      <defs>
                        <linearGradient id="requestTrendFill" x1="0" x2="0" y1="0" y2="1">
                          <stop offset="0%" stopColor="#0f766e" stopOpacity={0.25} />
                          <stop offset="95%" stopColor="#0f766e" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid stroke="#e2e8f0" strokeDasharray="4 4" vertical={false} />
                      <XAxis dataKey="date" tick={{ fontSize: 10 }} tickFormatter={(value: string) => value.slice(5)} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                      <Tooltip />
                      <Area type="monotone" dataKey="count" name="Requests" stroke="#0f766e" fill="url(#requestTrendFill)" strokeWidth={2} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </article>

            <article className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-2">
                <h2 className="font-semibold text-slate-900 dark:text-white">Incident categories</h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Active incident distribution</p>
              </div>
              {overview.incidentCategories.length === 0 ? (
                <EmptyState title="No active incidents" description="Category distribution appears as incident reports are recorded." />
              ) : (
                <>
                  <div className="h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={overview.incidentCategories} dataKey="count" nameKey="category" innerRadius={55} outerRadius={85} paddingAngle={3}>
                          {overview.incidentCategories.map((entry, index) => <Cell key={entry.category} fill={chartColors[index % chartColors.length]} />)}
                        </Pie>
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <ul className="space-y-2">
                    {overview.incidentCategories.map((entry, index) => (
                      <li key={entry.category} className="flex items-center justify-between gap-3 text-xs">
                        <span className="flex min-w-0 items-center gap-2 text-slate-600 dark:text-slate-300">
                          <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: chartColors[index % chartColors.length] }} />
                          <span className="truncate capitalize">{entry.category.replaceAll("_", " ")}</span>
                        </span>
                        <strong className="text-slate-900 dark:text-white">{formatNumber(entry.count)}</strong>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </article>
          </section>

          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard label="Active shelters" value={formatNumber(summary.activeShelters)} note="Active or full sites" />
            <MetricCard label="Available volunteers" value={formatNumber(summary.availableVolunteers)} note="Ready for assignments" />
            <MetricCard label="Assigned volunteers" value={formatNumber(summary.assignedVolunteers)} note="Currently deployed" />
            <MetricCard label="Resources distributed" value={formatNumber(summary.resourcesDistributed)} note="Recorded distribution units" />
          </section>
        </>
      ) : null}

      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <div className="flex items-center gap-2">
              <TrendingUp size={18} className="text-emerald-700 dark:text-emerald-300" />
              <h2 className="font-semibold text-slate-900 dark:text-white">Emergency demand forecast</h2>
            </div>
            <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
              Trend-based planning estimate from persisted requests; not a guarantee of future need.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Lookback
              <select value={lookbackDays} onChange={(event) => setLookbackDays(Number(event.target.value))} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm dark:border-slate-700 dark:bg-slate-950">
                {[7, 14, 30, 60, 90, 180, 365].map((value) => <option key={value} value={value}>{value} days</option>)}
              </select>
            </label>
            <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Forecast horizon
              <select value={horizonDays} onChange={(event) => setHorizonDays(Number(event.target.value))} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm dark:border-slate-700 dark:bg-slate-950">
                {[1, 3, 7, 14, 30].map((value) => <option key={value} value={value}>{value} days</option>)}
              </select>
            </label>
          </div>
        </div>
        {forecastQuery.isPending ? (
          <div className="mt-4"><LoadingState label="Estimating request demand…" /></div>
        ) : forecastQuery.error ? (
          <div className="mt-4"><ErrorState message={forecastQuery.error.message} onRetry={() => void forecastQuery.refetch()} /></div>
        ) : forecast ? (
          <>
            <div className="mt-5 flex flex-wrap items-center gap-3 rounded-xl bg-emerald-50 p-4 dark:bg-emerald-950/40">
              <Activity size={18} className="text-emerald-800 dark:text-emerald-300" />
              <p className="text-sm text-emerald-950 dark:text-emerald-100">
                Projected requests over the next <strong>{forecast.horizonDays} days</strong>:{" "}
                <strong>{formatNumber(forecast.totalProjectedRequests)}</strong>
              </p>
              <span className="text-xs text-emerald-800/70 dark:text-emerald-300/70">{forecast.forecastMethod.replaceAll("_", " ")}</span>
            </div>
            {forecast.byCategory.length === 0 ? (
              <EmptyState title="No forecast categories" description="There is no category forecast data for the selected window." />
            ) : (
              <>
                <div className="mt-4 space-y-3 sm:hidden">
                  {forecast.byCategory.map((row) => (
                    <article
                      key={row.requestType}
                      className="rounded-xl border border-slate-200 p-4 dark:border-slate-700"
                    >
                      <h3 className="font-semibold capitalize text-slate-900 dark:text-white">
                        {row.requestType.replaceAll("_", " ")}
                      </h3>
                      <dl className="mt-3 grid grid-cols-2 gap-3 text-xs">
                        <div>
                          <dt className="text-slate-500">Daily average</dt>
                          <dd className="mt-1 font-medium text-slate-800 dark:text-slate-200">
                            {row.averageDailyRequests.toFixed(2)}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-slate-500">Trend</dt>
                          <dd className={`mt-1 font-medium ${row.trendPerDay >= 0 ? "text-emerald-700 dark:text-emerald-300" : "text-rose-700 dark:text-rose-300"}`}>
                            {row.trendPerDay >= 0 ? "+" : ""}
                            {row.trendPerDay.toFixed(2)} / day
                          </dd>
                        </div>
                        <div className="col-span-2">
                          <dt className="text-slate-500">Projected requests</dt>
                          <dd className="mt-1 font-semibold text-slate-900 dark:text-white">
                            {formatNumber(row.projectedRequests)}
                          </dd>
                        </div>
                      </dl>
                    </article>
                  ))}
                </div>
                <div className="mt-4 hidden overflow-x-auto sm:block">
                <table className="w-full min-w-[560px] text-left text-sm">
                  <thead className="text-xs uppercase tracking-wide text-slate-400">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Request category</th>
                      <th className="px-3 py-2 font-semibold">Daily average</th>
                      <th className="px-3 py-2 font-semibold">Trend</th>
                      <th className="px-3 py-2 font-semibold">Projected requests</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {forecast.byCategory.map((row) => (
                      <tr key={row.requestType}>
                        <td className="px-3 py-3 font-medium capitalize text-slate-800 dark:text-slate-100">{row.requestType.replaceAll("_", " ")}</td>
                        <td className="px-3 py-3 text-slate-600 dark:text-slate-300">{row.averageDailyRequests.toFixed(2)}</td>
                        <td className={`px-3 py-3 ${row.trendPerDay >= 0 ? "text-emerald-700 dark:text-emerald-300" : "text-rose-700 dark:text-rose-300"}`}>{row.trendPerDay >= 0 ? "+" : ""}{row.trendPerDay.toFixed(2)} / day</td>
                        <td className="px-3 py-3 font-semibold text-slate-900 dark:text-white">{formatNumber(row.projectedRequests)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              </>
            )}
          </>
        ) : null}
      </section>

      {overview?.generatedAt && (
        <p className="text-right text-[11px] text-slate-400">
          Analytics generated {new Date(overview.generatedAt).toLocaleString()}
        </p>
      )}
    </div>
  );
}
