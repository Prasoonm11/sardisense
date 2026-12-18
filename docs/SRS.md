# **Software Document: SardiSense**

**Smart Winter Commute, Fog Visibility & Air Quality Planner**

**Event:** WeMakeDevs × AWS Winter Hacks (Dec 17–20, 2026\)

**Author:** Prasoon Mathur

**Status:** Pre-Development Blueprint

## **1\. Executive Summary**

North Indian winters introduce three overlapping daily hazards: **dense morning fog** (low visibility for commuters), **cold waves** (health/clothing risk), and **hazardous AQI/PM2.5 spikes**. **SardiSense** aggregates real-time weather and air quality data into a single automated AWS pipeline and translates raw numbers into an instant **Winter Comfort & Visibility Score (0–100)**, optimal commute windows, layering advice, and automated threshold alerts.

## **2\. Goals & Scope**

### **In-Scope (MVP for Sunday Midnight Deadline)**

* Live dashboard showing current temperature, visibility, PM2.5/AQI, humidity, and a computed **Comfort Score (0–100)** for supported cities (default: **Jaipur, New Delhi, Chandigarh**).  
* Hourly trend charts for **visibility (fog risk)** and **AQI** over the next 24 hours.  
* Actionable daily briefing: best morning departure window, recommended clothing layers, and mask/respiratory precautions.  
* Automated background data ingestion every 30 minutes via **AWS EventBridge \+ Lambda**.  
* Email alert subscription via **Amazon SNS** triggered when a city crosses AQI or visibility thresholds.

### **Out-of-Scope (Post-Hackathon)**

* User authentication/login (kept frictionless so judges can test immediately).  
* Turn-by-turn GPS navigation or SMS carrier provisioning (SNS Email is used for instant, reliable delivery during the demo).

## **3\. System Architecture & AWS Integration**

| Layer | Technology | AWS Service | Purpose |
| :---- | :---- | :---- | :---- |
| **Frontend** | Next.js (App Router), Tailwind CSS, Recharts | **AWS Amplify** | Hosts responsive dashboard with CI/CD from GitHub |
| **API Layer** | Python FastAPI \+ Mangum | **AWS Lambda \+ API Gateway (HTTP API)** | Serves cached metrics, briefing logic, and alert subscriptions |
| **Data Ingestion** | Python (`urllib`/requests \+ `boto3`) | **AWS Lambda \+ Amazon EventBridge** | Scheduled cron (`rate(30 minutes)`) pulls Open-Meteo APIs & writes snapshots |
| **Database** | NoSQL Key-Value | **Amazon DynamoDB** | Stores time-series snapshots and user alert rules (On-Demand) |
| **Notifications** | Pub/Sub Messaging | **Amazon SNS** | Sends automated cold-wave, fog, and AQI spike alerts via email |
| **External Data** | Open-Meteo Weather & Air Quality API | — | Free, zero-auth real-time weather, visibility, and PM2.5/AQI data |

### **Data Flow**

1. **EventBridge** triggers `collector` Lambda every 30 minutes.  
2. `collector` fetches weather \+ air quality data for configured cities from **Open-Meteo**.  
3. `scorer.py` calculates the **Winter Comfort & Visibility Score** and generates briefing text.  
4. Snapshot is written to DynamoDB (`sardisense_snapshots`).  
5. If visibility or AQI crosses a dangerous threshold, `collector` publishes a formatted alert to **Amazon SNS**.  
6. **Next.js (Amplify)** requests data from **FastAPI (Lambda \+ API Gateway)**, which reads the latest snapshots from DynamoDB.

## **4\. Functional Requirements**

| ID | Feature | Description | Priority |
| :---- | :---- | :---- | :---- |
| **FR-1** | City Selector | Users can switch between Jaipur, New Delhi, and Chandigarh. | Must |
| **FR-2** | Comfort Score | Displays a 0–100 score weighted across temperature, visibility, and PM2.5. | Must |
| **FR-3** | Hourly Trends | Renders 24-hour charts for Visibility (meters) and AQI/PM2.5. | Must |
| **FR-4** | Morning Briefing | Generates plain-English advice for commute window, layering, and mask usage. | Must |
| **FR-5** | Automated Ingestion | Background pipeline updates DynamoDB every 30 minutes without manual triggers. | Must |
| **FR-6** | Alert Subscription | Users can submit an email, city, and threshold to receive SNS alerts. | Should |

## **5\. Non-Functional Requirements**

* **Performance:** Dashboard API responses must return in `< 500ms` (served from DynamoDB cache rather than live external API calls on page load).  
* **Usability:** Uncluttered, responsive layout readable on desktop and mobile within 5 seconds—no login wall.  
* **Cost:** Stays completely within AWS Free Tier (DynamoDB On-Demand, Lambda free invocations, Amplify free tier).  
* **Observability:** CloudWatch Logs enabled on both Lambda functions for live demo verification.

## **6\. Database Schema (Amazon DynamoDB)**

### **Table 1: `sardisense_snapshots`**

* **Partition Key (PK):** `city` (String) — e.g., `"jaipur"`  
* **Sort Key (SK):** `timestamp` (String, ISO-8601) — e.g., `"2026-12-18T14:00:00Z"`  
* **Attributes:**  
  * `temp_c` (Number)  
  * `humidity` (Number)  
  * `visibility_m` (Number)  
  * `pm25` (Number)  
  * `aqi` (Number)  
  * `comfort_score` (Number, `0–100`)  
  * `risk_level` (String: `"Good" | "Moderate" | "Poor" | "Severe"`)  
  * `brief` (Map: `{ "commute": str, "clothing": str, "health": str }`)  
  * `hourly` (List of 24-hour forecast objects)

### **Table 2: `sardisense_alerts`**

* **Partition Key (PK):** `email` (String)  
* **Attributes:**  
  * `city` (String)  
  * `aqi_threshold` (Number, default `250`)  
  * `visibility_threshold_m` (Number, default `500`)  
  * `active` (Boolean)  
  * `created_at` (String, ISO-8601)

## **7\. API Specification (FastAPI)**

| Method | Endpoint | Description | Sample Response |
| :---- | :---- | :---- | :---- |
| `GET` | `/api/health` | Service health check | `{"status": "ok"}` |
| `GET` | `/api/cities` | List supported cities with latest score | `[{"city": "jaipur", "comfort_score": 62, "risk_level": "Moderate"}]` |
| `GET` | `/api/dashboard/{city}` | Latest snapshot \+ 24h trend \+ briefing | `{ "city": "jaipur", "temp_c": 14.2, "visibility_m": 800, "aqi": 215, "comfort_score": 54, "brief": {...}, "hourly": [...] }` |
| `POST` | `/api/alerts/subscribe` | Save user threshold & trigger SNS email confirmation | Body: `{"email": "...", "city": "jaipur", "aqi_threshold": 250}` |

## **8\. Scoring Logic (`scorer.py`)**

The **Winter Comfort & Visibility Score (`0–100`)** starts at `100` and deducts penalties:

* **Visibility Penalty (max \-35):** `< 200m` (-35), `< 500m` (-25), `< 1000m` (-15), `< 2500m` (-5).  
* **AQI Penalty (max \-40):** `> 300` (-40), `> 200` (-30), `> 100` (-15), `> 50` (-5).  
* **Temperature Penalty (max \-25):** `< 5°C` (-25), `< 10°C` (-15), `< 15°C` (-8).

Risk levels map directly to the final score:

* **80–100:** `Good` (Ideal winter commute)  
* **55–79:** `Moderate` (Light fog/haze—plan extra layers)  
* **30–54:** `Poor` (Heavy haze/fog—delay early travel if possible)  
* **0–29:** `Severe` (Cold wave / hazardous AQI—wear N95, avoid early outdoor travel)

