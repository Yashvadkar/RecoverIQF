"use client";

import "leaflet/dist/leaflet.css";
import { MapContainer, CircleMarker, Popup, TileLayer } from "react-leaflet";
import type { SuggestVisitCase } from "./agent-visit-suggestions";

export function SuggestVisitsMap({
  cases,
  origin,
}: {
  cases: SuggestVisitCase[];
  origin: { lat: number; lng: number } | null;
}) {
  const first = cases[0];
  const center: [number, number] = origin
    ? [origin.lat, origin.lng]
    : first && first.lat !== null && first.lng !== null
      ? [first.lat, first.lng]
      : [19.076, 72.8777];

  return (
    <div className="h-72 w-full overflow-hidden rounded-xl border border-border">
      <MapContainer
        center={center}
        zoom={11}
        scrollWheelZoom={false}
        className="h-full w-full"
      >
        <TileLayer
          attribution="&copy; OpenStreetMap contributors"
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {cases.map((c) => {
          if (c.lat === null || c.lng === null) return null;
          return (
            <CircleMarker
              key={c.case_id}
              center={[c.lat, c.lng]}
              radius={8}
              pathOptions={{
                color: "#163329",
                fillColor: "#526438",
                fillOpacity: 0.8,
              }}
            >
              <Popup>
                <div className="text-xs">
                  <p className="font-semibold">{c.masked_name}</p>
                  <p>{c.area ?? c.pincode ?? "Approximate area"}</p>
                  <p className="text-muted-foreground">
                    Approximate area, not the borrower&apos;s address
                  </p>
                </div>
              </Popup>
            </CircleMarker>
          );
        })}
      </MapContainer>
    </div>
  );
}
