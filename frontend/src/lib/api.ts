const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export interface HourlyPoint {
  time: string;
  temp_c: number;
  visibility_m: number;
  aqi: number;
  pm25: number;
}

export interface DashboardData {
  city: string;
  display_name: string;
  timestamp: string;
  temp_c: number;
  humidity: number;
  visibility_m: number;
  pm25: number;
  aqi: number;
  comfort_score: number;
  risk_level: "Good" | "Moderate" | "Poor" | "Severe";
  brief: {
    commute: string;
    clothing: string;
    health: string;
  };
  hourly: HourlyPoint[];
}

export interface RouteCheckpoint {
  label: string;
  lat: number;
  lon: number;
  time: string;
  display_time: string;
  temp_c: number;
  visibility_m: number;
  pm25: number;
  aqi: number;
  comfort_score: number;
  risk_level: "Good" | "Moderate" | "Poor" | "Severe";
}

export interface RouteForecast {
  origin: string;
  destination: string;
  mode: "depart" | "arrive";
  recommended_departure: string;
  estimated_arrival: string;
  estimated_duration_hrs: number;
  duration_note: string;
  route_score: number;
  worst_visibility_m: number;
  avg_aqi: number;
  checkpoints: RouteCheckpoint[];
}

export async function fetchDashboard(city: string): Promise<DashboardData> {
  const res = await fetch(`${API_BASE}/api/dashboard/${city}`, {
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error("Failed to load city data");
  }
  return res.json();
}

export async function fetchDashboardByCoords(
  lat: number,
  lon: number,
  label = "Your Location"
): Promise<DashboardData> {
  const params = new URLSearchParams({
    lat: String(lat),
    lon: String(lon),
    label,
  });
  const res = await fetch(`${API_BASE}/api/dashboard/coords?${params.toString()}`, {
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error("Failed to load location data");
  }
  return res.json();
}

export async function fetchRouteForecast(
  origin: string,
  destination: string,
  targetTime: string,
  mode: "depart" | "arrive"
): Promise<RouteForecast> {
  const params = new URLSearchParams({
    origin,
    destination,
    target_time: targetTime,
    mode,
  });
  const res = await fetch(`${API_BASE}/api/route?${params.toString()}`, {
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error("Failed to load route forecast");
  }
  return res.json();
}

export async function subscribeAlert(payload: {
  email: string;
  city: string;
  aqi_threshold: number;
  visibility_threshold_m: number;
}) {
  const res = await fetch(`${API_BASE}/api/alerts/subscribe`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error("Failed to subscribe");
  }
  return res.json();
}
