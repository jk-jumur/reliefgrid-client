"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Camera, CheckCircle2, QrCode, ScanLine, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

import { PageHeader, StatusBadge } from "@/components/ui";
import { apiFetch, type ApiEnvelope } from "@/lib/api";
import { formatNumber } from "@/lib/format";
import { useAuth } from "@/lib/auth-context";

interface DeliveredAllocation {
  _id?: string;
  status: string;
  allocationQuantity: number;
  resourceId: string;
  emergencyRequestId: string;
  updatedAt?: string;
}

export default function VerifyDeliveryPage() {
  const { token } = useAuth();
  const queryClient = useQueryClient();
  const [verificationToken, setVerificationToken] = useState("");
  const [scannerOpen, setScannerOpen] = useState(false);
  const [verified, setVerified] = useState<DeliveredAllocation | null>(null);
  const submittedTokens = useRef(new Set<string>());

  const verificationMutation = useMutation({
    mutationFn: (tokenValue: string) =>
      apiFetch<ApiEnvelope<DeliveredAllocation>>("/resource-allocations/verify-delivery", token!, {
        method: "POST",
        body: JSON.stringify({ token: tokenValue }),
      }),
    onSuccess: async (response) => {
      setVerified(response.data);
      setVerificationToken("");
      setScannerOpen(false);
      submittedTokens.current.clear();
      await queryClient.invalidateQueries({ queryKey: ["module-records", "allocations"] });
      toast.success("Delivery confirmed. The allocation and inventory records are updated.");
    },
    onError: (error: Error) => {
      submittedTokens.current.clear();
      toast.error(error.message);
    },
  });
  const submitVerification = verificationMutation.mutate;

  const verify = useCallback((value: string) => {
    const trimmed = value.trim();
    if (!trimmed) {
      toast.error("Scan a delivery QR code or enter its verification token.");
      return;
    }
    if (submittedTokens.current.has(trimmed)) return;
    submittedTokens.current.add(trimmed);
    submitVerification(trimmed);
  }, [submitVerification]);

  useEffect(() => {
    if (!scannerOpen) return;
    let scanner: import("html5-qrcode").Html5Qrcode | undefined;
    let disposed = false;
    void import("html5-qrcode")
      .then(async ({ Html5Qrcode }) => {
        if (disposed) return;
        scanner = new Html5Qrcode("delivery-qr-reader");
        try {
          await scanner.start(
            { facingMode: "environment" },
            { fps: 10, qrbox: { width: 240, height: 240 } },
            (decodedText) => {
              if (!disposed) {
                setVerificationToken(decodedText);
                setScannerOpen(false);
                verify(decodedText);
              }
            },
            () => undefined,
          );
          if (disposed && scanner.isScanning) await scanner.stop();
        } catch (error) {
          if (!disposed) {
            toast.error(error instanceof Error ? error.message : "Could not start the camera scanner.");
            setScannerOpen(false);
          }
        }
      })
      .catch((error: unknown) => {
        if (!disposed) {
          toast.error(error instanceof Error ? error.message : "QR scanner is unavailable.");
          setScannerOpen(false);
        }
      });
    return () => {
      disposed = true;
      if (scanner?.isScanning) {
        void scanner.stop().catch((error: unknown) => {
          console.error("Could not stop the QR scanner:", error);
        });
      }
    };
  }, [scannerOpen, verify]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    verify(verificationToken);
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader
        eyebrow="Distribution accountability"
        title="Verify a delivery"
        description="Scan the recipient’s one-time delivery QR code to confirm handover and update the allocation record."
      />

      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-7 dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
          <QrCode size={25} />
        </div>
        <h2 className="mt-4 text-center text-lg font-semibold text-slate-900 dark:text-white">One-time QR verification</h2>
        <p className="mx-auto mt-2 max-w-xl text-center text-sm leading-6 text-slate-500 dark:text-slate-400">
          A successful scan records the delivery, updates distribution totals, and prevents the code from being reused. Codes expire after 24 hours.
        </p>

        <div className="mx-auto mt-6 max-w-md space-y-3">
          {scannerOpen ? (
            <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700">
              <div id="delivery-qr-reader" className="min-h-72 w-full" />
              <button type="button" onClick={() => setScannerOpen(false)} className="w-full border-t border-slate-200 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
                Close camera
              </button>
            </div>
          ) : (
            <button type="button" onClick={() => setScannerOpen(true)} disabled={verificationMutation.isPending} className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#153b38] px-4 text-sm font-semibold text-white hover:bg-[#1c504b] disabled:opacity-50">
              <Camera size={17} />
              Scan with camera
            </button>
          )}
          <div className="flex items-center gap-3 text-xs text-slate-400">
            <span className="h-px flex-1 bg-slate-200 dark:bg-slate-700" />
            or enter token
            <span className="h-px flex-1 bg-slate-200 dark:bg-slate-700" />
          </div>
          <form onSubmit={submit} className="space-y-3">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Verification token
              <input
                required
                value={verificationToken}
                onChange={(event) => setVerificationToken(event.target.value)}
                autoComplete="off"
                placeholder="Paste the one-time token"
                className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-slate-950"
              />
            </label>
            <button type="submit" disabled={verificationMutation.isPending} className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
              <ScanLine size={16} />
              {verificationMutation.isPending ? "Verifying delivery…" : "Verify delivery"}
            </button>
          </form>
        </div>
      </section>

      {verified && (
        <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 dark:border-emerald-900 dark:bg-emerald-950/30">
          <div className="flex items-start gap-3">
            <CheckCircle2 size={21} className="mt-0.5 shrink-0 text-emerald-700 dark:text-emerald-300" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-semibold text-emerald-950 dark:text-emerald-100">Delivery confirmed</h2>
                <StatusBadge value={verified.status} />
              </div>
              <p className="mt-2 text-sm leading-6 text-emerald-900 dark:text-emerald-200">
                {formatNumber(verified.allocationQuantity)} units have been recorded as delivered.
              </p>
              <div className="mt-3 flex flex-wrap gap-4 text-xs text-emerald-800 dark:text-emerald-300">
                <span>Allocation: {verified._id ?? "Confirmed"}</span>
                {verified._id && <Link href={`/allocations/${verified._id}`} className="font-semibold underline">View allocation</Link>}
              </div>
            </div>
          </div>
        </section>
      )}

      <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs leading-5 text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
        <ShieldCheck size={17} className="mt-0.5 shrink-0 text-slate-500" />
        <p>Only a valid, unexpired token for an in-transit allocation can be used. The server verifies access and records inventory changes atomically.</p>
      </div>
    </div>
  );
}
