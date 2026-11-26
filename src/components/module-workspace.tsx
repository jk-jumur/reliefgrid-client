"use client";

import { useDeferredValue, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Search, ArrowUpRight, Plus, UsersRound, X } from "lucide-react";
import { toast } from "sonner";

import { CreateAction, EmptyState, ErrorState, LoadingState, PageHeader, Pagination, PrimaryButton, StatusBadge } from "@/components/ui";
import { ApiError, apiFetch, type ApiEnvelope } from "@/lib/api";
import { moduleConfigs, type FormFieldConfig, type ModuleConfig } from "@/lib/module-config";
import { formatDate, formatLabel, formatNumber } from "@/lib/format";
import { useAuth } from "@/lib/auth-context";
import { buildRecordPayload } from "@/lib/record-form";
import {
  ReferenceFieldInput,
  ReferenceSelect,
} from "@/components/reference-select";

type DataRecord = Record<string, unknown>;

const getRecordId = (record: DataRecord): string =>
  typeof record._id === "string"
    ? record._id
    : typeof record.id === "string"
      ? record.id
      : "";

function displayValue(value: unknown, kind?: string): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Active" : "Inactive";
  if (Array.isArray(value)) {
    if (!value.length) return "—";
    return value
      .map((item) =>
        typeof item === "string"
          ? item
          : typeof item === "object" && item !== null && "_id" in item
            ? String(item._id)
            : String(item),
      )
      .join(", ");
  }
  if (typeof value === "object") {
    if ("$oid" in value) return String(value.$oid);
    if ("_id" in value) return String(value._id);
    return "—";
  }
  if (kind === "date") return formatDate(String(value));
  if (kind === "number" && typeof value === "number") return formatNumber(value);
  if (kind === "priority" || kind === "status") return String(value);
  return String(value).replaceAll("_", " ");
}

export function RecordForm({
  config,
  onClose,
  onSubmit,
  pending,
  presentation = "modal",
}: {
  config: ModuleConfig;
  onClose: () => void;
  onSubmit: (data: DataRecord) => void;
  pending: boolean;
  presentation?: "modal" | "page";
}) {
  const { user, token } = useAuth();
  const [uploading, setUploading] = useState(false);
  const [referenceValues, setReferenceValues] = useState<
    Record<string, string | string[]>
  >(() =>
    Object.fromEntries(
      (config.fields ?? [])
        .filter((field) => field.kind === "reference")
        .map((field) => [
          field.name,
          field.name === "organizationId" &&
          config.endpoint === "/resource-allocations" &&
          user?.role === "relief_organization"
            ? user.organizationId ?? ""
            : field.reference?.multiple
              ? []
              : "",
        ]),
    ),
  );
  const isPending = pending || uploading;

  function updateReferenceValue(fieldName: string, value: string | string[]) {
    setReferenceValues((current) => ({
      ...current,
      [fieldName]: value,
      ...(fieldName === "organizationId" &&
      config.endpoint === "/resource-allocations"
        ? { resourceId: "" }
        : {}),
    }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const formData = new FormData(event.currentTarget);
      const payload = buildRecordPayload(config, formData);
      if (
        config.endpoint === "/resource-allocations" &&
        user?.role === "relief_organization"
      ) {
        if (!user.organizationId) {
          throw new Error("Your account is not assigned to an organization.");
        }
        payload.organizationId = user.organizationId;
      }
      if (
        config.endpoint === "/incidents" &&
        user?.role === "emergency_coordinator"
      ) {
        payload.assignedCoordinator = user.id;
      }
      if (
        config.endpoint === "/tasks" &&
        !payload.teamId &&
        (!Array.isArray(payload.volunteerIds) || payload.volunteerIds.length === 0)
      ) {
        throw new Error("Select an active team or at least one available volunteer.");
      }
      if (
        config.endpoint === "/tasks" &&
        payload.teamId &&
        Array.isArray(payload.volunteerIds) &&
        payload.volunteerIds.length > 0
      ) {
        throw new Error("Choose either an active team or individual volunteers, not both.");
      }
      const image = formData.get("imageFile");
      if (image instanceof File && image.size > 0) {
        if (!image.type.startsWith("image/")) {
          throw new Error("Choose an image file.");
        }
        if (image.size > 5 * 1024 * 1024) {
          throw new Error("The incident photo must be 5 MB or smaller.");
        }
        if (!token) throw new Error("Your session has expired. Please sign in again.");
        const uploadData = new FormData();
        uploadData.append("files", image);
        setUploading(true);
        try {
          const uploaded = await apiFetch<ApiEnvelope<Array<{ url: string }>>>(
            "/uploads/images",
            token,
            { method: "POST", body: uploadData },
          );
          payload.imageUrl = uploaded.data[0]?.url;
          if (!payload.imageUrl) throw new Error("The uploaded image URL was not returned.");
        } finally {
          setUploading(false);
        }
      }
      onSubmit(payload);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Check the form values.");
    }
  }

  function isFieldVisible(field: FormFieldConfig): boolean {
    if (
      field.name === "organizationId" &&
      ((config.endpoint === "/resources" &&
        user?.role !== "system_admin") ||
        (config.endpoint === "/resource-allocations" &&
          user?.role === "relief_organization"))
    ) {
      return false;
    }
    if (
      field.name === "userId" &&
      config.endpoint === "/volunteers" &&
      user?.role === "volunteer"
    ) {
      return false;
    }
    if (
      field.name === "assignedCoordinator" &&
      config.endpoint === "/incidents" &&
      user?.role !== "system_admin"
    ) {
      return false;
    }
    if (
      field.name === "shelterManagerId" &&
      config.endpoint === "/shelters" &&
      user?.role !== "system_admin"
    ) {
      return false;
    }
    return true;
  }

  return (
    <div
      className={
        presentation === "page"
          ? "w-full"
          : "fixed inset-0 z-[70] flex items-end justify-center bg-slate-950/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-5"
      }
      role={presentation === "modal" ? "presentation" : undefined}
      onMouseDown={(event) => {
        if (
          presentation === "modal" &&
          event.target === event.currentTarget &&
          !isPending
        ) {
          onClose();
        }
      }}
    >
      <section
        role={presentation === "modal" ? "dialog" : undefined}
        aria-modal={presentation === "modal" ? true : undefined}
        aria-labelledby="create-record-title"
        className={
          presentation === "page"
            ? "mx-auto w-full max-w-3xl rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-7"
            : "max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl dark:bg-slate-900 sm:rounded-3xl sm:p-7"
        }
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.15em] text-emerald-700 dark:text-emerald-300">
              New record
            </p>
            <h2 id="create-record-title" className="mt-1 text-xl font-semibold text-slate-900 dark:text-white">
              Create {config.singular}
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Details are validated by the ReliefGrid API before they are saved.
            </p>
            {config.endpoint === "/resource-allocations" &&
              user?.role === "relief_organization" && (
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  This allocation will use your organization&apos;s inventory.
                </p>
              )}
          </div>
          <button
            onClick={onClose}
            disabled={isPending}
            aria-label="Close form"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-slate-800"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={submit} className="mt-6 grid gap-4 sm:grid-cols-2">
          {(config.fields ?? []).filter(isFieldVisible).map((field) => {
            const id = `field-${field.name}`;
            const baseClass =
              "mt-1.5 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100";

            return (
              <label
                key={field.name}
                htmlFor={id}
                className={`block ${field.wide ? "sm:col-span-2" : ""}`}
              >
                <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  {field.label}
                  {field.required && <span className="ml-1 text-rose-600">*</span>}
                </span>
                {field.name === "userId" &&
                config.endpoint === "/volunteers" &&
                ["system_admin", "emergency_coordinator"].includes(
                  user?.role ?? "",
                ) ? (
                  <ReferenceSelect
                    name={field.name}
                    label="volunteer account"
                    reference={field.reference!}
                    token={token}
                    className={baseClass}
                    required
                  />
                ) : (
                  field.name === "assignedCoordinator" &&
                  config.endpoint === "/incidents" &&
                  user?.role === "system_admin"
                ) ? (
                  <ReferenceSelect
                    name={field.name}
                    label="response coordinator"
                    reference={field.reference!}
                    token={token}
                    className={baseClass}
                    value={referenceValues[field.name]}
                    onValueChange={(value) => updateReferenceValue(field.name, value)}
                  />
                ) : (
                  field.name === "shelterManagerId" &&
                  config.endpoint === "/shelters" &&
                  user?.role === "system_admin"
                ) ? (
                  <ReferenceSelect
                    name={field.name}
                    label="shelter manager"
                    reference={field.reference!}
                    token={token}
                    className={baseClass}
                    value={referenceValues[field.name]}
                    onValueChange={(value) => updateReferenceValue(field.name, value)}
                  />
                ) : field.kind === "reference" ? (
                  <ReferenceFieldInput
                    field={field}
                    token={token}
                    className={baseClass}
                    value={referenceValues[field.name]}
                    onValueChange={(value) => updateReferenceValue(field.name, value)}
                    filterValue={
                      field.reference?.dependsOn
                        ? String(
                            referenceValues[field.reference.dependsOn.fieldName] ?? "",
                          )
                        : undefined
                    }
                  />
                ) : field.kind === "image" ? (
                  <input
                    id={id}
                    name={field.name}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className={`${baseClass} file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-emerald-800 dark:file:bg-emerald-950 dark:file:text-emerald-200`}
                  />
                ) : field.kind === "textarea" ? (
                  <textarea
                    id={id}
                    name={field.name}
                    required={field.required}
                    minLength={field.min}
                    maxLength={field.max}
                    placeholder={field.placeholder}
                    rows={4}
                    className={`${baseClass} resize-y`}
                  />
                ) : field.kind === "select" ? (
                  <select
                    id={id}
                    name={field.name}
                    required={field.required}
                    defaultValue=""
                    className={baseClass}
                  >
                    <option value="" disabled>
                      Select {field.label.toLowerCase()}
                    </option>
                    {(field.options ?? []).map((option) => (
                      <option key={option} value={option}>
                        {formatLabel(option)}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id={id}
                    name={field.name}
                    type={field.kind === "number" ? "number" : "text"}
                    required={field.required}
                    min={field.min}
                    max={field.max}
                    step={field.kind === "number" ? "any" : undefined}
                    minLength={field.kind === "text" ? field.min : undefined}
                    maxLength={field.kind === "text" ? field.max : undefined}
                    placeholder={field.placeholder}
                    className={baseClass}
                  />
                )}
                {(field.help ||
                  (field.name === "userId" &&
                    config.endpoint === "/volunteers" &&
                    ["system_admin", "emergency_coordinator"].includes(
                      user?.role ?? "",
                    ))) && (
                  <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">
                    {field.help ??
                      "Select an existing, active volunteer account."}
                  </span>
                )}
              </label>
            );
          })}
          <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:col-span-2 sm:flex-row sm:justify-end dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              disabled={isPending}
              className="min-h-10 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <PrimaryButton type="submit" disabled={isPending}>
              <Plus size={16} />
              {isPending ? "Saving…" : `Create ${config.singular}`}
            </PrimaryButton>
          </div>
        </form>
      </section>
    </div>
  );
}

function TaskAutoAssignForm({
  onClose,
  onSubmit,
  pending,
}: {
  onClose: () => void;
  onSubmit: (data: DataRecord) => void;
  pending: boolean;
}) {
  const { token } = useAuth();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const requiredSkills = String(formData.get("requiredSkills") ?? "")
      .split(",")
      .map((skill) => skill.trim())
      .filter(Boolean);
    const volunteerCount = Number(formData.get("volunteerCount"));
    if (requiredSkills.length === 0) {
      toast.error("Add at least one required skill.");
      return;
    }
    if (!Number.isInteger(volunteerCount) || volunteerCount < 1 || volunteerCount > 50) {
      toast.error("Volunteer count must be between 1 and 50.");
      return;
    }
    const payload: DataRecord = {
      title: String(formData.get("title") ?? "").trim(),
      description: String(formData.get("description") ?? "").trim(),
      location: String(formData.get("location") ?? "").trim(),
      coordinates: {
        latitude: Number(formData.get("latitude")),
        longitude: Number(formData.get("longitude")),
      },
      requiredSkills,
      volunteerCount,
    };
    for (const key of ["incidentId", "emergencyRequestId"]) {
      const value = String(formData.get(key) ?? "").trim();
      if (value) payload[key] = value;
    }
    onSubmit(payload);
  }

  const fieldClass =
    "mt-1.5 min-h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-slate-950";

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-950/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-5" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !pending) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="auto-assign-title" className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl dark:bg-slate-900 sm:rounded-3xl sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.15em] text-emerald-700 dark:text-emerald-300">Smart volunteer matching</p>
            <h2 id="auto-assign-title" className="mt-1 text-xl font-semibold text-slate-900 dark:text-white">Auto-assign a response task</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">The server matches available volunteers against the required skills and configured limits.</p>
          </div>
          <button type="button" onClick={onClose} disabled={pending} aria-label="Close form" className="grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-slate-800"><X size={18} /></button>
        </div>
        <form onSubmit={submit} className="mt-6 grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium text-slate-700 dark:text-slate-200 sm:col-span-2">Task title
            <input name="title" required minLength={3} maxLength={150} className={fieldClass} />
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-200 sm:col-span-2">Instructions
            <textarea name="description" required minLength={10} maxLength={2000} rows={3} className={fieldClass} />
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-200 sm:col-span-2">Location
            <input name="location" required minLength={3} maxLength={300} className={fieldClass} />
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-200">Latitude
            <input name="latitude" required type="number" step="any" min="-90" max="90" className={fieldClass} />
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-200">Longitude
            <input name="longitude" required type="number" step="any" min="-180" max="180" className={fieldClass} />
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-200">Required skills
            <input name="requiredSkills" required placeholder="Enter required skills, separated by commas" className={fieldClass} />
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-200">Volunteer count
            <input name="volunteerCount" required type="number" min="1" max="50" className={fieldClass} />
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-200">Related incident (optional)
            <ReferenceFieldInput
              field={{
                name: "incidentId",
                label: "incident",
                kind: "reference",
                reference: {
                  endpoint: "/incidents?limit=100",
                  labelKeys: ["title", "location", "status"],
                },
              }}
              token={token}
              className={fieldClass}
            />
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-200">Related emergency request (optional)
            <ReferenceFieldInput
              field={{
                name: "emergencyRequestId",
                label: "emergency request",
                kind: "reference",
                reference: {
                  endpoint: "/emergency-requests?limit=100",
                  labelKeys: ["requestType", "location", "status"],
                  statuses: ["verified", "assigned", "in_progress"],
                },
              }}
              token={token}
              className={fieldClass}
            />
          </label>
          <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:col-span-2 sm:flex-row sm:justify-end dark:border-slate-800">
            <button type="button" onClick={onClose} disabled={pending} className="min-h-10 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200">Cancel</button>
            <PrimaryButton type="submit" disabled={pending}><UsersRound size={16} />{pending ? "Matching…" : "Match and assign"}</PrimaryButton>
          </div>
        </form>
      </section>
    </div>
  );
}

export function ModuleWorkspace({ section }: { section: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { token, user } = useAuth();
  const config = moduleConfigs[section];

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [showCreate, setShowCreate] = useState(false);
  const [showAutoAssign, setShowAutoAssign] = useState(false);
  const deferredSearch = useDeferredValue(search.trim());

  const canCreate = Boolean(
    config?.createRoles?.includes(user?.role ?? "citizen"),
  );
  const params = new URLSearchParams({ page: String(page), limit: "12" });
  if (config?.searchKey && deferredSearch) {
    params.set(config.searchKey, deferredSearch);
  }
  for (const [key, value] of Object.entries(filters)) {
    if (value) params.set(key, value);
  }
  const queryString = params.toString();

  const recordsQuery = useQuery({
    queryKey: ["module-records", section, queryString, token],
    queryFn: () =>
      apiFetch<ApiEnvelope<DataRecord[]>>(
        `${config.endpoint}?${queryString}`,
        token!,
      ),
    enabled: Boolean(config && token),
    placeholderData: (previous) => previous,
  });
  const shelterReportsQuery = useQuery({
    queryKey: ["shelter-reports", token],
    queryFn: () =>
      apiFetch<ApiEnvelope<{
        totals: {
          shelters: number;
          capacity: number;
          occupancy: number;
          availableCapacity: number;
          active: number;
          full: number;
        };
      }>>("/shelters/reports", token!),
    enabled: Boolean(section === "shelters" && token),
  });

  const createMutation = useMutation({
    mutationFn: (payload: DataRecord) =>
      apiFetch<ApiEnvelope<DataRecord>>(config.endpoint, token!, {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["module-records", section] });
      setShowCreate(false);
      toast.success(`${formatLabel(config.singular)} created successfully.`);
    },
    onError: (error: Error) => {
      toast.error(error.message || `Could not create ${config.singular}.`);
    },
  });
  const autoAssignMutation = useMutation({
    mutationFn: (payload: DataRecord) =>
      apiFetch<ApiEnvelope<DataRecord>>(`${config.endpoint}/auto-assign`, token!, {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["module-records", section] });
      setShowAutoAssign(false);
      toast.success("Volunteers matched and assigned to the task.");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  useEffect(() => {
    if (!recordsQuery.error) return;
    if (recordsQuery.error instanceof ApiError && recordsQuery.error.status === 401) {
      router.replace("/login");
      return;
    }
    toast.error(recordsQuery.error.message, { id: `list-${section}-error` });
  }, [recordsQuery.error, router, section]);

  if (!config) {
    return (
      <EmptyState
        title="Section not found"
        description="This workspace section does not exist or is not available for your account."
      />
    );
  }

  const records = recordsQuery.data?.data ?? [];
  const pagination = recordsQuery.data?.pagination ?? {
    page,
    limit: 12,
    total: records.length,
    totalPages: 1,
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={config.eyebrow}
        title={config.title}
        description={config.description}
        action={
          canCreate ? (
            <div className="flex flex-wrap gap-2">
              {section === "incidents" && (
                <Link
                  href="/incidents/create"
                  className="inline-flex min-h-10 items-center justify-center rounded-xl border border-emerald-800/20 bg-white px-4 py-2 text-sm font-semibold text-emerald-900 shadow-sm hover:bg-emerald-50 dark:border-emerald-800 dark:bg-slate-900 dark:text-emerald-200 dark:hover:bg-slate-800"
                >
                  Full-page report
                </Link>
              )}
              {section === "tasks" && (
                <button type="button" onClick={() => setShowAutoAssign(true)} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-emerald-800/20 bg-white px-4 py-2 text-sm font-semibold text-emerald-900 shadow-sm hover:bg-emerald-50 dark:border-emerald-800 dark:bg-slate-900 dark:text-emerald-200 dark:hover:bg-slate-800">
                  <UsersRound size={16} />
                  Auto-assign
                </button>
              )}
            <CreateAction
              label={`New ${config.singular}`}
              onClick={() => setShowCreate(true)}
            />
            </div>
          ) : undefined
        }
      />

      {section === "shelters" && (
        shelterReportsQuery.isPending ? (
          <div className="rounded-2xl border border-slate-200/80 bg-white px-4 py-3 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">Loading shelter capacity summary…</div>
        ) : shelterReportsQuery.error ? (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
            <span>Capacity summary unavailable: {shelterReportsQuery.error.message}</span>
            <button onClick={() => void shelterReportsQuery.refetch()} className="font-semibold underline">Retry</button>
          </div>
        ) : shelterReportsQuery.data?.data ? (
          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              ["Shelters", shelterReportsQuery.data.data.totals.shelters],
              ["Total capacity", shelterReportsQuery.data.data.totals.capacity],
              ["Currently occupied", shelterReportsQuery.data.data.totals.occupancy],
              ["Spaces available", shelterReportsQuery.data.data.totals.availableCapacity],
            ].map(([label, value]) => (
              <article key={String(label)} className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <p className="text-xs text-slate-500 dark:text-slate-400">{label}</p>
                <p className="mt-1 text-xl font-semibold text-slate-900 dark:text-white">{formatNumber(Number(value))}</p>
              </article>
            ))}
          </section>
        ) : null
      )}

      <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-5">
        <div className="flex flex-col gap-3 xl:flex-row">
          {config.searchKey && (
            <label className="relative min-w-0 flex-1">
              <Search
                size={17}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="search"
                value={search}
                onChange={(event) => {
                  setPage(1);
                  setSearch(event.target.value);
                }}
                placeholder={`Search ${config.title.toLowerCase()}…`}
                className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 text-sm outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10 dark:border-slate-700 dark:bg-slate-950"
              />
            </label>
          )}
          {config.filters?.map((filter) => (
            <label key={filter.key} className="min-w-0 xl:w-52">
              <span className="sr-only">{filter.label}</span>
              <select
                value={filters[filter.key] ?? ""}
                onChange={(event) => {
                  setPage(1);
                  setFilters((current) => ({
                    ...current,
                    [filter.key]: event.target.value,
                  }));
                }}
                className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
              >
                <option value="">All {filter.label.toLowerCase()}</option>
                {filter.options.map((option) => (
                  <option key={option} value={option}>
                    {formatLabel(option)}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
      </section>

      {recordsQuery.isPending ? (
        <LoadingState label={`Loading ${config.title.toLowerCase()}…`} />
      ) : recordsQuery.error && !recordsQuery.data ? (
        <ErrorState
          message={recordsQuery.error.message}
          onRetry={() => void recordsQuery.refetch()}
        />
      ) : records.length === 0 ? (
        <EmptyState
          title={deferredSearch || Object.values(filters).some(Boolean) ? "No matching records" : `No ${config.title.toLowerCase()} yet`}
          description={
            deferredSearch || Object.values(filters).some(Boolean)
              ? "Try changing the search text or filters to find the records you need."
              : `When ${config.title.toLowerCase()} are added, they will appear here. This view only displays records stored in ReliefGrid.`
          }
          action={
            canCreate && !deferredSearch && !Object.values(filters).some(Boolean) ? (
              <CreateAction
                label={`Create the first ${config.singular}`}
                onClick={() => setShowCreate(true)}
              />
            ) : undefined
          }
        />
      ) : (
        <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="space-y-3 p-3 xl:hidden">
            {records.map((record, rowIndex) => {
              const recordId = getRecordId(record);
              const primaryColumn = config.columns[0];
              const badgeColumn = config.columns.find(
                (column) => column.kind === "status" || column.kind === "priority",
              );
              return (
                <article
                  key={recordId || rowIndex}
                  className="rounded-xl border border-slate-200 p-4 dark:border-slate-700"
                >
                  <div className="flex min-w-0 items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                        {primaryColumn.label}
                      </p>
                      <p className="mt-1 break-words text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {displayValue(record[primaryColumn.key], primaryColumn.kind)}
                      </p>
                    </div>
                    {badgeColumn && (
                      <StatusBadge value={displayValue(record[badgeColumn.key])} />
                    )}
                  </div>
                  <dl className="mt-4 grid grid-cols-2 gap-x-3 gap-y-3">
                    {config.columns
                      .filter(
                        (column) =>
                          column !== primaryColumn && column !== badgeColumn,
                      )
                      .map((column) => (
                        <div key={column.key} className="min-w-0">
                          <dt className="text-[11px] font-medium text-slate-400">
                            {column.label}
                          </dt>
                          <dd className="mt-1 break-words text-xs text-slate-700 dark:text-slate-300">
                            {displayValue(record[column.key], column.kind)}
                          </dd>
                        </div>
                      ))}
                  </dl>
                  {recordId ? (
                    <Link
                      href={`/${section}/${recordId}`}
                      className="mt-4 inline-flex min-h-10 w-full items-center justify-center gap-1 rounded-lg bg-emerald-50 px-3 text-xs font-semibold text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200"
                    >
                      View details
                      <ArrowUpRight size={14} />
                    </Link>
                  ) : (
                    <p className="mt-4 text-xs text-slate-400">Details unavailable</p>
                  )}
                </article>
              );
            })}
          </div>

          <div className="hidden overflow-x-auto xl:block">
            <table className="w-full min-w-[760px] border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-800/60">
                  {config.columns.map((column) => (
                    <th
                      key={column.key}
                      scope="col"
                      className="px-5 py-3.5 text-[11px] font-bold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400"
                    >
                      {column.label}
                    </th>
                  ))}
                  <th scope="col" className="px-5 py-3.5 text-right text-[11px] font-bold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">
                    View
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {records.map((record, rowIndex) => {
                  const recordId = getRecordId(record);
                  return (
                    <tr key={recordId || rowIndex} className="transition hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      {config.columns.map((column) => {
                        const value = record[column.key];
                        return (
                          <td key={column.key} className="max-w-[260px] px-5 py-4 text-sm text-slate-700 dark:text-slate-300">
                            {column.kind === "status" || column.kind === "priority" ? (
                              <StatusBadge value={displayValue(value)} />
                            ) : (
                              <span className={column.key === config.columns[0]?.key ? "font-semibold text-slate-900 dark:text-slate-100" : ""}>
                                {displayValue(value, column.kind)}
                              </span>
                            )}
                          </td>
                        );
                      })}
                      <td className="px-5 py-4 text-right">
                        {recordId ? (
                          <Link
                            href={`/${section}/${recordId}`}
                            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950"
                          >
                            Details
                            <ArrowUpRight size={14} />
                          </Link>
                        ) : (
                          <span className="text-xs text-slate-400">Unavailable</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="border-t border-slate-100 px-4 py-4 dark:border-slate-800 sm:px-5">
            <Pagination
              page={pagination.page}
              totalPages={pagination.totalPages}
              total={pagination.total}
              onChange={setPage}
            />
          </div>
        </section>
      )}

      {showCreate && (
        <RecordForm
          config={config}
          onClose={() => setShowCreate(false)}
          onSubmit={(payload) => createMutation.mutate(payload)}
          pending={createMutation.isPending}
        />
      )}
      {showAutoAssign && section === "tasks" && (
        <TaskAutoAssignForm
          onClose={() => setShowAutoAssign(false)}
          onSubmit={(payload) => autoAssignMutation.mutate(payload)}
          pending={autoAssignMutation.isPending}
        />
      )}
    </div>
  );
}
