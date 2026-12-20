"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  Eye,
  Wind,
  Thermometer,
  Shirt,
  Car,
  HeartPulse,
  Bell,
  ArrowUpRight,
} from "lucide-react";
import {
  fetchDashboard,
  fetchDashboardByCoords,
  subscribeAlert,
  type DashboardData,
} from "@/lib/api";
import FogChart from "@/components/FogChart";
import ScoreGauge from "@/components/ScoreGauge";
import CitySearch from "@/components/CitySearch";
import RoutePlanner from "@/components/RoutePlanner";

const STATE_IMAGES: Record<string, string[]> = {
  rajasthan: [
    "https://images.unsplash.com/photo-1599661046289-e31897846e41?auto=format&fit=crop&w=1800&q=80",
    "https://images.unsplash.com/photo-1477587458883-47145ed94245?auto=format&fit=crop&w=1800&q=80",
    "https://images.unsplash.com/photo-1524492412937-b28074a5d7da?auto=format&fit=crop&w=1800&q=80",
  ],
  delhi_ncr: [
    "https://images.unsplash.com/photo-1587474260584-136574528ed5?auto=format&fit=crop&w=1800&q=80",
    "https://images.unsplash.com/photo-1597040663342-45b6af3d91a5?auto=format&fit=crop&w=1800&q=80",
    "https://images.unsplash.com/photo-1548013146-72479768bada?auto=format&fit=crop&w=1800&q=80",
  ],
  punjab_chandigarh: [
    "https://images.unsplash.com/photo-1508739773434-c26b3d09e071?auto=format&fit=crop&w=1800&q=80",
    "https://images.unsplash.com/photo-1609947017136-9daf32a5eb16?auto=format&fit=crop&w=1800&q=80",
    "https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=1800&q=80",
  ],
  up: [
    "https://images.unsplash.com/photo-1564507592333-c60657eea523?auto=format&fit=crop&w=1800&q=80",
    "https://images.unsplash.com/photo-1585135497273-1a86b09fe70e?auto=format&fit=crop&w=1800&q=80",
    "https://images.unsplash.com/photo-1548013146-72479768bada?auto=format&fit=crop&w=1800&q=80",
  ],
  uttarakhand: [
    "https://images.unsplash.com/photo-1626621341517-bbf3d9990a23?auto=format&fit=crop&w=1800&q=80",
    "https://images.unsplash.com/photo-1506905925346-21bda4d32df4?auto=format&fit=crop&w=1800&q=80",
    "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=1800&q=80",
  ],
};

const CITY_STATE_INDEX: Record<string, { state: string; idx: number }> = {
  jaipur: { state: "rajasthan", idx: 0 },
  churu: { state: "rajasthan", idx: 1 },
  udaipur: { state: "rajasthan", idx: 2 },
  jodhpur: { state: "rajasthan", idx: 0 },
  ajmer: { state: "rajasthan", idx: 1 },
  bikaner: { state: "rajasthan", idx: 2 },
  kota: { state: "rajasthan", idx: 0 },
  delhi: { state: "delhi_ncr", idx: 0 },
  gurugram: { state: "delhi_ncr", idx: 1 },
  noida: { state: "delhi_ncr", idx: 2 },
  chandigarh: { state: "punjab_chandigarh", idx: 0 },
  amritsar: { state: "punjab_chandigarh", idx: 1 },
  agra: { state: "up", idx: 0 },
  lucknow: { state: "up", idx: 1 },
  dehradun: { state: "uttarakhand", idx: 0 },
};

const CITY_ALIASES: Record<string, string> = {
  "new delhi": "delhi",
  "new-delhi": "delhi",
  gurgaon: "gurugram",
};

const STATE_NAME_MAP: Record<string, string> = {
  rajasthan: "rajasthan",
  delhi: "delhi_ncr",
  "national capital territory of delhi": "delhi_ncr",
  haryana: "delhi_ncr",
  punjab: "punjab_chandigarh",
  chandigarh: "punjab_chandigarh",
  "uttar pradesh": "up",
  uttarakhand: "uttarakhand",
};

function getHeroImage(cityKey: string, stateHint = "") {
  const normalized = cityKey.trim().toLowerCase();
  const resolved = CITY_ALIASES[normalized] || normalized;
  const entry = CITY_STATE_INDEX[resolved];
  if (entry) {
    const list = STATE_IMAGES[entry.state] || STATE_IMAGES.rajasthan;
    return list[entry.idx % list.length];
  }
  const stateKey = STATE_NAME_MAP[stateHint.trim().toLowerCase()];
  if (stateKey && STATE_IMAGES[stateKey]) {
    return STATE_IMAGES[stateKey][0];
  }
  return STATE_IMAGES.rajasthan[0];
}

export default function HomePage() {
  const [city, setCity] = useState("jaipur");
  const [heroCity, setHeroCity] = useState("jaipur");
  const [heroStateHint, setHeroStateHint] = useState("");
  const [selectionSeq, setSelectionSeq] = useState(0);
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const geoLoadedRef = useRef(false);
  const userSelectedRef = useRef(false);

  const [email, setEmail] = useState("");
  const [aqiThreshold, setAqiThreshold] = useState(250);
  const [alertStatus, setAlertStatus] = useState("");

  function handleSelectCity(nextCity: string) {
    userSelectedRef.current = true;
    setLoading(true);
    setError("");
    setCity(nextCity);
    setHeroCity(nextCity);
    setHeroStateHint("");
    setSelectionSeq((n) => n + 1);
  }

  useEffect(() => {
    let active = true;

    if (typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          try {
            const { latitude, longitude } = pos.coords;
            let cityLabel = "Your Location";
            let stateHint = "";
            try {
              const geoRes = await fetch(
                `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=en`
              );
              if (geoRes.ok) {
                const geo = await geoRes.json();
                cityLabel = geo.city || geo.locality || geo.principalSubdivision || cityLabel;
                stateHint = geo.principalSubdivision || "";
              }
            } catch {
              // keep default label
            }
            const live = await fetchDashboardByCoords(latitude, longitude, cityLabel);
            if (active && !userSelectedRef.current) {
              geoLoadedRef.current = true;
              setData(live);
              setHeroCity(cityLabel);
              setHeroStateHint(stateHint);
              setError("");
              setLoading(false);
            }
          } catch {
            if (active && !userSelectedRef.current) setLoading(false);
          }
        },
        () => {
          // Permission denied or unavailable — falls back to default city fetch below
        },
        { timeout: 6000 }
      );
    }

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetchDashboard(city)
      .then((res) => {
        if (!active) return;
        if (geoLoadedRef.current && !userSelectedRef.current) return;
        setData(res);
        setError("");
      })
      .catch(() => {
        if (!active) return;
        if (geoLoadedRef.current && !userSelectedRef.current) return;
        setError("Unable to load live data. Please try again.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [city, selectionSeq]);

  async function handleSubscribe(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    setAlertStatus("Sending confirmation...");
    try {
      const res = await subscribeAlert({
        email: email.trim(),
        city,
        aqi_threshold: Number(aqiThreshold),
        visibility_threshold_m: 500,
      });
      setAlertStatus(res.message || "Check your email to confirm alerts.");
      setEmail("");
    } catch {
      setAlertStatus("Could not subscribe. Please try again.");
    }
  }

  const heroImage = getHeroImage(heroCity, heroStateHint);

  return (
    <div className="min-h-screen bg-[#F5F5F2] text-neutral-900">
      <section className="p-3 sm:p-5">
        <div className="relative mx-auto flex min-h-[540px] max-w-7xl flex-col justify-between overflow-hidden rounded-[2rem] bg-neutral-900 text-white shadow-xl">
          <img
            key={heroImage}
            src={heroImage}
            alt={loading ? "-" : data?.display_name || heroCity}
            className="absolute inset-0 h-full w-full object-cover object-center transition-all duration-700"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/40 to-black/45" />

          <nav className="relative z-10 flex items-center justify-between px-6 pt-6 sm:px-10">
            <div className="flex items-center gap-6 rounded-full border border-white/25 bg-black/25 px-5 py-2.5 backdrop-blur-md">
              <span className="text-base font-bold tracking-tight">SardiSense</span>
              <div className="hidden gap-5 text-sm text-white/80 sm:flex">
                <a href="#overview" className="hover:text-white">
                  Overview
                </a>
                <a href="#guidance" className="hover:text-white">
                  Guidance
                </a>
                <a href="#trends" className="hover:text-white">
                  Trends
                </a>
                <a href="#routes" className="hover:text-white">
                  Routes
                </a>
              </div>
            </div>

            <a
              href="#alerts"
              className="flex items-center gap-2 rounded-full border border-white/25 bg-black/25 px-4 py-2 text-sm font-medium backdrop-blur-md transition hover:bg-white/20"
            >
              <span>Get Alerts</span>
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-amber-300 text-neutral-950">
                <ArrowUpRight className="h-4 w-4" />
              </span>
            </a>
          </nav>

          <div className="relative z-10 px-6 py-10 sm:px-10">
            <motion.div
              key={city}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45 }}
              className="max-w-3xl"
            >
              <p className="mb-3 text-sm font-medium uppercase tracking-widest text-white/80">
                {loading ? "-" : data?.display_name ?? "-"} • Live AQI &amp; Visibility
              </p>
              <h1 className="text-5xl font-bold leading-tight tracking-tight sm:text-6xl">
                Plan every winter
                <br />
                journey safely.
              </h1>
            </motion.div>

            <div className="mt-7">
              <CitySearch activeCity={city} onSelectCity={handleSelectCity} />
            </div>

            <div className="mt-10 grid grid-cols-3 gap-6 border-t border-white/20 pt-6 sm:max-w-2xl">
              <div>
                <p className="text-3xl font-bold sm:text-4xl">
                  {data ? `${data.temp_c.toFixed(0)}°C` : "--"}
                </p>
                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-white/80 sm:text-sm">
                  <Thermometer className="h-4 w-4" /> Temperature
                </p>
              </div>
              <div>
                <p className="text-3xl font-bold sm:text-4xl">
                  {data ? `${Math.round(data.visibility_m)}m` : "--"}
                </p>
                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-white/80 sm:text-sm">
                  <Eye className="h-4 w-4" /> Visibility
                </p>
              </div>
              <div>
                <p className="text-3xl font-bold sm:text-4xl">
                  {data ? Math.round(data.aqi) : "--"}
                </p>
                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-white/80 sm:text-sm">
                  <Wind className="h-4 w-4" /> Air Quality
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {error && (
        <div className="mx-auto mt-4 max-w-2xl rounded-2xl bg-red-50 px-5 py-3 text-center text-sm font-medium text-red-700">
          {error}
        </div>
      )}

      <section id="overview" className="mx-auto max-w-7xl px-6 py-14 sm:px-10">
        <div className="grid gap-6 lg:grid-cols-12">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="flex flex-col items-center justify-between gap-6 rounded-[2rem] bg-white p-8 shadow-sm sm:flex-row lg:col-span-5"
          >
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-neutral-400">
                Overall Comfort
              </p>
              <h2 className="mt-2 text-3xl font-bold text-neutral-900">
                {loading ? "Loading..." : data?.risk_level ?? "Moderate"}
              </h2>
              <p className="mt-2 max-w-xs text-sm text-neutral-500">
                Higher scores mean clearer roads, warmer air, and cleaner breathing.
              </p>
            </div>
            <ScoreGauge
              score={data?.comfort_score ?? 0}
              riskLevel={data?.risk_level ?? "--"}
            />
          </motion.div>

          <div
            id="guidance"
            className="grid gap-4 sm:grid-cols-3 lg:col-span-7"
          >
            <div className="flex flex-col justify-between rounded-[2rem] bg-[#EBF2FF] p-6">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-blue-700 shadow-sm">
                <Car className="h-6 w-6" />
              </div>
              <div className="mt-8">
                <h3 className="text-lg font-bold text-neutral-900">Travel</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-neutral-600">
                  {data?.brief.commute || "Checking fog levels..."}
                </p>
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-[2rem] bg-[#FFF4E5] p-6">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-amber-700 shadow-sm">
                <Shirt className="h-6 w-6" />
              </div>
              <div className="mt-8">
                <h3 className="text-lg font-bold text-neutral-900">Clothing</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-neutral-600">
                  {data?.brief.clothing || "Checking temperature..."}
                </p>
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-[2rem] bg-[#EEFAF0] p-6">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-emerald-700 shadow-sm">
                <HeartPulse className="h-6 w-6" />
              </div>
              <div className="mt-8">
                <h3 className="text-lg font-bold text-neutral-900">Health</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-neutral-600">
                  {data?.brief.health || "Checking air quality..."}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <RoutePlanner />

      <section id="trends" className="mx-auto max-w-7xl px-6 pb-16 sm:px-10">
        <div className="mb-8 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <h2 className="text-3xl font-bold tracking-tight">Next 24 Hours</h2>
          <p className="text-sm text-neutral-500">
            Updated every 30 minutes via AWS
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <div className="rounded-[2rem] bg-white p-7 shadow-sm">
            <h3 className="mb-4 text-base font-bold text-neutral-900">
              Road Visibility (meters)
            </h3>
            {data ? (
              <FogChart data={data.hourly} metric="visibility_m" />
            ) : (
              <div className="h-72 animate-pulse rounded-2xl bg-neutral-100" />
            )}
          </div>
          <div className="rounded-[2rem] bg-white p-7 shadow-sm">
            <h3 className="mb-4 text-base font-bold text-neutral-900">
              Air Quality (US AQI)
            </h3>
            {data ? (
              <FogChart data={data.hourly} metric="aqi" />
            ) : (
              <div className="h-72 animate-pulse rounded-2xl bg-neutral-100" />
            )}
          </div>
        </div>
      </section>

      <section id="alerts" className="mx-auto max-w-7xl px-6 pb-16 sm:px-10">
        <div className="grid items-center gap-8 overflow-hidden rounded-[2rem] bg-neutral-900 p-8 text-white sm:p-12 lg:grid-cols-2">
          <div>
            <div className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-300 text-neutral-950">
              <Bell className="h-6 w-6" />
            </div>
            <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
              Get a morning alert
            </h2>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-neutral-300">
              Receive a simple email when fog drops low or air quality worsens in{" "}
              {data?.display_name ?? city}.
            </p>
          </div>

          <form onSubmit={handleSubscribe} className="space-y-3">
            <input
              type="email"
              required
              placeholder="Enter your email address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-2xl bg-white/10 px-5 py-3.5 text-base text-white placeholder:text-neutral-400 outline-none ring-1 ring-white/15 focus:ring-amber-300"
            />
            <div className="flex flex-col gap-3 sm:flex-row">
              <input
                type="number"
                min={50}
                max={500}
                value={aqiThreshold}
                onChange={(e) => setAqiThreshold(Number(e.target.value))}
                className="w-full rounded-2xl bg-white/10 px-5 py-3.5 text-base text-white outline-none ring-1 ring-white/15 focus:ring-amber-300 sm:w-36"
              />
              <button
                type="submit"
                className="flex-1 rounded-2xl bg-amber-300 px-6 py-3.5 text-base font-bold text-neutral-950 transition hover:bg-amber-200"
              >
                Notify Me
              </button>
            </div>
            {alertStatus && (
              <p className="pt-1 text-sm font-medium text-amber-300">
                {alertStatus}
              </p>
            )}
          </form>
        </div>
      </section>

      <footer className="pb-10 text-center text-xs text-neutral-500">
        SardiSense • Powered by AWS Lambda, EventBridge, DynamoDB, SNS &amp; Amplify
      </footer>
    </div>
  );
}
