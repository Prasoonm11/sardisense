import os
from datetime import datetime, timezone
from decimal import Decimal
import boto3
from boto3.dynamodb.conditions import Key
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from mangum import Mangum
from pydantic import BaseModel

SNAPSHOTS_TABLE = os.environ.get("SNAPSHOTS_TABLE", "sardisense_snapshots")
ALERTS_TABLE = os.environ.get("ALERTS_TABLE", "sardisense_alerts")
SNS_TOPIC_ARN = os.environ.get("SNS_TOPIC_ARN", "")

SUPPORTED_CITIES = ["jaipur", "delhi", "chandigarh"]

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


@app.get("/api/dashboard/{city}")
def get_dashboard(city: str):
    city_key = city.lower().strip()
    if city_key not in SUPPORTED_CITIES:
        raise HTTPException(status_code=404, detail="City not supported")
    table = dynamodb.Table(SNAPSHOTS_TABLE)
    resp = table.query(
        KeyConditionExpression=Key("city").eq(city_key),
        ScanIndexForward=False,
        Limit=1,
    )
    items = resp.get("Items", [])
    if not items:
        raise HTTPException(status_code=404, detail="No snapshot found for city")
    return from_decimal(items[0])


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
