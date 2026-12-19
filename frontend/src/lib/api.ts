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

export async function fetchDashboard(city: string): Promise<DashboardData> {
  const res = await fetch(`${API_BASE}/api/dashboard/${city}`, {
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error("Failed to load city data");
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
