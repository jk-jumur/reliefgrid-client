"use client";

import { useEffect } from "react";
import Link from "next/link";
import { latLngBounds } from "leaflet";
import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from "react-leaflet";

export interface MapPoint {
  id: string;
  section: string;
  title: string;
  subtitle: string;
  status?: string;
  latitude: number;
  longitude: number;
  color: string;
}

function FitPoints({ points }: { points: MapPoint[] }) {
  const map = useMap();

  useEffect(() => {
    const bounds = latLngBounds(
      points.map((point) => ({
        lat: point.latitude,
        lng: point.longitude,
      })),
    );
    map.fitBounds(bounds, { padding: [28, 28], maxZoom: 9 });
  }, [map, points]);

  return null;
}

export default function MapCanvas({ points }: { points: MapPoint[] }) {
  const firstPoint = points[0];
  if (!firstPoint) return null;

  return (
    <MapContainer
      center={{ lat: firstPoint.latitude, lng: firstPoint.longitude }}
      zoom={7}
      scrollWheelZoom
      className="h-full min-h-[430px] w-full rounded-2xl"
    >
      <FitPoints points={points} />
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {points.map((point) => (
        <CircleMarker
          key={`${point.section}-${point.id}`}
          center={[point.latitude, point.longitude]}
          radius={point.section === "shelters" ? 9 : 7}
          pathOptions={{
            color: point.color,
            fillColor: point.color,
            fillOpacity: 0.8,
            weight: 2,
          }}
        >
          <Popup>
            <div className="min-w-44 space-y-1">
              <p className="font-semibold">{point.title}</p>
              <p className="text-xs text-slate-600">{point.subtitle}</p>
              {point.status && (
                <p className="text-xs capitalize text-slate-500">
                  {point.status.replaceAll("_", " ")}
                </p>
              )}
              <Link
                href={`/${point.section}/${point.id}`}
                className="inline-flex pt-1 text-xs font-semibold text-emerald-800 underline"
              >
                View record
              </Link>
            </div>
          </Popup>
        </CircleMarker>
      ))}
    </MapContainer>
  );
}
