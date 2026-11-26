"use client";

import { useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { KeyRound, UserRound } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/ui";
import { authFetch } from "@/lib/api";
import { formatLabel, titleInitials } from "@/lib/format";
import { useAuth, type AuthUser } from "@/lib/auth-context";

export default function ProfilePage() {
  const { user, refreshSession } = useAuth();
  if (!user) return null;
  return <ProfileEditor key={user.id} user={user} refreshSession={refreshSession} />;
}

function ProfileEditor({
  user,
  refreshSession,
}: {
  user: AuthUser;
  refreshSession: () => Promise<void>;
}) {
  const [name, setName] = useState(user.name ?? "");
  const [phone, setPhone] = useState(user.phone ?? "");
  const updateMutation = useMutation({
    mutationFn: () =>
      authFetch("/update-user", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim() || "",
        }),
      }),
    onSuccess: async () => {
      await refreshSession();
      toast.success("Profile updated.");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (phone.trim() && !/^\+[1-9]\d{7,14}$/.test(phone.trim())) {
      toast.error("Enter a phone number in international E.164 format, such as +8801XXXXXXXXX.");
      return;
    }
    updateMutation.mutate();
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Personal account"
        title="Profile settings"
        description="Manage the account identity associated with your ReliefGrid workspace."
      />

      <section className="grid gap-5 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
        <article className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-4">
            <span className="grid h-14 w-14 place-items-center rounded-2xl bg-emerald-100 text-lg font-bold text-emerald-900 dark:bg-emerald-900 dark:text-emerald-100">
              {titleInitials(user.name || user.email)}
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-lg font-semibold text-slate-900 dark:text-white">{user.name || "ReliefGrid member"}</h2>
              <p className="truncate text-sm text-slate-500 dark:text-slate-400">{user.email}</p>
            </div>
          </div>
          <div className="mt-6 space-y-4 border-t border-slate-100 pt-5 dark:border-slate-800">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Account role</p>
              <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-100">{formatLabel(user.role)}</p>
            </div>
            {user.organizationId && (
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Organization ID</p>
                <p className="mt-1 break-all text-sm text-slate-700 dark:text-slate-200">{user.organizationId}</p>
              </div>
            )}
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Account ID</p>
              <p className="mt-1 break-all text-xs text-slate-500 dark:text-slate-400">{user.id}</p>
            </div>
          </div>
        </article>

        <article className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-5 flex items-center gap-2">
            <UserRound size={18} className="text-emerald-700 dark:text-emerald-300" />
            <h2 className="font-semibold text-slate-900 dark:text-white">Profile information</h2>
          </div>
          <form onSubmit={submit} className="space-y-4">
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
              Display name
              <input required minLength={2} maxLength={100} value={name} onChange={(event) => setName(event.target.value)} className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-slate-950" />
            </label>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
              Email address
              <input value={user.email} disabled className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-800" />
              <span className="mt-1 block text-xs font-normal text-slate-500">Email changes are managed through the authentication service.</span>
            </label>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
              Phone number for SMS alerts (optional)
              <input
                type="tel"
                autoComplete="tel"
                inputMode="tel"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                pattern="\\+[1-9][0-9]{7,14}"
                className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-slate-950"
              />
              <span className="mt-1 block text-xs font-normal text-slate-500">Use international format. Email notifications do not require a phone number.</span>
            </label>
            <button type="submit" disabled={updateMutation.isPending || (name.trim() === (user.name ?? "") && phone.trim() === (user.phone ?? ""))} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#153b38] px-4 text-sm font-semibold text-white hover:bg-[#1c504b] disabled:opacity-50">
              <UserRound size={15} />
              {updateMutation.isPending ? "Saving…" : "Save profile"}
            </button>
          </form>
          <div className="mt-6 flex items-start gap-3 rounded-xl bg-slate-50 p-4 text-xs leading-5 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            <KeyRound size={16} className="mt-0.5 shrink-0 text-slate-500" />
            <p>Your role and organization access are controlled by an administrator. Contact your coordinator if you believe your access is incorrect.</p>
          </div>
        </article>
      </section>
    </div>
  );
}
