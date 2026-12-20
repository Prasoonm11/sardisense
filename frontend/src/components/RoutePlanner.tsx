"use client";

import { useState, useSyncExternalStore } from "react";
import { ArrowRight, CalendarClock, Eye, Wind, Thermometer, Navigation } from "lucide-react";
import { fetchRouteForecast, type RouteForecast } from "@/lib/api";

const ROUTE_CITIES = [
  { key: "jaipur", label: "Jaipur" },
  { key: "delhi", label: "New Delhi" },
  { key: "chandigarh", label: "Chandigarh" },
  { key: "churu", label: "Churu" },
  { key: "udaipur", label: "Udaipur" },
  { key: "jodhpur", label: "Jodhpur" },
  { key: "agra", label: "Agra" },
];

const BADGE_STYLES: Record<string, string> = {
  Good: "bg-emerald-100 text-emerald-800",
  Moderate: "bg-amber-100 text-amber-800",
  Poor: "bg-orange-100 text-orange-800",
  Severe: "bg-red-100 text-red-800",
};

function defaultDepartureTime() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(7, 0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:00`;
}

let cachedDefaultDeparture: string | null = null;

function getClientDefaultDeparture() {
  if (cachedDefaultDeparture === null) {
    cachedDefaultDeparture = defaultDepartureTime();
  }
  return cachedDefaultDeparture;
}

const emptySubscribe = () => () => {};

export default function RoutePlanner() {
  const defaultDeparture = useSyncExternalStore(
    emptySubscribe,
    getClientDefaultDeparture,
    () => ""
  );
  const [origin, setOrigin] = useState("jaipur");
  const [destination, setDestination] = useState("delhi");
  const [customDepartureTime, setCustomDepartureTime] = useState<string | null>(null);
  const departureTime = customDepartureTime ?? defaultDeparture;
  const [result, setResult] = useState<RouteForecast | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleCheckRoute(e: React.FormEvent) {
    e.preventDefault();
    if (origin === destination) {
      setError("Please choose two different cities.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const data = await fetchRouteForecast(
        origin,
        destination,
        departureTime || defaultDepartureTime()
      );
      setResult(data);
    } catch {
      setError("Could not load route forecast. Check your API URL or date range (next 3 days).");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section id="routes" className="mx-auto max-w-7xl px-6 pb-14 sm:px-10">
      <div className="rounded-[2rem] bg-white p-7 shadow-sm sm:p-9">
        <div className="mb-6 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-neutral-400">
              Inter-City Travel
            </p>
            <h2 className="mt-1 text-3xl font-bold tracking-tight text-neutral-900">
              Plan a Safe Route
            </h2>
          </div>
          <p className="text-sm text-neutral-500">
            Check fog visibility &amp; AQI for any upcoming departure time
          </p>
        </div>

        <form onSubmit={handleCheckRoute} className="grid gap-3 md:grid-cols-12">
          <div className="md:col-span-3">
            <label className="mb-1.5 block text-xs font-semibold text-neutral-500">
              From
            </label>
            <select
              value={origin}
              onChange={(e) => setOrigin(e.target.value)}
              className="w-full rounded-2xl border border-neutral-200 bg-[#F9F9F7] px-4 py-3 text-base font-medium text-neutral-900 outline-none focus:border-neutral-900"
            >
              {ROUTE_CITIES.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <label className="mb-1.5 block text-xs font-semibold text-neutral-500">
              To
            </label>
            <select
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              className="w-full rounded-2xl border border-neutral-200 bg-[#F9F9F7] px-4 py-3 text-base font-medium text-neutral-900 outline-none focus:border-neutral-900"
            >
              {ROUTE_CITIES.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-4">
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-neutral-500">
              <CalendarClock className="h-3.5 w-3.5" /> Departure Date &amp; Time
            </label>
            <input
              type="datetime-local"
              value={departureTime}
              onChange={(e) => setCustomDepartureTime(e.target.value)}
              className="w-full rounded-2xl border border-neutral-200 bg-[#F9F9F7] px-4 py-3 text-base font-medium text-neutral-900 outline-none focus:border-neutral-900"
            />
          </div>

          <div className="flex items-end md:col-span-2">
            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-neutral-900 px-5 py-3.5 text-sm font-bold text-white transition hover:bg-neutral-700 disabled:opacity-60"
            >
              <Navigation className="h-4 w-4" />
              {loading ? "Checking..." : "Check"}
            </button>
          </div>
        </form>

        {error && (
          <p className="mt-4 rounded-xl bg-red-50 px-4 py-2.5 text-sm font-medium text-red-700">
            {error}
          </p>
        )}

        {result && (
          <div className="mt-8 border-t border-neutral-100 pt-7">
            <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2 text-lg font-bold text-neutral-900">
                <span>{result.origin}</span>
                <ArrowRight className="h-4 w-4 text-neutral-400" />
                <span>{result.destination}</span>
              </div>
              <div className="flex flex-wrap gap-3 text-sm font-semibold">
                <span className="rounded-full bg-neutral-100 px-4 py-1.5 text-neutral-800">
                  Route Score: {result.route_score}/100
                </span>
                <span className="rounded-full bg-blue-50 px-4 py-1.5 text-blue-800">
                  Lowest Visibility: {Math.round(result.worst_visibility_m)}m
                </span>
                <span className="rounded-full bg-amber-50 px-4 py-1.5 text-amber-800">
                  Avg AQI: {Math.round(result.avg_aqi)}
                </span>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              {result.checkpoints.map((cp) => (
                <div
                  key={cp.label}
                  className="rounded-2xl border border-neutral-100 bg-[#F9F9F7] p-5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-bold text-neutral-900">
                      {cp.label}
                    </h3>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-bold ${
                        BADGE_STYLES[cp.risk_level] || BADGE_STYLES.Moderate
                      }`}
                    >
                      {cp.risk_level}
                    </span>
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-2 text-sm">
                    <div>
                      <p className="flex items-center gap-1 text-xs text-neutral-500">
                        <Thermometer className="h-3.5 w-3.5" /> Temp
                      </p>
                      <p className="mt-0.5 font-bold text-neutral-900">
                        {cp.temp_c.toFixed(1)}°C
                      </p>
                    </div>
                    <div>
                      <p className="flex items-center gap-1 text-xs text-neutral-500">
                        <Eye className="h-3.5 w-3.5" /> Vis
                      </p>
                      <p className="mt-0.5 font-bold text-neutral-900">
                        {Math.round(cp.visibility_m)}m
                      </p>
                    </div>
                    <div>
                      <p className="flex items-center gap-1 text-xs text-neutral-500">
                        <Wind className="h-3.5 w-3.5" /> AQI
                      </p>
                      <p className="mt-0.5 font-bold text-neutral-900">
                        {Math.round(cp.aqi)}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}