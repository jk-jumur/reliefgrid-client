"use client";

import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { PageHeader } from "@/components/ui";
import { RecordForm } from "@/components/module-workspace";
import { apiFetch, type ApiEnvelope } from "@/lib/api";
import { moduleConfigs } from "@/lib/module-config";
import { useAuth } from "@/lib/auth-context";

type DataRecord = Record<string, unknown>;

export default function CreateIncidentPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { token, user } = useAuth();
  const config = moduleConfigs.incidents;
  const canCreate = Boolean(
    user && config.createRoles?.includes(user.role),
  );
  const createMutation = useMutation({
    mutationFn: (payload: DataRecord) =>
      apiFetch<ApiEnvelope<DataRecord>>(config.endpoint, token!, {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    onSuccess: async (response) => {
      await queryClient.invalidateQueries({
        queryKey: ["module-records", "incidents"],
      });
      toast.success("Incident created successfully.");
      const id = response.data._id ?? response.data.id;
      router.replace(
        typeof id === "string" ? `/incidents/${id}` : "/incidents",
      );
    },
    onError: (error: Error) => {
      toast.error(error.message || "Could not create incident.");
    },
  });

  if (!canCreate) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-lg font-semibold">Incident reporting unavailable</h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          Your account cannot create incident reports.
        </p>
        <Link
          href="/incidents"
          className="mt-4 inline-flex min-h-10 items-center rounded-xl bg-[#153b38] px-4 text-sm font-semibold text-white"
        >
          Return to incidents
        </Link>
      </section>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Emergency operations"
        title="Create an incident"
        description="Report the incident location, impact, severity, and immediate response needs."
      />
      <RecordForm
        config={config}
        presentation="page"
        onClose={() => router.push("/incidents")}
        onSubmit={(payload) => createMutation.mutate(payload)}
        pending={createMutation.isPending}
      />
    </div>
  );
}
