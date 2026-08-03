# RPM Staff Console (Google Apps Script)

Thin staff-facing console over the authoritative FastAPI RPM/IoT backend. The
configured console monitors the complete RPM roster and supports manual vitals,
CCM/BHI enrollment, consent capture/renewal, and consent-aware billing status.

If `RPM_API_URL` is unset, it clearly switches to a standalone demo backed by
Google Sheets with the original **Jackson** and **Jimmy** sample patients.

## What it does

| Piece | Role |
|-------|------|
| `doGet` | Serves the all-patient staff console |
| FastAPI client | Calls roster, manual-vital, enrollment, consent, and status routes |
| `doPost` | Keeps the legacy local watch/device ingest cache available |
| Sheets `Patients` + `Vitals` | Local cache and Jackson/Jimmy demo store |
| Menu **RPM Staff Console** | Sets up cache sheets and can seed demo watch data |

The FastAPI service is the source of truth whenever it is configured. The
Google Sheet is not authoritative for enrollment, consent, or billable status.

## Required Script Properties

In **Apps Script → Project Settings → Script properties**, add:

| Property | Value |
|----------|-------|
| `RPM_API_URL` | Public HTTPS origin for the RPM FastAPI deployment, with no trailing slash (for example `https://rpm.example.com`) |
| `RPM_API_TOKEN` | Operator bearer token matching FastAPI `API_AUTH_TOKEN` |

`RPM_API_TOKEN` may be blank only when the FastAPI deployment has no
`API_AUTH_TOKEN` configured. Do not expose this token in `Dashboard.html` or
client-side JavaScript; `Code.gs` adds it server-side.

`SPREADSHEET_ID` is managed automatically. `DEVICE_MAP_JSON` remains optional
for the de-prioritized watch bridge.

> **Infrastructure dependency:** Apps Script executes on Google's servers and
> cannot reach `localhost`. `RPM_API_URL` must be a publicly reachable HTTPS
> deployment, reverse proxy, or temporary tunnel. See
> [`docs/RPM_CONSOLE_INTEGRATION.md`](../../docs/RPM_CONSOLE_INTEGRATION.md).

## Deploy in Google Apps Script

### Option A — Bound to a spreadsheet (recommended)

1. Create a Google Sheet named e.g. `RPM Staff Console`.
2. **Extensions → Apps Script**.
3. Paste `Code.gs` into `Code.gs`, add an HTML file named `Dashboard` and paste `Dashboard.html`.
4. Replace `appsscript.json` (Project Settings → Show `appsscript.json`) with the file in this folder.
5. Save, then run `setupWorkbook` once (authorize when prompted).
6. Add `RPM_API_URL` and `RPM_API_TOKEN` under **Project Settings → Script properties**.
7. **Deploy → New deployment → Web app**
   - Execute as: **Me**
   - Who has access: restrict to signed-in, authorized staff; do not deploy anonymously
8. Open the web app URL for the dashboard.

Leave `RPM_API_URL` unset only when intentionally using demo mode. In that
mode, **RPM Staff Console → Seed Jackson/Jimmy demo vitals** adds local samples.

### Option B — clasp CLI

```bash
npm i -g @google/clasp
clasp login
cd appscript/patient-vitals-dashboard
clasp create --type standalone --title "RPM Staff Console"
clasp push
clasp deploy
```

## Staff workflow

The dashboard populates its patient selector from `GET /v1/roster`. Staff can:

1. Select any roster patient and enter heart rate, SpO₂, blood pressure,
   weight, or glucose.
2. Enroll the patient in CCM (with condition codes) or BHI (with optional
   initiating-visit evidence).
3. Capture or renew verbal, written, or electronic RPM/CCM/BHI consent.
4. View current consent plus RPM, CCM, and provisional BHI monthly status
   alongside the patient's locally cached vitals.

Successful manual readings are written to FastAPI first and then cached in the
`Vitals` sheet for an offline glance. Weight and glucose cache columns are added
to existing workbooks without changing the earlier watch-field positions.

## Legacy local ingest (de-prioritized)

The watch/APK bridge is not the current product path. Manual staff entry is
primary. The old `doPost` cache path remains available so the standalone demo
and existing FitCloudPro mapping tests keep working:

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

In demo mode, `patient_id` must be `jackson` or `jimmy`. With FastAPI
configured, the cache accepts non-empty patient IDs, but this endpoint does not
replace authoritative FastAPI manual-vital entry.

## JS Watch 7 phone APK

This path is **de-prioritized**. Historical bridge docs and fixtures remain
under [`mobile/js-watch7/`](../../mobile/js-watch7/) to preserve the
Jackson/Jimmy demo and field-alias coverage.

## Adding patient data

- **One at a time:** use the console (dashboard forms) — enroll, capture
  consent, and record a manual vital per patient.
- **In bulk:** menu → **4. Setup Bulk Import sheet**, fill one row per
  patient/action, then **5. Run Bulk Import from sheet**. Each row can
  enroll, capture consent, and record one vital in a single pass; rows are
  processed independently so one bad row never blocks the rest. See
  [`docs/RPM_CONSOLE_INTEGRATION.md`](../../docs/RPM_CONSOLE_INTEGRATION.md#adding-patient-data-per-patient-vs-bulk)
  for the exact column layout.

## Verifying ingest without a Google deployment

`scripts/appscript/run-appscript-tests.mjs` runs the real `Code.gs` against
in-memory Sheets and a queueable `UrlFetchApp` fake. It retains all 23 legacy
assertions and adds mocked contract coverage for the API roster, authenticated
manual vitals, consent, CCM/BHI enrollment, combined billing status, clean API
errors, and demo fallback:

```bash
npm run test:appscript
```

CI (`.github/workflows/appscript-ci.yml`) runs this automatically on
changes under `appscript/`, `mobile/js-watch7/`, or `scripts/appscript/`.

## Files

- `appsscript.json` — Apps Script manifest (web app)
- `Code.gs` — FastAPI client, staff actions, local cache, and demo fallback
- `Dashboard.html` — all-patient staff console
- `sample-payload.json` — example watch POST body
