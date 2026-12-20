# SardiSense — Smart Winter Commute, Fog Visibility & AQI Planner

**SardiSense** is an user-friendly, visual winter travel and air-quality planning web application built for **WeMakeDevs × AWS Winter Hacks**. It combines live weather, fog visibility, and air-quality forecasts into an instant **Winter Comfort & Visibility Score (0–100)**, interactive inter-city route forecasting, and automated email alerts powered by AWS serverless services.

---

## Features

* **Live Auto-Location & City Search:** Automatically detects the user's current location via browser geolocation (with BigDataCloud reverse geocoding) and supports searching across **15 North Indian cities** (Jaipur, New Delhi, Chandigarh, Churu, Udaipur, Jodhpur, Agra, Gurugram, Noida, Ajmer, Bikaner, Kota, Amritsar, Lucknow, and Dehradun), with state-grouped hero visuals and a clear fallback message for unsupported cities.
* **Inter-City Route Planner (`Depart At` & `Arrive By`):**
  * Forecasts conditions across **Origin → Midway Point → Destination** for any time in the next 3 days (validated against past dates and >3-day limits).
  * Accounts for estimated highway duration, peak-hour traffic, and fog visibility slowdowns.
  * **Arrive By** mode works backwards from the target arrival time to recommend an approximate departure time.
* **Interactive Route Map:** Visualizes the planned route on a **Leaflet / OpenStreetMap** map with color-coded segments (`Good` / `Moderate` / `Poor` / `Severe`), dashed low-visibility segments, and clickable checkpoint popups displaying arrival time, temperature, visibility (m), and US AQI.
* **Next 24-Hour Trends:** Interactive **Recharts** area charts for road visibility (meters) and US AQI starting from the current IST hour, formatted in **12-hour AM/PM** notation.
* **Automated Winter Alerts:** Email subscription workflow powered by **Amazon DynamoDB** and **Amazon SNS** to notify travelers when visibility drops below `500m` or AQI crosses `250`.

---

## AWS Architecture

| Service | Resource / Role |
| :--- | :--- |
| **AWS Amplify** | Hosts the Next.js (TypeScript, Tailwind CSS) frontend with CI/CD from GitHub |
| **AWS Lambda (`sardisense-api`)** | Python 3.12 + FastAPI + Mangum backend exposed via Lambda Function URL |
| **AWS Lambda (`sardisense-collector`)** | Scheduled data collector fetching live weather & AQI from Open-Meteo |
| **Amazon EventBridge** | Triggers `sardisense-collector` every 30 minutes (`rate(30 minutes)`) |
| **Amazon DynamoDB** | On-Demand tables: `sardisense_snapshots` (cached city forecasts) & `sardisense_alerts` (subscriptions) |
| **Amazon SNS** | `sardisense-alerts` topic delivering automated email notifications |
| **Amazon CloudWatch** | Logging and monitoring for Lambda executions |

---

## Tech Stack

* **Frontend:** Next.js, TypeScript, Tailwind CSS, Leaflet (OpenStreetMap), Recharts, Framer Motion, Lucide Icons
* **Backend:** Python 3.12, FastAPI, Mangum, Boto3, Pydantic
* **Cloud:** AWS Amplify, Lambda, EventBridge, DynamoDB, SNS, CloudWatch
* **External APIs:** [Open-Meteo Weather & Air Quality APIs](https://open-meteo.com/), BigDataCloud Client Reverse Geocoding

---

## Project Structure

```text
sardisense/
├── backend/
│   ├── main.py              # FastAPI + Mangum Lambda API handler
│   ├── scorer.py            # Comfort score & risk level calculator
│   └── collector.py         # Scheduled EventBridge data collector
├── frontend/
│   ├── src/
│   │   ├── app/
│   │   │   └── page.tsx     # Main dashboard & auto-geolocation
│   │   ├── components/
│   │   │   ├── CitySearch.tsx
│   │   │   ├── FogChart.tsx
│   │   │   ├── RouteMap.tsx
│   │   │   ├── RouteMapClient.tsx
│   │   │   └── RoutePlanner.tsx
│   │   └── lib/
│   │       └── api.ts       # Typed API client
│   └── package.json
└── README.md
```

---

## API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Health check returning `{"status": "ok"}` |
| `GET` | `/api/cities` | Returns latest cached summaries for supported DynamoDB cities |
| `GET` | `/api/dashboard/coords` | Live Open-Meteo weather, AQI, score & next 24h forecast for any `lat`/`lon` |
| `GET` | `/api/dashboard/{city}` | Returns DynamoDB snapshot (or live fallback via `CITY_COORDS`) |
| `GET` | `/api/route` | Inter-city route forecast (`origin`, `destination`, `target_time`, `mode=depart\|arrive`) |
| `POST` | `/api/alerts/subscribe` | Saves alert threshold rules to DynamoDB and triggers SNS email confirmation |

---

## Local Development

### 1. Backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install fastapi mangum pydantic boto3 uvicorn
uvicorn main:app --reload --port 8000
```

### 2. Frontend

Create `frontend/.env.local`:

```env
NEXT_PUBLIC_API_URL=http://localhost:8000
```

Install dependencies and run:

```bash
cd frontend
npm install
npm run dev
```

Open <http://localhost:3000> in your browser.

---

## Deployment

### Backend (AWS Lambda: `sardisense-api`)

```bash
cd backend
rm -rf package sardisense_api.zip
mkdir -p package
pip3 install fastapi mangum pydantic \
  --platform manylinux2014_x86_64 \
  --target ./package \
  --implementation cp \
  --python-version 3.12 \
  --only-binary=:all: \
  --upgrade
cd package && zip -r ../sardisense_api.zip . && cd ..
zip -g sardisense_api.zip main.py scorer.py
```

Upload `sardisense_api.zip` to AWS Lambda (`main.handler`, Python 3.12, 30s timeout) and enable CORS on the Function URL.

### Frontend (AWS Amplify)

1. Connect this repository in **AWS Amplify Hosting**.
2. Enable **Monorepo** and set the root directory to **`frontend`**.
3. Add environment variable **`NEXT_PUBLIC_API_URL`** set to your `sardisense-api` Lambda Function URL (no trailing slash).
4. Save and deploy.

---

## AI Tools Used

* **Google Gemini:** Used for brainstorming the architecture, drafting boilerplate code for FastAPI/Next.js/Leaflet components, debugging deployment and API issues, generating the README, and creating the favicon icon.

---

## License

Built for **WeMakeDevs × AWS Winter Hacks 2026**.