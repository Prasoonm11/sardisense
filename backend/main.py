import json
import math
import os
import urllib.request
from datetime import datetime, timedelta, timezone
from decimal import Decimal
import boto3
from boto3.dynamodb.conditions import Key
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from mangum import Mangum
from pydantic import BaseModel
from scorer import calculate_score

SNAPSHOTS_TABLE = os.environ.get("SNAPSHOTS_TABLE", "sardisense_snapshots")
ALERTS_TABLE = os.environ.get("ALERTS_TABLE", "sardisense_alerts")
SNS_TOPIC_ARN = os.environ.get("SNS_TOPIC_ARN", "")

SUPPORTED_CITIES = ["jaipur", "delhi", "chandigarh"]

CITY_COORDS = {
    "jaipur": {"name": "Jaipur", "lat": 26.9124, "lon": 75.7873},
    "delhi": {"name": "New Delhi", "lat": 28.6139, "lon": 77.2090},
    "chandigarh": {"name": "Chandigarh", "lat": 30.7333, "lon": 76.7794},
    "churu": {"name": "Churu", "lat": 28.2920, "lon": 74.9672},
    "udaipur": {"name": "Udaipur", "lat": 24.5854, "lon": 73.7125},
    "jodhpur": {"name": "Jodhpur", "lat": 26.2389, "lon": 73.0243},
    "agra": {"name": "Agra", "lat": 27.1767, "lon": 78.0081},
    "gurugram": {"name": "Gurugram", "lat": 28.4595, "lon": 77.0266},
    "noida": {"name": "Noida", "lat": 28.5355, "lon": 77.3910},
    "ajmer": {"name": "Ajmer", "lat": 26.4499, "lon": 74.6399},
    "bikaner": {"name": "Bikaner", "lat": 28.0229, "lon": 73.3119},
    "kota": {"name": "Kota", "lat": 25.2138, "lon": 75.8648},
    "amritsar": {"name": "Amritsar", "lat": 31.6340, "lon": 74.8723},
    "lucknow": {"name": "Lucknow", "lat": 26.8467, "lon": 80.9462},
    "dehradun": {"name": "Dehradun", "lat": 30.3165, "lon": 78.0322},
}

app = FastAPI(title="SardiSense API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

dynamodb = boto3.resource("dynamodb")
sns = boto3.client("sns")


def from_decimal(val):
    if isinstance(val, Decimal):
        return int(val) if val % 1 == 0 else float(val)
    if isinstance(val, dict):
        return {k: from_decimal(v) for k, v in val.items()}
    if isinstance(val, list):
        return [from_decimal(v) for v in val]
    return val


def _fetch_json(url: str) -> dict:
    with urllib.request.urlopen(url, timeout=15) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _estimate_drive_hours(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    d_lat = math.radians(lat2 - lat1)
    d_lon = math.radians(lon2 - lon1)
    a = (
        math.sin(d_lat / 2) ** 2
        + math.cos(math.radians(lat1))
        * math.cos(math.radians(lat2))
        * math.sin(d_lon / 2) ** 2
    )
    straight_km = 2 * r * math.asin(math.sqrt(a))
    road_km = straight_km * 1.15
    return max(1.0, round(road_km / 68.0, 1))


def _traffic_multiplier(hour: int) -> float:
    if hour in (8, 9, 10, 17, 18, 19, 20):
        return 1.2
    if hour in (0, 1, 2, 3, 4, 5):
        return 0.95
    return 1.0


def _fog_buffer_hours(min_visibility_m: float) -> float:
    if min_visibility_m < 250:
        return 0.8
    if min_visibility_m < 600:
        return 0.4
    if min_visibility_m < 1200:
        return 0.2
    return 0.0


def _fetch_hourly_bundle(lat: float, lon: float) -> dict:
    w_url = (
        f"https://api.open-meteo.com/v1/forecast"
        f"?latitude={lat:.4f}&longitude={lon:.4f}"
        f"&hourly=temperature_2m,visibility"
        f"&forecast_days=5&timezone=Asia%2FKolkata"
    )
    a_url = (
        f"https://air-quality-api.open-meteo.com/v1/air-quality"
        f"?latitude={lat:.4f}&longitude={lon:.4f}"
        f"&hourly=pm2_5,us_aqi"
        f"&forecast_days=5&timezone=Asia%2FKolkata"
    )
    return {
        "weather": _fetch_json(w_url).get("hourly", {}),
        "air": _fetch_json(a_url).get("hourly", {}),
    }


def _pick_hour(bundle: dict, target_dt: datetime, label: str, lat: float, lon: float) -> dict:
    w = bundle["weather"]
    a = bundle["air"]
    times = w.get("time", [])
    target_key = target_dt.strftime("%Y-%m-%dT%H:00")
    idx = times.index(target_key) if target_key in times else 0

    temp_c = float(w.get("temperature_2m", [15.0])[idx] or 15.0)
    visibility_m = float(w.get("visibility", [5000.0])[idx] or 5000.0)
    pm25 = float(a.get("pm2_5", [0.0])[idx] or 0.0)
    aqi = float(a.get("us_aqi", [0.0])[idx] or 0.0)

    scoring = calculate_score(temp_c, visibility_m, aqi)
    return {
        "label": label,
        "lat": round(lat, 4),
        "lon": round(lon, 4),
        "time": times[idx] if times else target_key,
        "display_time": target_dt.strftime("%d %b, %I:%M %p"),
        "temp_c": temp_c,
        "visibility_m": visibility_m,
        "pm25": pm25,
        "aqi": aqi,
        "comfort_score": scoring["comfort_score"],
        "risk_level": scoring["risk_level"],
    }


class AlertSubscription(BaseModel):
    email: str
    city: str
    aqi_threshold: int = 250
    visibility_threshold_m: int = 500


@app.get("/api/health")
def health_check():
    return {"status": "ok"}


@app.get("/api/cities")
def list_cities():
    table = dynamodb.Table(SNAPSHOTS_TABLE)
    summaries = []
    for city in SUPPORTED_CITIES:
        resp = table.query(
            KeyConditionExpression=Key("city").eq(city),
            ScanIndexForward=False,
            Limit=1,
        )
        items = resp.get("Items", [])
        if items:
            latest = from_decimal(items[0])
            summaries.append({
                "city": latest["city"],
                "display_name": latest.get("display_name", city.title()),
                "comfort_score": latest.get("comfort_score", 0),
                "risk_level": latest.get("risk_level", "Moderate"),
                "temp_c": latest.get("temp_c", 0),
                "aqi": latest.get("aqi", 0),
                "visibility_m": latest.get("visibility_m", 0),
            })
    return summaries


@app.get("/api/dashboard/coords")
def get_dashboard_by_coords(
    lat: float = Query(..., description="Latitude"),
    lon: float = Query(..., description="Longitude"),
    label: str = Query("Your Location", description="Detected city name"),
):
    w_url = (
        f"https://api.open-meteo.com/v1/forecast"
        f"?latitude={lat:.4f}&longitude={lon:.4f}"
        f"&current=temperature_2m,relative_humidity_2m,visibility"
        f"&hourly=temperature_2m,visibility"
        f"&forecast_days=2&timezone=Asia%2FKolkata"
    )
    a_url = (
        f"https://air-quality-api.open-meteo.com/v1/air-quality"
        f"?latitude={lat:.4f}&longitude={lon:.4f}"
        f"&current=pm2_5,us_aqi"
        f"&hourly=pm2_5,us_aqi"
        f"&forecast_days=2&timezone=Asia%2FKolkata"
    )
    weather = _fetch_json(w_url)
    air = _fetch_json(a_url)

    cw = weather.get("current", {})
    ca = air.get("current", {})
    temp_c = float(cw.get("temperature_2m", 15.0))
    humidity = float(cw.get("relative_humidity_2m", 50.0))
    visibility_m = float(cw.get("visibility", 5000.0))
    pm25 = float(ca.get("pm2_5", 0.0))
    aqi = float(ca.get("us_aqi", 0.0))

    scoring = calculate_score(temp_c, visibility_m, aqi)
    wh = weather.get("hourly", {})
    ah = air.get("hourly", {})
    times = wh.get("time", [])

    current_time_str = cw.get("time", "")
    start_key = current_time_str[:13] + ":00" if current_time_str else ""
    start_idx = times.index(start_key) if start_key in times else 0
    end_idx = start_idx + 24

    hourly = [
        {
            "time": t.split("T")[-1] if "T" in t else t,
            "temp_c": float(wh.get("temperature_2m", [])[i] or 0),
            "visibility_m": float(wh.get("visibility", [])[i] or 0),
            "aqi": float(ah.get("us_aqi", [])[i] or 0),
            "pm25": float(ah.get("pm2_5", [])[i] or 0),
        }
        for i, t in enumerate(times[start_idx:end_idx], start=start_idx)
    ]

    return {
        "city": label.lower().replace(" ", "-"),
        "display_name": label,
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "temp_c": temp_c,
        "humidity": humidity,
        "visibility_m": visibility_m,
        "pm25": pm25,
        "aqi": aqi,
        "comfort_score": scoring["comfort_score"],
        "risk_level": scoring["risk_level"],
        "brief": scoring["brief"],
        "hourly": hourly,
    }


@app.get("/api/dashboard/{city}")
def get_dashboard(city: str):
    city_key = city.lower().strip()
    if city_key in SUPPORTED_CITIES:
        table = dynamodb.Table(SNAPSHOTS_TABLE)
        resp = table.query(
            KeyConditionExpression=Key("city").eq(city_key),
            ScanIndexForward=False,
            Limit=1,
        )
        items = resp.get("Items", [])
        if items:
            return from_decimal(items[0])

    if city_key in CITY_COORDS:
        coords = CITY_COORDS[city_key]
        return get_dashboard_by_coords(
            lat=float(coords["lat"]),
            lon=float(coords["lon"]),
            label=str(coords["name"]),
        )

    raise HTTPException(status_code=404, detail="City not supported")


@app.get("/api/route")
def get_route_forecast(
    origin: str = Query(..., description="Origin city key"),
    destination: str = Query(..., description="Destination city key"),
    target_time: str = Query(..., description="ISO datetime e.g. 2026-12-21T07:00"),
    mode: str = Query("depart", description="depart or arrive"),
):
    orig = origin.lower().strip()
    dest = destination.lower().strip()
    if orig not in CITY_COORDS or dest not in CITY_COORDS:
        raise HTTPException(status_code=404, detail="City not supported yet")

    o_c = CITY_COORDS[orig]
    d_c = CITY_COORDS[dest]
    chosen_dt = datetime.strptime(target_time[:16], "%Y-%m-%dT%H:%M")

    base_hours = _estimate_drive_hours(o_c["lat"], o_c["lon"], d_c["lat"], d_c["lon"])
    mid_lat = (o_c["lat"] + d_c["lat"]) / 2
    mid_lon = (o_c["lon"] + d_c["lon"]) / 2

    o_bundle = _fetch_hourly_bundle(o_c["lat"], o_c["lon"])
    m_bundle = _fetch_hourly_bundle(mid_lat, mid_lon)
    d_bundle = _fetch_hourly_bundle(d_c["lat"], d_c["lon"])

    if mode == "arrive":
        est_depart = chosen_dt - timedelta(hours=base_hours)
        prelim_mid = _pick_hour(m_bundle, est_depart + timedelta(hours=base_hours / 2), "Midway Point", mid_lat, mid_lon)
        prelim_orig = _pick_hour(o_bundle, est_depart, o_c["name"], o_c["lat"], o_c["lon"])
        min_vis = min(prelim_mid["visibility_m"], prelim_orig["visibility_m"])
        traffic_mult = _traffic_multiplier(est_depart.hour)
        fog_buf = _fog_buffer_hours(min_vis)
        total_hours = round(base_hours * traffic_mult + fog_buf, 1)
        depart_dt = chosen_dt - timedelta(hours=total_hours)
        arrive_dt = chosen_dt
    else:
        depart_dt = chosen_dt
        prelim_mid = _pick_hour(m_bundle, depart_dt + timedelta(hours=base_hours / 2), "Midway Point", mid_lat, mid_lon)
        prelim_orig = _pick_hour(o_bundle, depart_dt, o_c["name"], o_c["lat"], o_c["lon"])
        min_vis = min(prelim_mid["visibility_m"], prelim_orig["visibility_m"])
        traffic_mult = _traffic_multiplier(depart_dt.hour)
        fog_buf = _fog_buffer_hours(min_vis)
        total_hours = round(base_hours * traffic_mult + fog_buf, 1)
        arrive_dt = depart_dt + timedelta(hours=total_hours)

    mid_dt = depart_dt + timedelta(hours=total_hours / 2)

    checkpoints = [
        _pick_hour(o_bundle, depart_dt, o_c["name"], o_c["lat"], o_c["lon"]),
        _pick_hour(m_bundle, mid_dt, "Midway Point", mid_lat, mid_lon),
        _pick_hour(d_bundle, arrive_dt, d_c["name"], d_c["lat"], d_c["lon"]),
    ]

    min_vis = min(p["visibility_m"] for p in checkpoints)
    avg_aqi = sum(p["aqi"] for p in checkpoints) / len(checkpoints)
    avg_score = int(sum(p["comfort_score"] for p in checkpoints) / len(checkpoints))
    aqi_note = "Consider an N95 mask on arrival." if checkpoints[-1]["aqi"] >= 200 else "Air quality is moderate along the route."
    buffer_note = f"+{round(total_hours - base_hours, 1)}h added for traffic/fog" if total_hours > base_hours else "Standard highway pace"

    return {
        "origin": o_c["name"],
        "destination": d_c["name"],
        "mode": mode,
        "recommended_departure": depart_dt.strftime("%d %b, %I:%M %p"),
        "estimated_arrival": arrive_dt.strftime("%d %b, %I:%M %p"),
        "estimated_duration_hrs": total_hours,
        "duration_note": f"{buffer_note}. {aqi_note}",
        "route_score": avg_score,
        "worst_visibility_m": min_vis,
        "avg_aqi": round(avg_aqi, 1),
        "checkpoints": checkpoints,
    }


@app.post("/api/alerts/subscribe")
def subscribe_alert(payload: AlertSubscription):
    city_key = payload.city.lower().strip()
    if city_key not in SUPPORTED_CITIES:
        raise HTTPException(status_code=400, detail="City not supported")

    table = dynamodb.Table(ALERTS_TABLE)
    table.put_item(
        Item={
            "email": payload.email.strip().lower(),
            "city": city_key,
            "aqi_threshold": payload.aqi_threshold,
            "visibility_threshold_m": payload.visibility_threshold_m,
            "active": True,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
    )

    if SNS_TOPIC_ARN:
        sns.subscribe(
            TopicArn=SNS_TOPIC_ARN,
            Protocol="email",
            Endpoint=payload.email.strip().lower(),
        )

    return {
        "status": "subscribed",
        "email": payload.email.strip().lower(),
        "city": city_key,
        "message": "Check your inbox to confirm the SNS alert subscription.",
    }


handler = Mangum(app)
