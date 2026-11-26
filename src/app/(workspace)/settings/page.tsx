"use client";

import { type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { History, RefreshCw, Save, Settings2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/ui";
import { apiFetch, type ApiEnvelope } from "@/lib/api";
import { formatDate, formatNumber } from "@/lib/format";
import { useAuth } from "@/lib/auth-context";

interface Configuration {
  _id: string;
  requestDuplicateDetection: {
    windowMinutes: number;
    radiusMeters: number;
  };
  volunteerMatching: {
    maxTeamSize: number;
    candidatePoolSize: number;
  };
  updatedAt: string;
  updatedBy: string | null;
  revision: number;
  history: Array<{
    changedAt: string;
    changedBy: string;
    changes: Array<{ setting: string; previousValue: number; newValue: number }>;
  }>;
}

export default function PlatformSettingsPage() {
  const { token } = useAuth();
  const queryClient = useQueryClient();
  const settingsQuery = useQuery({
    queryKey: ["platform-configuration", token],
    queryFn: () =>
      apiFetch<ApiEnvelope<Configuration>>("/admin/configurations", token!),
    enabled: Boolean(token),
  });
  const updateMutation = useMutation({
    mutationFn: (values: {
      windowMinutes: number;
      radiusMeters: number;
      maxTeamSize: number;
      candidatePoolSize: number;
    }) =>
      apiFetch<ApiEnvelope<Configuration>>("/admin/configurations", token!, {
        method: "PATCH",
        body: JSON.stringify({
          requestDuplicateDetection: {
            windowMinutes: values.windowMinutes,
            radiusMeters: values.radiusMeters,
          },
          volunteerMatching: {
            maxTeamSize: values.maxTeamSize,
            candidatePoolSize: values.candidatePoolSize,
          },
        }),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["platform-configuration", token] });
      toast.success("Platform settings saved.");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    updateMutation.mutate({
      windowMinutes: Number(formData.get("windowMinutes")),
      radiusMeters: Number(formData.get("radiusMeters")),
      maxTeamSize: Number(formData.get("maxTeamSize")),
      candidatePoolSize: Number(formData.get("candidatePoolSize")),
    });
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="System administration"
        title="Platform settings"
        description="Configure duplicate-request detection and volunteer matching limits. Changes are versioned and recorded in the platform history."
        action={
          <button type="button" onClick={() => void settingsQuery.refetch()} disabled={settingsQuery.isFetching} className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
            <RefreshCw size={15} className={settingsQuery.isFetching ? "animate-spin" : ""} />
            Reload
          </button>
        }
      />

      {settingsQuery.isPending ? (
        <LoadingState label="Loading platform configuration…" />
      ) : settingsQuery.error ? (
        <ErrorState message={settingsQuery.error.message} onRetry={() => void settingsQuery.refetch()} />
      ) : settingsQuery.data?.data ? (
        <>
          <div className="flex items-start gap-3 rounded-2xl border border-sky-200 bg-sky-50 p-4 text-sm leading-6 text-sky-950 dark:border-sky-900 dark:bg-sky-950/30 dark:text-sky-100">
            <ShieldCheck size={19} className="mt-0.5 shrink-0" />
            <p>These controls affect request duplicate checks and automatic volunteer assignment. The server validates allowed ranges and rejects stale concurrent edits.</p>
          </div>

          <form key={settingsQuery.data.data.revision} onSubmit={submit} className="grid gap-5 lg:grid-cols-2">
            <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-4 flex items-center gap-2">
                <Settings2 size={18} className="text-emerald-700 dark:text-emerald-300" />
                <h2 className="font-semibold text-slate-900 dark:text-white">Duplicate request detection</h2>
              </div>
              <div className="space-y-4">
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                  Detection window (minutes)
                  <input name="windowMinutes" required type="number" min="1" max="1440" defaultValue={settingsQuery.data.data.requestDuplicateDetection.windowMinutes} className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950" />
                  <span className="mt-1 block text-xs font-normal text-slate-500">Identical requests within this time window are compared.</span>
                </label>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                  Detection radius (meters)
                  <input name="radiusMeters" required type="number" min="50" max="100000" defaultValue={settingsQuery.data.data.requestDuplicateDetection.radiusMeters} className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950" />
                  <span className="mt-1 block text-xs font-normal text-slate-500">Nearby reports are checked for likely duplicates.</span>
                </label>
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-4 flex items-center gap-2">
                <Settings2 size={18} className="text-emerald-700 dark:text-emerald-300" />
                <h2 className="font-semibold text-slate-900 dark:text-white">Volunteer matching</h2>
              </div>
              <div className="space-y-4">
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                  Maximum volunteers per task
                  <input name="maxTeamSize" required type="number" min="1" max="50" defaultValue={settingsQuery.data.data.volunteerMatching.maxTeamSize} className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950" />
                </label>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                  Candidate pool size
                  <input name="candidatePoolSize" required type="number" min="10" max="5000" defaultValue={settingsQuery.data.data.volunteerMatching.candidatePoolSize} className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950" />
                  <span className="mt-1 block text-xs font-normal text-slate-500">Maximum number of available profiles considered per assignment.</span>
                </label>
              </div>
            </section>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Configuration revision {formatNumber(settingsQuery.data.data.revision)} · Last updated {formatDate(settingsQuery.data.data.updatedAt, { dateStyle: "medium", timeStyle: "short" })}
              </p>
              <button type="submit" disabled={updateMutation.isPending} className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#153b38] px-4 text-sm font-semibold text-white hover:bg-[#1c504b] disabled:opacity-50">
                {updateMutation.isPending ? <RefreshCw size={15} className="animate-spin" /> : <Save size={15} />}
                Save settings
              </button>
            </div>
          </form>

          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-center gap-2">
              <History size={18} className="text-emerald-700 dark:text-emerald-300" />
              <h2 className="font-semibold text-slate-900 dark:text-white">Configuration change history</h2>
            </div>
            {settingsQuery.data.data.history.length === 0 ? (
              <EmptyState title="No setting changes yet" description="Saved configuration changes will be audited here." />
            ) : (
              <ol className="space-y-4">
                {[...settingsQuery.data.data.history].reverse().map((entry, index) => (
                  <li key={`${entry.changedAt}-${index}`} className="border-l-2 border-emerald-200 pl-4 dark:border-emerald-900">
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{formatDate(entry.changedAt, { dateStyle: "medium", timeStyle: "short" })} · Account {entry.changedBy}</p>
                    <ul className="mt-2 space-y-1">
                      {entry.changes.map((change) => (
                        <li key={change.setting} className="text-sm text-slate-700 dark:text-slate-200">
                          {change.setting.replaceAll(".", " / ")}: {change.previousValue} → {change.newValue}
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
