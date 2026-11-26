"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Clock3, FileText, MapPin, PackageCheck, Pencil, QrCode, RefreshCw, ShieldCheck, Users, X } from "lucide-react";
import { toast } from "sonner";

import { EmptyState, ErrorState, LoadingState, PageHeader, StatusBadge } from "@/components/ui";
import { apiBaseUrl, apiFetch, type ApiEnvelope } from "@/lib/api";
import { detailEndpoints, moduleConfigs, type FormFieldConfig, type ModuleConfig } from "@/lib/module-config";
import { formatDate, formatLabel, formatNumber } from "@/lib/format";
import { useAuth } from "@/lib/auth-context";
import { buildRecordPayload } from "@/lib/record-form";
import { ReferenceSelect } from "@/components/reference-select";

type DataRecord = Record<string, unknown>;

interface QRPayload {
  qrCodeDataUrl?: string;
  expiresAt?: string;
}

interface UploadedImage {
  url: string;
}

const stateFlow: Record<string, Record<string, string[]>> = {
  incidents: {
    reported: ["under_review", "verified", "in_progress"],
    under_review: ["verified", "in_progress"],
    verified: ["in_progress", "resolved"],
    in_progress: ["resolved"],
    resolved: ["closed"],
  },
  requests: {
    pending: ["under_review", "rejected"],
    under_review: ["verified", "rejected"],
    verified: ["assigned", "rejected"],
    assigned: ["in_progress"],
    in_progress: ["completed"],
  },
  allocations: {
    pending: ["approved", "cancelled"],
    approved: ["preparing", "cancelled"],
    preparing: ["dispatched", "cancelled"],
    dispatched: ["in_transit"],
    in_transit: ["delivered"],
    delivered: ["completed"],
  },
  tasks: {
    assigned: ["in_progress"],
    in_progress: ["completed"],
  },
  teams: {
    active: ["deployed", "inactive"],
    deployed: ["active", "inactive"],
  },
  organizations: {
    active: ["suspended"],
    suspended: ["active"],
  },
};

function getId(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "object" && value !== null) {
    if ("$oid" in value) return String(value.$oid);
    if ("_id" in value) return String(value._id);
  }
  return "";
}

function formatDetailValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "Not provided";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (value instanceof Date || (typeof value === "string" && /^\d{4}-\d\d-\d\dT/.test(value))) {
    return formatDate(value instanceof Date ? value : String(value), {
      dateStyle: "medium",
      timeStyle: "short",
    });
  }
  if (Array.isArray(value)) {
    return value
      .map((item) =>
        typeof item === "object" && item !== null && "_id" in item
          ? String(item._id)
          : String(item),
      )
      .join(", ") || "None";
  }
  if (typeof value === "object") return JSON.stringify(value);
  return String(value).replaceAll("_", " ");
}

function nextStatuses(
  section: string,
  record: DataRecord,
  role: string | undefined,
  userId?: string,
): string[] {
  const status = typeof record.status === "string" ? record.status : "";
  if (section === "volunteers") {
    if (!["system_admin", "emergency_coordinator", "volunteer"].includes(role ?? "")) {
      return [];
    }
    if (role === "volunteer" && record.userId !== userId) return [];
    const availability = typeof record.availability === "string" ? record.availability : "";
    if (availability === "available") return ["unavailable"];
    if (availability === "unavailable") return ["available"];
    return [];
  }
  if (section === "organizations" && role !== "system_admin") return [];
  if (section === "teams" && !["system_admin", "emergency_coordinator"].includes(role ?? "")) {
    return [];
  }
  const options = stateFlow[section]?.[status] ?? [];
  if (section === "incidents" && !["system_admin", "emergency_coordinator"].includes(role ?? "")) {
    return [];
  }
  if (section === "requests") {
    if (role === "relief_organization") {
      return status === "assigned" ? ["in_progress"] : status === "in_progress" ? ["completed"] : [];
    }
    if (!["system_admin", "emergency_coordinator"].includes(role ?? "")) return [];
  }
  if (section === "allocations") {
    if (!["system_admin", "emergency_coordinator", "relief_organization"].includes(role ?? "")) {
      return [];
    }
    return role === "relief_organization"
      ? options.filter((status) => !["approved", "cancelled"].includes(status))
      : options;
  }
  if (section === "tasks") {
    if (role === "volunteer") {
      return statusFlowForVolunteer(status);
    }
    if (!["system_admin", "emergency_coordinator"].includes(role ?? "")) return [];
    return status === "assigned" || status === "in_progress"
      ? [...options, "cancelled"]
      : options;
  }
  return options;
}

function statusFlowForVolunteer(status: string): string[] {
  if (status === "assigned") return ["in_progress"];
  if (status === "in_progress") return ["completed"];
  return [];
}

function historyItems(record: DataRecord): Array<Record<string, unknown>> {
  const historyKey = Object.keys(record).find(
    (key) => key.toLowerCase().endsWith("history") && Array.isArray(record[key]),
  );
  if (!historyKey) return [];
  return [...(record[historyKey] as Array<Record<string, unknown>>)].reverse();
}

function getEditFieldValue(record: DataRecord, field: FormFieldConfig): string {
  if (field.name === "latitude" || field.name === "longitude") {
    const coordinates =
      typeof record.coordinates === "object" && record.coordinates !== null
        ? (record.coordinates as Record<string, unknown>)
        : {};
    const value = coordinates[field.name];
    return typeof value === "number" ? String(value) : "";
  }
  const value = record[field.name];
  if (field.kind === "comma-list" && Array.isArray(value)) {
    return value.map(String).join(", ");
  }
  return typeof value === "string" || typeof value === "number"
    ? String(value)
    : "";
}

function EditRecordDialog({
  config,
  record,
  pending,
  onClose,
  onSubmit,
}: {
  config: ModuleConfig;
  record: DataRecord;
  pending: boolean;
  onClose: () => void;
  onSubmit: (payload: DataRecord) => void;
}) {
  const { token, user } = useAuth();
  const [uploading, setUploading] = useState(false);
  const fields = (config.editFields ?? []).filter(
    (field) =>
      field.name !== "shelterManagerId" || user?.role === "system_admin",
  );
  const formConfig = { ...config, fields };

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const formData = new FormData(event.currentTarget);
      const payload = buildRecordPayload(formConfig, formData, false);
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
          const imageUrl = uploaded.data[0]?.url;
          if (!imageUrl) throw new Error("The uploaded image URL was not returned.");
          payload.imageUrl = imageUrl;
        } finally {
          setUploading(false);
        }
      }

      const changed = Object.fromEntries(
        Object.entries(payload).filter(
          ([key, value]) => JSON.stringify(record[key]) !== JSON.stringify(value),
        ),
      );
      if (Object.keys(changed).length === 0) {
        toast.error("Change at least one field before saving.");
        return;
      }
      onSubmit(changed);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Check the form values.");
    }
  }

  const fieldClass =
    "mt-1.5 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100";

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-950/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-5"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !pending && !uploading) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-record-title"
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl dark:bg-slate-900 sm:rounded-3xl sm:p-7"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.15em] text-emerald-700 dark:text-emerald-300">
              Update record
            </p>
            <h2 id="edit-record-title" className="mt-1 text-xl font-semibold text-slate-900 dark:text-white">
              Edit {config.singular}
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Changes are validated and recorded by the ReliefGrid API.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={pending || uploading}
            aria-label="Close form"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-slate-800"
          >
            <X size={18} />
          </button>
        </div>
        <form onSubmit={submit} className="mt-6 grid gap-4 sm:grid-cols-2">
          {fields.map((field) => {
            const id = `edit-field-${field.name}`;
            const value = getEditFieldValue(record, field);
            return (
              <label
                key={field.name}
                htmlFor={id}
                className={`block text-sm font-medium text-slate-700 dark:text-slate-200 ${field.wide ? "sm:col-span-2" : ""}`}
              >
                {field.label}
                {field.name === "assignedCoordinator" &&
                user?.role === "system_admin" &&
                field.reference ? (
                  <ReferenceSelect
                    name={field.name}
                    label="response coordinator"
                    reference={field.reference}
                    token={token}
                    className={fieldClass}
                    defaultValue={value}
                  />
                ) : field.name === "assignedCoordinator" &&
                  user?.role === "emergency_coordinator" ? (
                  <select
                    id={id}
                    name={field.name}
                    defaultValue={value}
                    className={fieldClass}
                  >
                    <option value="">Unassigned</option>
                    {value && value !== user.id && (
                      <option value={value}>Keep current coordinator</option>
                    )}
                    <option value={user.id}>
                      Assign to me{user.name ? ` (${user.name})` : ""}
                    </option>
                  </select>
                ) : field.name === "shelterManagerId" &&
                  user?.role === "system_admin" &&
                  field.reference ? (
                  <ReferenceSelect
                    name={field.name}
                    label="shelter manager"
                    reference={field.reference}
                    token={token}
                    className={fieldClass}
                    defaultValue={value}
                  />
                ) : field.kind === "image" ? (
                  <input
                    id={id}
                    name={field.name}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className={`${fieldClass} file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-emerald-800 dark:file:bg-emerald-950 dark:file:text-emerald-200`}
                  />
                ) : field.kind === "textarea" ? (
                  <textarea
                    id={id}
                    name={field.name}
                    defaultValue={value}
                    minLength={field.min}
                    maxLength={field.max}
                    rows={4}
                    className={`${fieldClass} resize-y`}
                  />
                ) : field.kind === "select" ? (
                  <select
                    id={id}
                    name={field.name}
                    defaultValue={value}
                    className={fieldClass}
                  >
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
                    defaultValue={value}
                    min={field.min}
                    max={field.max}
                    step={field.kind === "number" ? "any" : undefined}
                    minLength={field.kind === "text" ? field.min : undefined}
                    maxLength={field.kind === "text" ? field.max : undefined}
                    placeholder={field.placeholder}
                    className={fieldClass}
                  />
                )}
                {field.help && (
                  <span className="mt-1 block text-xs font-normal text-slate-500 dark:text-slate-400">
                    {field.help}
                  </span>
                )}
              </label>
            );
          })}
          <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:col-span-2 sm:flex-row sm:justify-end dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              disabled={pending || uploading}
              className="min-h-10 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={pending || uploading}
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#153b38] px-4 text-sm font-semibold text-white hover:bg-[#1c504b] disabled:opacity-50"
            >
              <Pencil size={15} />
              {pending || uploading ? "Saving…" : "Save changes"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

export default function RecordDetailsPage() {
  const params = useParams<{ section: string; recordId: string }>();
  const section = params.section;
  const recordId = params.recordId;
  const endpoint = detailEndpoints[section];
  const queryClient = useQueryClient();
  const { token, user } = useAuth();
  const [qrData, setQrData] = useState<QRPayload | null>(null);
  const [taskReport, setTaskReport] = useState("");
  const [reportFiles, setReportFiles] = useState<File[]>([]);
  const [movementType, setMovementType] = useState<"restock" | "withdrawal">("restock");
  const [movementQuantity, setMovementQuantity] = useState("");
  const [movementReason, setMovementReason] = useState("");
  const [occupancyChange, setOccupancyChange] = useState("");
  const [occupancyReason, setOccupancyReason] = useState("");
  const [requestRejectionReason, setRequestRejectionReason] = useState("");
  const [showRejectRequest, setShowRejectRequest] = useState(false);
  const [requestOrganizationId, setRequestOrganizationId] = useState("");
  const [showRequestAssignment, setShowRequestAssignment] = useState(false);
  const [showEdit, setShowEdit] = useState(false);
  const [teamIncidentId, setTeamIncidentId] = useState("");
  const [showTeamDeployment, setShowTeamDeployment] = useState(false);

  const detailQuery = useQuery({
    queryKey: ["record-detail", section, recordId, token],
    queryFn: () =>
      apiFetch<ApiEnvelope<DataRecord>>(
        `${endpoint}/${encodeURIComponent(recordId)}`,
        token!,
      ),
    enabled: Boolean(endpoint && token && recordId),
  });
  const teamIncidentQuery = useQuery({
    queryKey: ["team-deployment-incidents", token],
    queryFn: () =>
      apiFetch<ApiEnvelope<DataRecord[]>>("/incidents?limit=100", token!),
    enabled: Boolean(
      token &&
      section === "teams" &&
      ["system_admin", "emergency_coordinator"].includes(user?.role ?? ""),
    ),
  });
  const requestOrganizationsQuery = useQuery({
    queryKey: ["active-organizations", token],
    queryFn: () =>
      apiFetch<ApiEnvelope<DataRecord[]>>(
        "/organizations?status=active&limit=100",
        token!,
      ),
    enabled: Boolean(
      token &&
      section === "requests" &&
      ["system_admin", "emergency_coordinator"].includes(user?.role ?? ""),
    ),
  });

  const updateMutation = useMutation({
    mutationFn: async (input: { status: string; assignedOrganizationId?: string }) => {
      const path =
        section === "tasks"
          ? `${endpoint}/${recordId}/status`
          : `${endpoint}/${recordId}`;
      return apiFetch<ApiEnvelope<DataRecord>>(path, token!, {
        method: "PATCH",
        body: JSON.stringify(
          section === "volunteers"
            ? { availability: input.status }
            : section === "requests" && input.status === "rejected"
              ? { status: input.status, rejectionReason: requestRejectionReason }
              : section === "requests" && input.status === "assigned"
                ? { status: input.status, assignedOrganizationId: input.assignedOrganizationId }
                : section === "teams" && input.status === "deployed"
                  ? { status: input.status, incidentId: teamIncidentId }
                  : { status: input.status },
        ),
      });
    },
    onSuccess: async () => {
      setShowRejectRequest(false);
      setRequestRejectionReason("");
      setShowTeamDeployment(false);
      setTeamIncidentId("");
      setShowRequestAssignment(false);
      setRequestOrganizationId("");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["record-detail", section, recordId] }),
        queryClient.invalidateQueries({ queryKey: ["module-records", section] }),
      ]);
      toast.success("Status updated successfully.");
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const editMutation = useMutation({
    mutationFn: (payload: DataRecord) =>
      apiFetch<ApiEnvelope<DataRecord>>(`${endpoint}/${recordId}`, token!, {
        method: "PATCH",
        body: JSON.stringify(payload),
      }),
    onSuccess: async () => {
      setShowEdit(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["record-detail", section, recordId] }),
        queryClient.invalidateQueries({ queryKey: ["module-records", section] }),
      ]);
      toast.success(`${formatLabel(section.slice(0, -1))} updated successfully.`);
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const record = detailQuery.data?.data;
  const history = useMemo(() => (record ? historyItems(record) : []), [record]);
  const statusOptions = record
    ? nextStatuses(section, record, user?.role, user?.id)
    : [];
  const recordStatus =
    section === "volunteers" && typeof record?.availability === "string"
      ? record.availability
      : typeof record?.status === "string"
        ? record.status
        : "";

  const qrMutation = useMutation({
    mutationFn: () =>
      apiFetch<ApiEnvelope<QRPayload>>(
        `${endpoint}/${recordId}/verification-qr`,
        token!,
        { method: "POST" },
      ),
    onSuccess: (response) => {
      setQrData(response.data);
      toast.success("One-time delivery QR code created.");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const submitTaskReport = useMutation({
    mutationFn: async () => {
      if (!token) throw new Error("Your session has expired. Please sign in again.");
      const photoUrls: string[] = [];
      if (reportFiles.length > 0) {
        const formData = new FormData();
        reportFiles.forEach((file) => formData.append("files", file));
        const upload = await apiFetch<ApiEnvelope<UploadedImage[]>>(
          "/uploads/images",
          token,
          { method: "POST", body: formData },
        );
        photoUrls.push(...upload.data.map((image) => image.url));
      }
      return apiFetch<ApiEnvelope<DataRecord>>(`${endpoint}/${recordId}/reports`, token, {
        method: "POST",
        body: JSON.stringify({ report: taskReport, photoUrls }),
      });
    },
    onSuccess: async () => {
      setTaskReport("");
      setReportFiles([]);
      await queryClient.invalidateQueries({ queryKey: ["record-detail", section, recordId] });
      toast.success("Field report submitted.");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const submitResourceMovement = useMutation({
    mutationFn: () =>
      apiFetch<ApiEnvelope<DataRecord>>(`${endpoint}/${recordId}/movements`, token!, {
        method: "POST",
        body: JSON.stringify({
          movementType,
          quantity: Number(movementQuantity),
          reason: movementReason,
        }),
      }),
    onSuccess: async () => {
      setMovementQuantity("");
      setMovementReason("");
      await queryClient.invalidateQueries({ queryKey: ["record-detail", section, recordId] });
      toast.success("Inventory movement recorded.");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const submitOccupancyReport = useMutation({
    mutationFn: () =>
      apiFetch<ApiEnvelope<DataRecord>>(`${endpoint}/${recordId}/occupancy`, token!, {
        method: "POST",
        body: JSON.stringify({
          occupancyChange: Number(occupancyChange),
          reason: occupancyReason,
        }),
      }),
    onSuccess: async () => {
      setOccupancyChange("");
      setOccupancyReason("");
      await queryClient.invalidateQueries({ queryKey: ["record-detail", section, recordId] });
      toast.success("Shelter occupancy report recorded.");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const updateAccessMutation = useMutation({
    mutationFn: (body: { role: string; organizationId: string | null; isActive: boolean }) =>
      apiFetch<ApiEnvelope<DataRecord>>(`${endpoint}/${recordId}`, token!, {
        method: "PATCH",
        body: JSON.stringify(body),
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["record-detail", section, recordId] }),
        queryClient.invalidateQueries({ queryKey: ["module-records", section] }),
      ]);
      toast.success("User access updated.");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  if (!endpoint) {
    return (
      <EmptyState
        title="Details are not available"
        description="This section does not provide a record details view."
      />
    );
  }
  if (detailQuery.isPending) return <LoadingState label="Loading record details…" />;
  if (detailQuery.error) {
    return (
      <ErrorState
        message={detailQuery.error.message}
        onRetry={() => void detailQuery.refetch()}
      />
    );
  }
  if (!record) {
    return (
      <EmptyState
        title="Record not found"
        description="It may have been removed or you may not have permission to view it."
      />
    );
  }

  const excludedFields = new Set([
    "_id",
    "history",
    "incidentHistory",
    "requestHistory",
    "stockHistory",
    "occupancyHistory",
    "activityHistory",
    "fieldReports",
    "password",
    "id",
  ]);
  const detailEntries = Object.entries(record).filter(
    ([key, value]) => !excludedFields.has(key) && value !== undefined,
  );
  const title =
    (typeof record.title === "string" && record.title) ||
    (typeof record.name === "string" && record.name) ||
    (typeof record.fullName === "string" && record.fullName) ||
    formatLabel(section);
  const imageUrl = typeof record.imageUrl === "string" ? record.imageUrl : null;
  const coordinates =
    typeof record.coordinates === "object" && record.coordinates !== null
      ? (record.coordinates as Record<string, unknown>)
      : null;
  const photoReports = Array.isArray(record.fieldReports)
    ? (record.fieldReports as Array<Record<string, unknown>>)
    : [];
  const canIssueQr =
    section === "allocations" &&
    record.status === "in_transit" &&
    ["system_admin", "emergency_coordinator", "relief_organization"].includes(
      user?.role ?? "",
    );

  const canSubmitTaskReport =
    section === "tasks" &&
    user?.role === "volunteer" &&
    record.status === "in_progress";
  const canRecordResourceMovement =
    section === "resources" &&
    ["system_admin", "relief_organization"].includes(user?.role ?? "");
  const canReportOccupancy =
    section === "shelters" &&
    ["system_admin", "emergency_coordinator", "shelter_manager"].includes(
      user?.role ?? "",
    );
  const canManageAccess = section === "users" && user?.role === "system_admin";
  const moduleConfig = moduleConfigs[section];
  const canEditRecord = Boolean(
    moduleConfig?.editFields?.length &&
    moduleConfig.editRoles?.includes(user?.role ?? "citizen") &&
    !(
      section === "volunteers" &&
      user?.role === "volunteer" &&
      record.userId !== user.id
    ),
  );
  const userRoles = [
    "system_admin",
    "emergency_coordinator",
    "relief_organization",
    "volunteer",
    "shelter_manager",
    "citizen",
  ];

  function handleTaskReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (reportFiles.length > 10) {
      toast.error("Choose no more than 10 images.");
      return;
    }
    submitTaskReport.mutate();
  }

  function handleMovement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    submitResourceMovement.mutate();
  }

  function handleOccupancy(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    submitOccupancyReport.mutate();
  }

  function handleAccessUpdate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const role = String(formData.get("role"));
    const organizationId = String(formData.get("organizationId") ?? "").trim();
    updateAccessMutation.mutate({
      role,
      organizationId: role === "relief_organization" ? organizationId || null : null,
      isActive: formData.get("isActive") === "on",
    });
  }

  function handleRequestRejection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    updateMutation.mutate({ status: "rejected" });
  }

  function handleRequestAssignment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!requestOrganizationId) {
      toast.error("Choose an organization before assigning this request.");
      return;
    }
    updateMutation.mutate({
      status: "assigned",
      assignedOrganizationId: requestOrganizationId,
    });
  }

  function handleTeamDeployment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!teamIncidentId) {
      toast.error("Choose an incident before deploying this team.");
      return;
    }
    updateMutation.mutate({ status: "deployed" });
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={`${formatLabel(section)} / Record details`}
        title={title}
        description={`Record ID: ${recordId}`}
        action={
          <div className="flex flex-wrap gap-2">
            {canEditRecord && (
              <button
                type="button"
                onClick={() => setShowEdit(true)}
                className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[#153b38] px-4 text-sm font-semibold text-white hover:bg-[#1c504b]"
              >
                <Pencil size={15} />
                Edit record
              </button>
            )}
            <Link
              href={`/${section}`}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <ArrowLeft size={16} />
              Back to list
            </Link>
          </div>
        }
      />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(300px,0.8fr)]">
        <div className="space-y-5">
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.13em] text-slate-400">
                  Record overview
                </p>
                <h2 className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">{title}</h2>
              </div>
              {recordStatus && <StatusBadge value={recordStatus} />}
            </div>

            {imageUrl && (
              <div className="mt-5 overflow-hidden rounded-xl bg-slate-100 dark:bg-slate-800">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={imageUrl.startsWith("/") ? `${apiBaseUrl}${imageUrl}` : imageUrl}
                  alt={`Photo for ${title}`}
                  className="max-h-[420px] w-full object-cover"
                />
              </div>
            )}

            {coordinates && (
              <div className="mt-5 flex items-center gap-2 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                <MapPin size={16} className="text-emerald-700 dark:text-emerald-300" />
                Coordinates: {formatDetailValue(coordinates.latitude)}, {formatDetailValue(coordinates.longitude)}
              </div>
            )}

            <dl className="mt-5 grid gap-x-6 gap-y-5 sm:grid-cols-2">
              {detailEntries.map(([key, value]) => (
                <div key={key} className="min-w-0">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                    {formatLabel(key)}
                  </dt>
                  <dd className="mt-1 break-words text-sm leading-6 text-slate-800 dark:text-slate-200">
                    {key.toLowerCase().includes("status") || key === "priority" ? (
                      <StatusBadge value={String(value)} />
                    ) : key.toLowerCase().includes("date") || key.endsWith("At") ? (
                      formatDetailValue(value)
                    ) : (
                      formatDetailValue(value)
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          {photoReports.length > 0 && (
            <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-4 flex items-center gap-2">
                <FileText size={18} className="text-emerald-700 dark:text-emerald-300" />
                <h2 className="font-semibold text-slate-900 dark:text-white">Field reports</h2>
              </div>
              <div className="space-y-3">
                {photoReports.map((report, index) => (
                  <article key={getId(report) || index} className="rounded-xl border border-slate-100 p-4 dark:border-slate-800">
                    <p className="whitespace-pre-wrap text-sm leading-6 text-slate-700 dark:text-slate-300">
                      {String(report.report ?? "Report text unavailable")}
                    </p>
                    <p className="mt-2 text-xs text-slate-400">
                      Submitted {formatDetailValue(report.createdAt)}
                    </p>
                    {Array.isArray(report.photoUrls) && report.photoUrls.length > 0 && (
                      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                        {(report.photoUrls as string[]).map((photo) => (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img key={photo} src={photo.startsWith("/") ? `${apiBaseUrl}${photo}` : photo} alt="Field report attachment" className="h-28 w-full rounded-lg object-cover" />
                        ))}
                      </div>
                    )}
                  </article>
                ))}
              </div>
            </section>
          )}

          {history.length > 0 ? (
            <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-5 flex items-center gap-2">
                <Clock3 size={18} className="text-emerald-700 dark:text-emerald-300" />
                <h2 className="font-semibold text-slate-900 dark:text-white">History & activity</h2>
              </div>
              <ol className="space-y-0">
                {history.map((item, index) => (
                  <li key={`${String(item.timestamp ?? index)}-${index}`} className="relative flex gap-3 pb-5 last:pb-0">
                    {index < history.length - 1 && <span className="absolute left-[7px] top-5 h-full w-px bg-slate-200 dark:bg-slate-700" />}
                    <span className="relative mt-1 h-4 w-4 shrink-0 rounded-full border-[3px] border-emerald-600 bg-white dark:bg-slate-900" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                          {formatLabel(String(item.action ?? item.status ?? "Updated"))}
                        </p>
                        <time className="text-xs text-slate-400">
                          {formatDetailValue(item.timestamp)}
                        </time>
                      </div>
                      {Boolean(item.details) && (
                        <p className="mt-1 text-sm leading-5 text-slate-600 dark:text-slate-300">
                          {formatDetailValue(item.details)}
                        </p>
                      )}
                      {Boolean(item.changedBy) && (
                        <p className="mt-1 text-xs text-slate-400">
                          Updated by {String(item.changedBy)}
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          ) : (
            <EmptyState
              title="No history entries"
              description="Recorded changes and operational events will appear here as this record is updated."
            />
          )}
        </div>

        <aside className="space-y-5">
          {statusOptions.length > 0 && (
            <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-2">
                <ShieldCheck size={18} className="text-emerald-700 dark:text-emerald-300" />
                <h2 className="font-semibold text-slate-900 dark:text-white">Available actions</h2>
              </div>
              <p className="mt-2 text-xs leading-5 text-slate-500 dark:text-slate-400">
                Status transitions are checked by the server and recorded in the audit history.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {statusOptions.map((status) => (
                  <button
                    key={status}
                    onClick={() => {
                      if (status === "rejected") setShowRejectRequest(true);
                      else if (section === "requests" && status === "assigned") {
                        setShowRequestAssignment(true);
                      }
                      else if (section === "teams" && status === "deployed") setShowTeamDeployment(true);
                      else updateMutation.mutate({ status });
                    }}
                    disabled={updateMutation.isPending}
                    className={`rounded-lg px-3 py-2 text-xs font-semibold transition disabled:opacity-50 ${
                      status === "cancelled"
                        ? "border border-rose-200 text-rose-700 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-300"
                        : "bg-[#153b38] text-white hover:bg-[#1c504b]"
                    }`}
                  >
                    {updateMutation.isPending ? "Saving…" : formatLabel(status)}
                  </button>
                ))}
              </div>
              {showRejectRequest && section === "requests" && (
                <form className="mt-4 space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800" onSubmit={handleRequestRejection}>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Reason for rejecting this request
                    <textarea required minLength={5} maxLength={1000} value={requestRejectionReason} onChange={(event) => setRequestRejectionReason(event.target.value)} className="mt-1.5 min-h-20 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
                  </label>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => setShowRejectRequest(false)} className="h-9 flex-1 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300">Cancel</button>
                    <button type="submit" disabled={updateMutation.isPending} className="h-9 flex-1 rounded-lg bg-rose-700 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-50">Confirm rejection</button>
                  </div>
                </form>
              )}
              {showRequestAssignment && section === "requests" && (
                <form className="mt-4 space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800" onSubmit={handleRequestAssignment}>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Assign to organization
                    <select
                      required
                      value={requestOrganizationId}
                      onChange={(event) => setRequestOrganizationId(event.target.value)}
                      disabled={requestOrganizationsQuery.isPending || requestOrganizationsQuery.isError}
                      className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                    >
                      <option value="">
                        {requestOrganizationsQuery.isPending
                          ? "Loading organizations…"
                          : "Select an active organization"}
                      </option>
                      {(requestOrganizationsQuery.data?.data ?? []).map((organization) => (
                        <option key={getId(organization)} value={getId(organization)}>
                          {String(organization.name ?? "Organization")}
                          {organization.region ? ` · ${String(organization.region)}` : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                  {requestOrganizationsQuery.error && (
                    <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">
                      {requestOrganizationsQuery.error.message}
                    </p>
                  )}
                  {!requestOrganizationsQuery.isPending &&
                    !requestOrganizationsQuery.error &&
                    requestOrganizationsQuery.data?.data.length === 0 && (
                      <p className="text-xs text-amber-700 dark:text-amber-300">
                        Create or activate an organization before assigning this request.
                      </p>
                    )}
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setShowRequestAssignment(false)}
                      className="h-9 flex-1 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={updateMutation.isPending || requestOrganizationsQuery.isPending}
                      className="h-9 flex-1 rounded-lg bg-[#153b38] text-xs font-semibold text-white hover:bg-[#1c504b] disabled:opacity-50"
                    >
                      Assign request
                    </button>
                  </div>
                </form>
              )}
              {showTeamDeployment && section === "teams" && (
                <form className="mt-4 space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800" onSubmit={handleTeamDeployment}>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Assign to incident
                    <select required value={teamIncidentId} onChange={(event) => setTeamIncidentId(event.target.value)} disabled={teamIncidentQuery.isPending} className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950">
                      <option value="">{teamIncidentQuery.isPending ? "Loading incidents…" : "Select an incident"}</option>
                      {(teamIncidentQuery.data?.data ?? [])
                        .filter((incident) => !["resolved", "closed"].includes(String(incident.status)))
                        .map((incident) => (
                          <option key={getId(incident)} value={getId(incident)}>
                            {String(incident.title ?? "Incident")} · {String(incident.status ?? "unknown")}
                          </option>
                        ))}
                    </select>
                  </label>
                  {teamIncidentQuery.error && <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">{teamIncidentQuery.error.message}</p>}
                  {!teamIncidentQuery.isPending && !teamIncidentQuery.error && teamIncidentQuery.data?.data.length === 0 && (
                    <p className="text-xs text-amber-700 dark:text-amber-300">No incident records are available for deployment.</p>
                  )}
                  <button type="submit" disabled={updateMutation.isPending || teamIncidentQuery.isPending} className="h-9 w-full rounded-lg bg-[#153b38] text-xs font-semibold text-white hover:bg-[#1c504b] disabled:opacity-50">
                    Confirm deployment
                  </button>
                </form>
              )}
            </section>
          )}

          {canManageAccess && (
            <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-2">
                <ShieldCheck size={18} className="text-emerald-700 dark:text-emerald-300" />
                <h2 className="font-semibold text-slate-900 dark:text-white">Manage account access</h2>
              </div>
              <p className="mt-2 text-xs leading-5 text-slate-500 dark:text-slate-400">
                Role and account changes take effect immediately. The server prevents accidental lockout of the last administrator.
              </p>
              <form className="mt-4 space-y-3" onSubmit={handleAccessUpdate}>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Account role
                  <select name="role" defaultValue={String(record.role ?? "citizen")} className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950">
                    {userRoles.map((role) => <option key={role} value={role}>{formatLabel(role)}</option>)}
                  </select>
                </label>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Organization assignment
                  <ReferenceSelect
                    name="organizationId"
                    label="organization"
                    reference={{
                      endpoint: "/organizations?limit=100",
                      labelKeys: ["name", "region", "status"],
                    }}
                    token={token}
                    className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                    defaultValue={typeof record.organizationId === "string" ? record.organizationId : ""}
                    emptyLabel="No organization assigned"
                  />
                </label>
                <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
                  <input name="isActive" type="checkbox" defaultChecked={record.isActive !== false} className="h-4 w-4 rounded border-slate-300 accent-emerald-700" />
                  Account is active
                </label>
                <button type="submit" disabled={updateAccessMutation.isPending} className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#153b38] px-4 text-sm font-semibold text-white hover:bg-[#1c504b] disabled:opacity-50">
                  {updateAccessMutation.isPending && <RefreshCw size={15} className="animate-spin" />}
                  Save access changes
                </button>
              </form>
            </section>
          )}

          {canIssueQr && (
            <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-2">
                <QrCode size={18} className="text-emerald-700 dark:text-emerald-300" />
                <h2 className="font-semibold text-slate-900 dark:text-white">Delivery verification</h2>
              </div>
              <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">
                Create a one-time QR code for this in-transit allocation. It expires after 24 hours.
              </p>
              {qrData?.qrCodeDataUrl ? (
                <div className="mt-4 rounded-xl border border-slate-200 p-4 text-center dark:border-slate-700">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={qrData.qrCodeDataUrl}
                    alt="One-time delivery verification QR"
                    className="mx-auto h-52 w-52 object-contain"
                  />
                  {qrData.expiresAt && (
                    <p className="mt-2 text-xs text-slate-500">
                      Expires {formatDetailValue(qrData.expiresAt)}
                    </p>
                  )}
                  <p className="mt-2 text-xs text-slate-500">
                    Ask the recipient to scan this code to confirm delivery.
                  </p>
                </div>
              ) : (
                <button
                  onClick={() => qrMutation.mutate()}
                  disabled={qrMutation.isPending}
                  className="mt-4 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#153b38] px-4 text-sm font-semibold text-white hover:bg-[#1c504b] disabled:opacity-50"
                >
                  {qrMutation.isPending ? <RefreshCw size={16} className="animate-spin" /> : <QrCode size={16} />}
                  Generate verification QR
                </button>
              )}
            </section>
          )}

          {canSubmitTaskReport && (
            <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-3 flex items-center gap-2">
                <FileText size={18} className="text-emerald-700 dark:text-emerald-300" />
                <h2 className="font-semibold text-slate-900 dark:text-white">Submit field report</h2>
              </div>
              <form className="space-y-3" onSubmit={handleTaskReport}>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Progress and observations
                  <textarea
                    required
                    minLength={5}
                    maxLength={3000}
                    value={taskReport}
                    onChange={(event) => setTaskReport(event.target.value)}
                    className="mt-1.5 min-h-24 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-slate-950"
                  />
                </label>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Attach photos (up to 10, 5 MB each)
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    onChange={(event) => setReportFiles(Array.from(event.target.files ?? []))}
                    className="mt-1.5 block w-full text-xs text-slate-500 file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-50 file:px-3 file:py-2 file:font-semibold file:text-emerald-800 dark:file:bg-emerald-950 dark:file:text-emerald-200"
                  />
                </label>
                <button
                  type="submit"
                  disabled={submitTaskReport.isPending}
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#153b38] px-4 text-sm font-semibold text-white hover:bg-[#1c504b] disabled:opacity-50"
                >
                  {submitTaskReport.isPending && <RefreshCw size={15} className="animate-spin" />}
                  Submit report
                </button>
              </form>
            </section>
          )}

          {canRecordResourceMovement && (
            <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-3 flex items-center gap-2">
                <PackageCheck size={18} className="text-emerald-700 dark:text-emerald-300" />
                <h2 className="font-semibold text-slate-900 dark:text-white">Record stock movement</h2>
              </div>
              <form className="space-y-3" onSubmit={handleMovement}>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Movement
                  <select value={movementType} onChange={(event) => setMovementType(event.target.value as "restock" | "withdrawal")} className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950">
                    <option value="restock">Restock inventory</option>
                    <option value="withdrawal">Withdraw for operations</option>
                  </select>
                </label>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Quantity
                  <input required type="number" min="1" step="1" value={movementQuantity} onChange={(event) => setMovementQuantity(event.target.value)} className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950" />
                </label>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Reason
                  <textarea required minLength={3} maxLength={500} value={movementReason} onChange={(event) => setMovementReason(event.target.value)} className="mt-1.5 min-h-20 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
                </label>
                <button type="submit" disabled={submitResourceMovement.isPending} className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#153b38] px-4 text-sm font-semibold text-white hover:bg-[#1c504b] disabled:opacity-50">
                  {submitResourceMovement.isPending && <RefreshCw size={15} className="animate-spin" />}
                  Save movement
                </button>
              </form>
            </section>
          )}

          {canReportOccupancy && (
            <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-3 flex items-center gap-2">
                <Users size={18} className="text-emerald-700 dark:text-emerald-300" />
                <h2 className="font-semibold text-slate-900 dark:text-white">Report occupancy change</h2>
              </div>
              <p className="mb-3 text-xs leading-5 text-slate-500 dark:text-slate-400">
                Use a positive number for arrivals and a negative number for departures.
              </p>
              <form className="space-y-3" onSubmit={handleOccupancy}>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  People (+ arrival / − departure)
                  <input required type="number" step="1" min="-10000" max="10000" value={occupancyChange} onChange={(event) => setOccupancyChange(event.target.value)} className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950" />
                </label>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Reason
                  <textarea required minLength={3} maxLength={500} value={occupancyReason} onChange={(event) => setOccupancyReason(event.target.value)} className="mt-1.5 min-h-20 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
                </label>
                <button type="submit" disabled={submitOccupancyReport.isPending} className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#153b38] px-4 text-sm font-semibold text-white hover:bg-[#1c504b] disabled:opacity-50">
                  {submitOccupancyReport.isPending && <RefreshCw size={15} className="animate-spin" />}
                  Record occupancy
                </button>
              </form>
            </section>
          )}

          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2">
              <PackageCheck size={18} className="text-emerald-700 dark:text-emerald-300" />
              <h2 className="font-semibold text-slate-900 dark:text-white">Integrity notes</h2>
            </div>
            <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">
              Operational changes are validated by the backend. The audit history shown here is read from the saved record.
            </p>
            {Array.isArray(record.volunteerIds) && (
              <p className="mt-3 flex items-start gap-2 text-xs text-slate-500 dark:text-slate-400">
                <Users size={15} className="mt-0.5 shrink-0" />
                {formatNumber(record.volunteerIds.length)} assigned volunteer profiles
              </p>
            )}
          </section>
        </aside>
      </div>
      {showEdit && moduleConfig && canEditRecord && (
        <EditRecordDialog
          config={moduleConfig}
          record={record}
          pending={editMutation.isPending}
          onClose={() => setShowEdit(false)}
          onSubmit={(payload) => editMutation.mutate(payload)}
        />
      )}
    </div>
  );
}
