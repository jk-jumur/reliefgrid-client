"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { LocateFixed, Map as MapIcon, MapPin, RefreshCw, Search } from "lucide-react";
import { toast } from "sonner";

import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/ui";
import { apiFetch, type ApiEnvelope } from "@/lib/api";
import { formatNumber } from "@/lib/format";
import { useAuth } from "@/lib/auth-context";
import type { MapPoint } from "./map-canvas";

const MapCanvas = dynamic(() => import("./map-canvas"), {
  ssr: false,
  loading: () => <LoadingState label="Preparing live operations map…" />,
});

interface MapRecord {
  _id?: unknown;
  id?: string;
  title?: string;
  name?: string;
  requestType?: string;
  status?: string;
  location?: string;
  coordinates?: { latitude?: number; longitude?: number };
}

interface MapResponse {
  generatedAt: string;
  incidents: MapRecord[];
  emergencyRequests: MapRecord[];
  shelters: MapRecord[];
  tasks: MapRecord[];
}

interface ShelterMatch extends MapRecord {
  distanceMeters: number;
  availableCapacity: number;
  totalCapacity: number;
  currentOccupancy: number;
  facilities: string[];
}

function recordId(record: MapRecord): string {
  if (typeof record.id === "string") return record.id;
  if (typeof record._id === "string") return record._id;
  if (
    typeof record._id === "object" &&
    record._id !== null &&
    "$oid" in record._id
  ) {
    return String(record._id.$oid);
  }
  return "";
}

function toPoints(data: MapResponse | undefined): MapPoint[] {
  if (!data) return [];
  const collections = [
    { section: "incidents", items: data.incidents, color: "#e11d48" },
    { section: "requests", items: data.emergencyRequests, color: "#f97316" },
    { section: "shelters", items: data.shelters, color: "#059669" },
    { section: "tasks", items: data.tasks, color: "#2563eb" },
  ];
  return collections.flatMap(({ section, items, color }) =>
    items.flatMap((record) => {
      const latitude = record.coordinates?.latitude;
      const longitude = record.coordinates?.longitude;
      const id = recordId(record);
      if (
        !id ||
        typeof latitude !== "number" ||
        typeof longitude !== "number" ||
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude)
      ) {
        return [];
      }
      const title =
        record.title ||
        record.name ||
        (record.requestType ? `${record.requestType} request` : "Response task");
      return [{
        id,
        section,
        title,
        subtitle: record.location || "Location not provided",
        status: record.status,
        latitude,
        longitude,
        color,
      }];
    }),
  );
}

export default function OperationsMapPage() {
  const { token } = useAuth();
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [people, setPeople] = useState("");
  const [nearestEnabled, setNearestEnabled] = useState(false);
  const mapQuery = useQuery({
    queryKey: ["operations-map", token],
    queryFn: () =>
      apiFetch<ApiEnvelope<MapResponse>>("/map/operations?limit=500", token!),
    enabled: Boolean(token),
    refetchInterval: 60_000,
  });
  const nearestQuery = useQuery({
    queryKey: ["nearest-shelters", token, latitude, longitude, people],
    queryFn: () =>
      apiFetch<ApiEnvelope<ShelterMatch[]>>(
        `/shelters/nearest?latitude=${encodeURIComponent(latitude)}&longitude=${encodeURIComponent(longitude)}&people=${encodeURIComponent(people)}`,
        token!,
      ),
    enabled: Boolean(token && nearestEnabled && latitude && longitude),
  });
  const points = useMemo(() => toPoints(mapQuery.data?.data), [mapQuery.data]);
  const counts = mapQuery.data?.data;

  function useCurrentLocation() {
    if (!navigator.geolocation) {
      toast.error("Location access is not available in this browser.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLatitude(String(coords.latitude));
        setLongitude(String(coords.longitude));
        setNearestEnabled(true);
      },
      () => toast.error("Could not access your location. Enter coordinates instead."),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  function findShelters(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNearestEnabled(true);
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Live field operations"
        title="Operations map"
        description="Explore current incidents, open assistance requests, shelters, and active field tasks from authorized live records."
        action={
          <button
            type="button"
            onClick={() => void mapQuery.refetch()}
            disabled={mapQuery.isFetching}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <RefreshCw size={15} className={mapQuery.isFetching ? "animate-spin" : ""} />
            Refresh
          </button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ["Incidents", counts?.incidents.length ?? 0, "#e11d48"],
          ["Open requests", counts?.emergencyRequests.length ?? 0, "#f97316"],
          ["Operational shelters", counts?.shelters.length ?? 0, "#059669"],
          ["Active tasks", counts?.tasks.length ?? 0, "#2563eb"],
        ].map(([label, count, color]) => (
          <div key={String(label)} className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <span className="h-3 w-3 rounded-full" style={{ backgroundColor: color as string }} />
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">{label}</p>
              <p className="text-xl font-semibold text-slate-900 dark:text-white">{formatNumber(Number(count))}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(300px,0.7fr)]">
        <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-2 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          {mapQuery.isPending ? (
            <LoadingState label="Loading authorized map data…" />
          ) : mapQuery.error ? (
            <ErrorState message={mapQuery.error.message} onRetry={() => void mapQuery.refetch()} />
          ) : points.length === 0 ? (
            <EmptyState
              title="No geolocated active records"
              description="There are no active records with map coordinates available to your account yet."
            />
          ) : (
            <div className="h-[min(68vh,720px)] min-h-[430px] overflow-hidden rounded-xl [&_.leaflet-container]:z-0">
              <MapCanvas points={points} />
            </div>
          )}
          {mapQuery.data?.data.generatedAt && (
            <p className="px-3 py-2 text-[11px] text-slate-400">
              Data refreshed {new Date(mapQuery.data.data.generatedAt).toLocaleString()}
            </p>
          )}
        </section>

        <aside className="space-y-5">
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2">
              <MapPin size={18} className="text-emerald-700 dark:text-emerald-300" />
              <h2 className="font-semibold text-slate-900 dark:text-white">Find a nearby shelter</h2>
            </div>
            <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">
              Find active shelters with enough available capacity for your group.
            </p>
            <button type="button" onClick={useCurrentLocation} className="mt-4 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
              <LocateFixed size={16} />
              Use my current location
            </button>
            <form onSubmit={findShelters} className="mt-3 space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Latitude
                  <input required type="number" step="any" min="-90" max="90" value={latitude} onChange={(event) => setLatitude(event.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
                </label>
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Longitude
                  <input required type="number" step="any" min="-180" max="180" value={longitude} onChange={(event) => setLongitude(event.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
                </label>
              </div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                People needing shelter
                <input required type="number" min="1" step="1" value={people} onChange={(event) => setPeople(event.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950" />
              </label>
              <button type="submit" disabled={nearestQuery.isFetching} className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#153b38] px-4 text-sm font-semibold text-white hover:bg-[#1c504b] disabled:opacity-50">
                <Search size={16} />
                Find available shelters
              </button>
            </form>

            {nearestEnabled && nearestQuery.isPending && <p className="mt-4 text-sm text-slate-500">Searching nearby shelters…</p>}
            {nearestQuery.error && <p role="alert" className="mt-4 text-sm text-rose-700 dark:text-rose-300">{nearestQuery.error.message}</p>}
            {nearestQuery.data?.data.length === 0 && (
              <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm leading-5 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                No active shelter currently has enough reported capacity. Contact your local emergency coordinator for guidance.
              </p>
            )}
            {nearestQuery.data?.data && nearestQuery.data.data.length > 0 && (
              <div className="mt-4 space-y-3">
                {nearestQuery.data.data.map((shelter) => (
                  <article key={recordId(shelter)} className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                    <p className="font-semibold text-slate-800 dark:text-slate-100">{shelter.name}</p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{shelter.location}</p>
                    <p className="mt-2 text-xs font-medium text-emerald-800 dark:text-emerald-300">
                      {(shelter.distanceMeters / 1000).toFixed(1)} km · {formatNumber(shelter.availableCapacity)} spaces available
                    </p>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2">
              <MapIcon size={18} className="text-emerald-700 dark:text-emerald-300" />
              <h2 className="font-semibold text-slate-900 dark:text-white">Map key</h2>
            </div>
            <ul className="mt-4 grid grid-cols-2 gap-3 text-xs text-slate-600 dark:text-slate-300">
              {[["#e11d48", "Incidents"], ["#f97316", "Requests"], ["#059669", "Shelters"], ["#2563eb", "Field tasks"]].map(([color, label]) => (
                <li key={label} className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
                  {label}
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
