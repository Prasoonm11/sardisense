"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { RouteCheckpoint } from "@/lib/api";

interface Props {
  checkpoints: RouteCheckpoint[];
}

const RISK_COLORS: Record<string, string> = {
  Good: "#16a34a",
  Moderate: "#d97706",
  Poor: "#ea580c",
  Severe: "#dc2626",
};

export default function RouteMap({ checkpoints }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);

  useEffect(() => {
    if (!containerRef.current || checkpoints.length === 0) return;

    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }

    const map = L.map(containerRef.current, {
      scrollWheelZoom: false,
    });
    mapRef.current = map;

    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 18,
    }).addTo(map);

    const coords: [number, number][] = checkpoints.map((cp) => [cp.lat, cp.lon]);

    for (let i = 0; i < checkpoints.length - 1; i++) {
      const segColor =
        RISK_COLORS[checkpoints[i + 1].risk_level] ||
        RISK_COLORS[checkpoints[i].risk_level] ||
        "#6366f1";
      L.polyline([coords[i], coords[i + 1]], {
        color: segColor,
        weight: 5,
        opacity: 0.85,
        dashArray: checkpoints[i].visibility_m < 1000 ? "8, 8" : undefined,
      }).addTo(map);
    }

    checkpoints.forEach((cp) => {
      const color = RISK_COLORS[cp.risk_level] || "#6366f1";
      L.circleMarker([cp.lat, cp.lon], {
        radius: 10,
        fillColor: color,
        color: "#ffffff",
        weight: 3,
        opacity: 1,
        fillOpacity: 0.95,
      })
        .addTo(map)
        .bindPopup(
          `<div style="font-family:sans-serif;min-width:150px;">
            <strong style="font-size:14px;">${cp.label}</strong><br/>
            <span style="color:#64748b;font-size:11px;">${cp.display_time}</span>
            <hr style="margin:6px 0;border:none;border-top:1px solid #e2e8f0;"/>
            <div style="font-size:12px;line-height:1.6;">
              Temp: <b>${cp.temp_c.toFixed(1)}°C</b><br/>
              Visibility: <b>${Math.round(cp.visibility_m)} m</b><br/>
              US AQI: <b>${Math.round(cp.aqi)}</b> (${cp.risk_level})
            </div>
          </div>`
        );
    });

    const bounds = L.latLngBounds(coords);
    map.fitBounds(bounds, { padding: [40, 40] });

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [checkpoints]);

  return (
    <div
      ref={containerRef}
      className="h-80 w-full overflow-hidden rounded-2xl border border-neutral-200"
    />
  );
}
