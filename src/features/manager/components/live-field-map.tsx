"use client";

import "leaflet/dist/leaflet.css";
import { CircleMarker, MapContainer, Popup, TileLayer } from "react-leaflet";
import type { LiveFieldActivityRow } from "@/features/manager/queries";
import { formatDateTimeIST, formatMaskedValue } from "@/lib/format";

interface LiveFieldMapProps {
  items: LiveFieldActivityRow[];
}

export function LiveFieldMap({ items }: LiveFieldMapProps) {
  const withCoords = items.filter(
    (i) => typeof i.lat === "number" && typeof i.lng === "number"
  );

  const center: [number, number] =
    withCoords.length > 0
      ? [withCoords[0].lat!, withCoords[0].lng!]
      : [18.5204, 73.8567]; // Pune default

  return (
    <div className="h-80 w-full overflow-hidden rounded-xl border border-border bg-card">
      <MapContainer
        center={center}
        zoom={11}
        scrollWheelZoom={false}
        className="h-full w-full"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {withCoords.map((item) => (
          <CircleMarker
            key={item.id}
            center={[item.lat!, item.lng!]}
            radius={8}
            pathOptions={{
              color: "#1b5e63",
              fillColor: "#1b5e63",
              fillOpacity: 0.75,
            }}
          >
            <Popup>
              <div className="space-y-0.5 text-xs">
                <p className="font-semibold">{item.agent_name ?? "Agent"}</p>
                <p>{formatMaskedValue(item.account_masked)}</p>
                <p className="capitalize">
                  {(item.outcome ?? "visit").replaceAll("_", " ")}
                </p>
                <p>{formatDateTimeIST(item.checked_in_at)}</p>
              </div>
            </Popup>
          </CircleMarker>
        ))}
      </MapContainer>
    </div>
  );
}
