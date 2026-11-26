"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import {
  ArrowRight,
  Eye,
  EyeOff,
  HeartHandshake,
  LockKeyhole,
  Mail,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";

import { useAuth } from "@/lib/auth-context";

export default function LoginPage() {
  const router = useRouter();
  const { signIn, signUp, isLoading } = useAuth();
  const [mode, setMode] = useState<"sign-in" | "sign-up">("sign-in");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const registering = mode === "sign-up";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);

    try {
      if (registering) {
        await signUp(name.trim(), email.trim(), password);
        toast.success("Your citizen account is ready.");
      } else {
        await signIn(email.trim(), password);
        toast.success("Welcome back to ReliefGrid.");
      }
      router.replace("/dashboard");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Authentication failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#f4f7f6] text-slate-900">
      <div className="mx-auto grid min-h-screen max-w-[1440px] lg:grid-cols-[1.05fr_0.95fr]">
        <section className="relative hidden overflow-hidden bg-[#102c2b] px-12 py-10 text-white lg:flex lg:flex-col lg:justify-between xl:px-20">
          <div className="absolute -left-28 top-44 h-80 w-80 rounded-full border border-white/10" />
          <div className="absolute -bottom-48 -right-20 h-[30rem] w-[30rem] rounded-full bg-emerald-400/10 blur-3xl" />

          <Link href="/login" className="relative z-10 inline-flex w-fit items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-emerald-400 text-[#102c2b]">
              <HeartHandshake size={23} />
            </span>
            <span className="text-xl font-semibold tracking-tight">ReliefGrid</span>
          </Link>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="relative z-10 max-w-xl py-16"
          >
            <span className="mb-6 inline-flex items-center gap-2 rounded-full border border-emerald-300/20 bg-white/5 px-3.5 py-2 text-sm text-emerald-100">
              <span className="h-2 w-2 rounded-full bg-emerald-300" />
              Coordinated response. Stronger communities.
            </span>
            <h1 className="text-4xl font-semibold leading-[1.12] tracking-tight xl:text-6xl">
              When every <span className="text-emerald-300">minute matters,</span>
              <br />
              work as one.
            </h1>
            <p className="mt-6 max-w-lg text-base leading-7 text-slate-300 xl:text-lg">
              Coordinate incidents, emergency requests, resources, shelters, and
              response teams in one trusted operations workspace.
            </p>
            <div className="mt-10 grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-4">
                <ShieldCheck className="mb-3 text-emerald-300" size={21} />
                <p className="font-medium">Role-aware operations</p>
                <p className="mt-1 text-sm text-slate-300">The right teams see the right information.</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-4">
                <HeartHandshake className="mb-3 text-emerald-300" size={21} />
                <p className="font-medium">One coordinated response</p>
                <p className="mt-1 text-sm text-slate-300">Connect people, supplies, and local needs.</p>
              </div>
            </div>
          </motion.div>
          <p className="relative z-10 text-sm text-slate-400">
            Built for the people who show up when it matters.
          </p>
        </section>

        <section className="flex items-center justify-center px-5 py-10 sm:px-8 lg:px-12">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="w-full max-w-md"
          >
            <Link
              href="/login"
              className="mb-10 inline-flex items-center gap-2 text-lg font-semibold text-[#153b38] lg:hidden"
            >
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#153b38] text-emerald-300">
                <HeartHandshake size={20} />
              </span>
              ReliefGrid
            </Link>

            <div className="mb-8">
              <p className="text-sm font-semibold uppercase tracking-[0.16em] text-emerald-700">
                ReliefGrid operations
              </p>
              <h2 className="mt-3 text-3xl font-semibold tracking-tight text-slate-950">
                {registering ? "Create your account" : "Welcome back"}
              </h2>
              <p className="mt-2 leading-6 text-slate-500">
                {registering
                  ? "Join the community response network."
                  : "Sign in to continue to your response workspace."}
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5">
              {registering && (
                <label className="block">
                  <span className="mb-2 block text-sm font-medium text-slate-700">Full name</span>
                  <span className="relative block">
                    <UserRound className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                    <input
                      autoComplete="name"
                      required
                      minLength={2}
                      maxLength={100}
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      placeholder="Your name"
                      className="h-12 w-full rounded-xl border border-slate-200 bg-white pl-11 pr-4 outline-none transition placeholder:text-slate-400 focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10"
                    />
                  </span>
                </label>
              )}

              <label className="block">
                <span className="mb-2 block text-sm font-medium text-slate-700">Email address</span>
                <span className="relative block">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                  <input
                    autoComplete="email"
                    type="email"
                    required
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="you@example.com"
                    className="h-12 w-full rounded-xl border border-slate-200 bg-white pl-11 pr-4 outline-none transition placeholder:text-slate-400 focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10"
                  />
                </span>
              </label>

              <label className="block">
                <span className="mb-2 block text-sm font-medium text-slate-700">Password</span>
                <span className="relative block">
                  <LockKeyhole className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                  <input
                    autoComplete={registering ? "new-password" : "current-password"}
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={8}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="At least 8 characters"
                    className="h-12 w-full rounded-xl border border-slate-200 bg-white pl-11 pr-12 outline-none transition placeholder:text-slate-400 focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </span>
              </label>

              <button
                type="submit"
                disabled={submitting || isLoading}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#153b38] px-4 font-semibold text-white transition hover:bg-[#1c504b] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting
                  ? "Please wait..."
                  : registering
                    ? "Create citizen account"
                    : "Sign in"}
                {!submitting && <ArrowRight size={17} />}
              </button>
            </form>

            <p className="mt-6 text-center text-sm text-slate-500">
              {registering ? "Already have an account?" : "New to ReliefGrid?"}{" "}
              <button
                type="button"
                onClick={() => setMode(registering ? "sign-in" : "sign-up")}
                className="font-semibold text-emerald-800 underline-offset-4 hover:underline"
              >
                {registering ? "Sign in" : "Create an account"}
              </button>
            </p>
            {registering && (
              <p className="mt-4 text-center text-xs leading-5 text-slate-400">
                Public registration creates a citizen account. Operational roles
                are assigned by an administrator.
              </p>
            )}
          </motion.div>
        </section>
      </div>
    </main>
  );
}
