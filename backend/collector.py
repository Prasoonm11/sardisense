import json
import os
import urllib.request
from datetime import datetime, timezone
from decimal import Decimal
import boto3
from scorer import calculate_score

SNAPSHOTS_TABLE = os.environ.get("SNAPSHOTS_TABLE", "sardisense_snapshots")
SNS_TOPIC_ARN = os.environ.get("SNS_TOPIC_ARN", "")

CITIES = {
    "jaipur": {"name": "Jaipur", "lat": 26.9124, "lon": 75.7873},
    "delhi": {"name": "New Delhi", "lat": 28.6139, "lon": 77.2090},
    "chandigarh": {"name": "Chandigarh", "lat": 30.7333, "lon": 76.7794},
}

dynamodb = boto3.resource("dynamodb")
sns = boto3.client("sns")


def fetch_json(url: str) -> dict:
    with urllib.request.urlopen(url, timeout=15) as response:
        return json.loads(response.read().decode("utf-8"))


def to_decimal(val):
    if isinstance(val, float):
        return Decimal(str(round(val, 2)))
    if isinstance(val, dict):
        return {k: to_decimal(v) for k, v in val.items()}
    if isinstance(val, list):
        return [to_decimal(v) for v in val]
    return val


def collect_city_data(city_key: str, coords: dict) -> dict:
    weather_url = (
        f"https://api.open-meteo.com/v1/forecast"
        f"?latitude={coords['lat']}&longitude={coords['lon']}"
        f"&current=temperature_2m,relative_humidity_2m,visibility"
        f"&hourly=temperature_2m,visibility"
        f"&forecast_days=2&timezone=Asia%2FKolkata"
    )
    aqi_url = (
        f"https://air-quality-api.open-meteo.com/v1/air-quality"
        f"?latitude={coords['lat']}&longitude={coords['lon']}"
        f"&current=pm2_5,us_aqi"
        f"&hourly=pm2_5,us_aqi"
        f"&forecast_days=2&timezone=Asia%2FKolkata"
    )

    weather = fetch_json(weather_url)
    air = fetch_json(aqi_url)

    current_w = weather.get("current", {})
    current_a = air.get("current", {})

    temp_c = float(current_w.get("temperature_2m", 15.0))
    humidity = float(current_w.get("relative_humidity_2m", 50.0))
    visibility_m = float(current_w.get("visibility", 5000.0))
    pm25 = float(current_a.get("pm2_5", 0.0))
    aqi = float(current_a.get("us_aqi", 0.0))

    scoring = calculate_score(temp_c, visibility_m, aqi)

    w_hourly = weather.get("hourly", {})
    a_hourly = air.get("hourly", {})
    times = w_hourly.get("time", [])

    current_time_str = current_w.get("time", "")
    start_key = current_time_str[:13] + ":00" if current_time_str else ""
    start_idx = times.index(start_key) if start_key in times else 0
    end_idx = start_idx + 24

    hourly = [
        {
            "time": t.split("T")[-1] if "T" in t else t,
            "temp_c": float(w_hourly.get("temperature_2m", [])[idx] or 0),
            "visibility_m": float(w_hourly.get("visibility", [])[idx] or 0),
            "aqi": float(a_hourly.get("us_aqi", [])[idx] or 0),
            "pm25": float(a_hourly.get("pm2_5", [])[idx] or 0),
        }
        for idx, t in enumerate(times[start_idx:end_idx], start=start_idx)
    ]

    timestamp = datetime.now(timezone.utc).isoformat()
    return {
        "city": city_key,
        "display_name": coords["name"],
        "timestamp": timestamp,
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


def maybe_send_alert(item: dict) -> None:
    if not SNS_TOPIC_ARN:
        return
    if item["aqi"] >= 250 or item["visibility_m"] <= 500:
        subject = f"SardiSense Alert: {item['display_name']} ({item['risk_level']})"
        message = (
            f"Winter hazard alert for {item['display_name']}.\n\n"
            f"Comfort Score: {item['comfort_score']}/100 ({item['risk_level']})\n"
            f"Temperature: {item['temp_c']} C\n"
            f"Visibility: {item['visibility_m']} m\n"
            f"AQI: {item['aqi']} | PM2.5: {item['pm25']}\n\n"
            f"Commute: {item['brief']['commute']}\n"
            f"Health: {item['brief']['health']}\n"
        )
        sns.publish(TopicArn=SNS_TOPIC_ARN, Subject=subject, Message=message)


def lambda_handler(event, context):
    table = dynamodb.Table(SNAPSHOTS_TABLE)
    results = []
    for city_key, coords in CITIES.items():
        snapshot = collect_city_data(city_key, coords)
        table.put_item(Item=to_decimal(snapshot))
        maybe_send_alert(snapshot)
        results.append({
            "city": city_key,
            "comfort_score": snapshot["comfort_score"],
            "risk_level": snapshot["risk_level"],
        })
    return {
        "statusCode": 200,
        "body": json.dumps({"updated": results}),
    }
