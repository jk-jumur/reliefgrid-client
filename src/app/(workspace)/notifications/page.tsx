"use client";

import Link from "next/link";
import { useMemo } from "react";
import { Bell, CheckCheck, Mail, MessageSquareText, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/ui";
import { apiFetch, type ApiEnvelope } from "@/lib/api";
import { formatDate, formatLabel } from "@/lib/format";
import { useAuth } from "@/lib/auth-context";

interface NotificationRecord {
  notificationId: string;
  type: string;
  title: string;
  message: string;
  entityType: string;
  entityId: string;
  timestamp: string;
  readAt: string | null;
  deliveryStatus?: Partial<Record<"email" | "sms", NotificationDeliveryStatus>>;
}

interface NotificationDeliveryStatus {
  status: "sending" | "sent" | "failed";
  attempts: number;
  lastError?: string;
}

interface DeliveryResponse {
  channel: "email" | "sms";
  status: "sent" | "failed";
  error?: string;
}

function notificationHref(notification: NotificationRecord): string | null {
  const sectionByType: Record<string, string> = {
    incident: "incidents",
    emergency_request: "requests",
    resource: "resources",
    allocation: "allocations",
    shelter: "shelters",
    task: "tasks",
  };
  const section = sectionByType[notification.entityType];
  return section ? `/${section}/${encodeURIComponent(notification.entityId)}` : null;
}

export default function NotificationsPage() {
  const { token, user } = useAuth();
  const queryClient = useQueryClient();
  const notificationsQuery = useQuery({
    queryKey: ["notifications", token],
    queryFn: () =>
      apiFetch<ApiEnvelope<NotificationRecord[]>>("/notifications", token!),
    enabled: Boolean(token),
    refetchInterval: 60_000,
  });

  const readMutation = useMutation({
    mutationFn: (notificationId: string) =>
      apiFetch<ApiEnvelope<unknown>>(
        `/notifications/${encodeURIComponent(notificationId)}/read`,
        token!,
        { method: "PATCH" },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["notifications", token] });
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const deliveryMutation = useMutation({
    mutationFn: ({
      notificationId,
      channel,
    }: {
      notificationId: string;
      channel: "email" | "sms";
    }) =>
      apiFetch<ApiEnvelope<DeliveryResponse[]>>(
        `/notifications/${encodeURIComponent(notificationId)}/deliver`,
        token!,
        {
          method: "POST",
          body: JSON.stringify({ channels: [channel] }),
        },
      ),
    onSuccess: async (response) => {
      await queryClient.invalidateQueries({ queryKey: ["notifications", token] });
      const failed = response.data.filter((result) => result.status === "failed");
      if (failed.length) {
        toast.error(failed.map((result) => result.error ?? `${result.channel} delivery failed`).join(" "));
      } else {
        toast.success("Notification delivered successfully.");
      }
    },
    onError: (error: Error) => toast.error(error.message),
  });

  function deliveryActionLabel(status?: NotificationDeliveryStatus): string {
    if (!status) return "Send";
    if (status.status === "sent") return "Sent";
    if (status.status === "sending") return "Sending…";
    return status.attempts >= 3 ? "Retry limit reached" : "Retry";
  }

  const items = useMemo(
    () => notificationsQuery.data?.data ?? [],
    [notificationsQuery.data],
  );
  const unreadCount = items.filter((notification) => !notification.readAt).length;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Action required & updates"
        title="Notifications"
        description="Role-specific operational alerts, assignments, and request updates. Read receipts are saved to your account."
        action={
          <button type="button" onClick={() => void notificationsQuery.refetch()} disabled={notificationsQuery.isFetching} className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
            <RefreshCw size={15} className={notificationsQuery.isFetching ? "animate-spin" : ""} />
            Refresh
          </button>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-5 py-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
            <Bell size={19} />
          </span>
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">{unreadCount} unread {unreadCount === 1 ? "notification" : "notifications"}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">{items.length} current alerts</p>
          </div>
        </div>
        <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
          Updates sync automatically across your workspace
        </p>
      </div>

      {notificationsQuery.isPending ? (
        <LoadingState label="Loading notifications…" />
      ) : notificationsQuery.error ? (
        <ErrorState message={notificationsQuery.error.message} onRetry={() => void notificationsQuery.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState
          title="You're all caught up"
          description="There are no action-required alerts for your account right now. New operational updates will appear here."
          action={<Link href="/dashboard" className="text-sm font-semibold text-emerald-800 dark:text-emerald-300">Return to dashboard</Link>}
        />
      ) : (
        <div className="space-y-3">
          {items.map((notification) => {
            const href = notificationHref(notification);
            return (
              <article key={notification.notificationId} className={`rounded-2xl border bg-white p-4 shadow-sm transition sm:p-5 dark:bg-slate-900 ${notification.readAt ? "border-slate-200/80 dark:border-slate-800" : "border-emerald-200 ring-1 ring-emerald-100 dark:border-emerald-900 dark:ring-emerald-950"}`}>
                <div className="flex items-start gap-3">
                  <span className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${notification.readAt ? "bg-slate-300 dark:bg-slate-600" : "bg-emerald-600"}`} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-slate-900 dark:text-white">{notification.title}</p>
                        <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-300">{notification.message}</p>
                      </div>
                      <time className="whitespace-nowrap text-xs text-slate-400">
                        {formatDate(notification.timestamp, { dateStyle: "medium", timeStyle: "short" })}
                      </time>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                      <span className="text-xs text-slate-500 dark:text-slate-400">{formatLabel(notification.type)}</span>
                      {href && (
                        <Link href={href} className="text-xs font-semibold text-emerald-800 hover:underline dark:text-emerald-300">
                          View related record
                        </Link>
                      )}
                      {!notification.readAt && (
                        <button type="button" onClick={() => readMutation.mutate(notification.notificationId)} disabled={readMutation.isPending} className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-emerald-800 disabled:opacity-50 dark:text-slate-300 dark:hover:text-emerald-300">
                          <CheckCheck size={14} />
                          Mark as read
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          deliveryMutation.mutate({
                            notificationId: notification.notificationId,
                            channel: "email",
                          })
                        }
                        disabled={
                          deliveryMutation.isPending ||
                          notification.deliveryStatus?.email?.status === "sent" ||
                          notification.deliveryStatus?.email?.status === "sending" ||
                          (notification.deliveryStatus?.email?.attempts ?? 0) >= 3
                        }
                        className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-emerald-800 disabled:opacity-50 dark:text-slate-300 dark:hover:text-emerald-300"
                      >
                        <Mail size={14} />
                        {deliveryActionLabel(notification.deliveryStatus?.email)}
                      </button>
                      {user?.phone ? (
                        <button
                          type="button"
                          onClick={() =>
                            deliveryMutation.mutate({
                              notificationId: notification.notificationId,
                              channel: "sms",
                            })
                          }
                          disabled={
                            deliveryMutation.isPending ||
                            notification.deliveryStatus?.sms?.status === "sent" ||
                            notification.deliveryStatus?.sms?.status === "sending" ||
                            (notification.deliveryStatus?.sms?.attempts ?? 0) >= 3
                          }
                          className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-emerald-800 disabled:opacity-50 dark:text-slate-300 dark:hover:text-emerald-300"
                        >
                          <MessageSquareText size={14} />
                          {deliveryActionLabel(notification.deliveryStatus?.sms)}
                        </button>
                      ) : (
                        <Link
                          href="/profile"
                          className="text-xs font-semibold text-slate-500 hover:text-emerald-800 dark:text-slate-400 dark:hover:text-emerald-300"
                        >
                          Add phone to enable SMS
                        </Link>
                      )}
                      {notification.deliveryStatus &&
                        Object.entries(notification.deliveryStatus).map(
                          ([channel, delivery]) => (
                            <span
                              key={channel}
                              className="text-xs text-slate-400"
                              title={delivery?.lastError}
                            >
                              {channel}: {delivery?.status}
                            </span>
                          ),
                        )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
