"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Activity, RefreshCw } from "lucide-react";

import { EmptyState, ErrorState, LoadingState, PageHeader, Pagination, StatusBadge } from "@/components/ui";
import { apiFetch, type ApiEnvelope } from "@/lib/api";
import { formatDate, formatLabel } from "@/lib/format";
import { useAuth } from "@/lib/auth-context";

interface ActivityRecord {
  eventId: string;
  timestamp: string;
  action: string;
  actorId: string | null;
  entityType: string;
  entityId: string;
  details: unknown;
}

interface ActivityResult {
  items: ActivityRecord[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

const entityTypes = [
  "incident",
  "emergency_request",
  "resource",
  "allocation",
  "shelter",
  "volunteer",
  "team",
  "task",
  "field_report",
  "organization",
  "user_access",
];

export default function ActivityPage() {
  const { token } = useAuth();
  const [page, setPage] = useState(1);
  const [entityType, setEntityType] = useState("");
  const [actorId, setActorId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const query = new URLSearchParams({ page: String(page), limit: "20" });
  if (entityType) query.set("entityType", entityType);
  if (actorId.trim()) query.set("actorId", actorId.trim());
  if (from) query.set("from", new Date(`${from}T00:00:00.000Z`).toISOString());
  if (to) query.set("to", new Date(`${to}T23:59:59.999Z`).toISOString());

  const activityQuery = useQuery({
    queryKey: ["activity-log", token, page, entityType, actorId, from, to],
    queryFn: () =>
      apiFetch<ApiEnvelope<ActivityResult>>(`/activity-logs?${query}`, token!),
    enabled: Boolean(token),
  });

  function applyFilters() {
    setPage(1);
  }

  const result = activityQuery.data?.data;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Accountability & audit"
        title="Activity log"
        description="Chronological, persisted operational events from response records, inventory, shelters, assignments, and access management."
        action={
          <button onClick={() => void activityQuery.refetch()} disabled={activityQuery.isFetching} className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
            <RefreshCw size={15} className={activityQuery.isFetching ? "animate-spin" : ""} />
            Refresh
          </button>
        }
      />

      <section className="grid gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:grid-cols-2 xl:grid-cols-5 dark:border-slate-800 dark:bg-slate-900">
        <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
          Event type
          <select value={entityType} onChange={(event) => { setEntityType(event.target.value); setPage(1); }} className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950">
            <option value="">All activity</option>
            {entityTypes.map((type) => <option key={type} value={type}>{formatLabel(type)}</option>)}
          </select>
        </label>
        <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
          Actor ID
          <input value={actorId} onChange={(event) => { setActorId(event.target.value); setPage(1); }} placeholder="Filter by account ID" className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950" />
        </label>
        <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
          From
          <input type="date" value={from} onChange={(event) => { setFrom(event.target.value); setPage(1); }} className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950" />
        </label>
        <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
          To
          <input type="date" value={to} onChange={(event) => { setTo(event.target.value); setPage(1); }} className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950" />
        </label>
        <button type="button" onClick={applyFilters} className="self-end inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#153b38] px-4 text-sm font-semibold text-white hover:bg-[#1c504b]">
          <Activity size={15} />
          Apply filters
        </button>
      </section>

      {activityQuery.isPending ? (
        <LoadingState label="Loading audit events…" />
      ) : activityQuery.error ? (
        <ErrorState message={activityQuery.error.message} onRetry={() => void activityQuery.refetch()} />
      ) : !result?.items.length ? (
        <EmptyState
          title="No activity matches these filters"
          description="Try widening the time range or removing some filters. Operational events appear here when recorded."
        />
      ) : (
        <>
          <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {result.items.map((item) => {
                const details = typeof item.details === "string" ? item.details : JSON.stringify(item.details);
                return (
                  <article key={item.eventId} className="grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_180px] sm:p-5">
                    <div className="flex min-w-0 gap-3">
                      <span className="mt-1 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        <Activity size={16} />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">{formatLabel(item.action)}</h2>
                          <StatusBadge value={item.entityType} />
                        </div>
                        <p className="mt-1 break-words text-sm leading-5 text-slate-600 dark:text-slate-300">{details || "No additional details recorded."}</p>
                        <p className="mt-2 break-all text-[11px] text-slate-400">Record {item.entityId}{item.actorId ? ` · Actor ${item.actorId}` : ""}</p>
                      </div>
                    </div>
                    <time className="text-xs text-slate-500 sm:text-right dark:text-slate-400">
                      {formatDate(item.timestamp, { dateStyle: "medium", timeStyle: "short" })}
                    </time>
                  </article>
                );
              })}
            </div>
          </section>
          <Pagination
            page={result.pagination.page}
            totalPages={result.pagination.totalPages}
            total={result.pagination.total}
            onChange={setPage}
          />
        </>
      )}
    </div>
  );
}
