# Patient Vitals Watch Dashboard (Google Apps Script)

Dashboard and ingest API for watch vitals for patients **Jackson** and **Jimmy**.

## What it does

| Piece | Role |
|-------|------|
| `doGet` | Serves the HTML patient dashboard |
| `doPost` | Ingests JSON vitals from a smartwatch / middleware |
| Sheets `Patients` + `Vitals` | Durable store (auto-created on first run) |
| Menu **Vitals Dashboard** | Setup sheets + seed sample watch data (bound script) |

### Tracked vitals

- Heart rate (bpm)
- SpO₂ (%)
- Steps
- Blood pressure (systolic / diastolic)
- Skin temperature (°C)
- Sleep hours

## Deploy in Google Apps Script

### Option A — Bound to a spreadsheet (recommended)

1. Create a Google Sheet named e.g. `Patient Vitals — Jackson & Jimmy`.
2. **Extensions → Apps Script**.
3. Paste `Code.gs` into `Code.gs`, add an HTML file named `Dashboard` and paste `Dashboard.html`.
4. Replace `appsscript.json` (Project Settings → Show `appsscript.json`) with the file in this folder.
5. Save, then run `setupWorkbook` once (authorize when prompted).
6. In the sheet: **Vitals Dashboard → Ingest sample watch batch** to seed demo data.
7. **Deploy → New deployment → Web app**
   - Execute as: **Me**
   - Who has access: as needed (Anyone for device POST testing)
8. Open the web app URL for the dashboard.

### Option B — clasp CLI

```bash
npm i -g @google/clasp
clasp login
cd appscript/patient-vitals-dashboard
clasp create --type standalone --title "Patient Vitals Dashboard"
clasp push
clasp deploy
```

## Ingest watch data (POST)

```bash
curl -L -X POST "YOUR_WEB_APP_URL" \
  -H "Content-Type: application/json" \
  -d '{
    "patient_id": "jackson",
    "heart_rate_bpm": 72,
    "spo2_pct": 98,
    "steps": 420,
    "systolic_mmhg": 118,
    "diastolic_mmhg": 76,
    "skin_temp_c": 36.6,
    "sleep_hours": 7.1,
    "source": "apple_watch"
  }'
```

Batch:

```json
{
  "readings": [
    { "patient_id": "jackson", "heart_rate_bpm": 70, "spo2_pct": 98, "source": "garmin" },
    { "patient_id": "jimmy", "heart_rate_bpm": 78, "spo2_pct": 97, "source": "fitbit" }
  ]
}
```

`patient_id` must be `jackson` or `jimmy`.

## JS Watch 7 phone APK

Drop the FitCloudPro / bridge APK under [`mobile/js-watch7/apks/`](../../mobile/js-watch7/) (gitignored). See that folder’s README for install, device→patient mapping, and FitCloudPro field aliases. Ingest accepts both canonical fields and aliases (`hr`, `bloodOxygen`, `bloodPressure`, `device_id`, …).

## Files

- `appsscript.json` — Apps Script manifest (web app)
- `Code.gs` — setup, ingest, dashboard data API
- `Dashboard.html` — UI for Jackson & Jimmy
- `sample-payload.json` — example watch POST body
