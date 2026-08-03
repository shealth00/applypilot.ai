# RPM Console Integration

The Google Apps Script console in
[`appscript/patient-vitals-dashboard/`](../appscript/patient-vitals-dashboard/)
is a thin staff UI over the authoritative RPM/IoT FastAPI service.

## Behavior

With the API configured, the console:

- Loads **all patients** from `GET /v1/roster`.
- Records staff-entered heart rate, SpO₂, blood pressure, weight, and glucose
  through `POST /v1/patients/{patient_id}/vitals/manual`.
- Enrolls patients in CCM or BHI through `POST /v1/programs/enroll`.
- Captures or renews RPM/CCM/BHI consent and reads current consent status.
- Shows monthly RPM billing, CCM billable status, and provisional BHI status,
  including each response's `consent_status`.
- Leaves downstream normalization, billing logic, and EHR integration to the
  FastAPI service. Apps Script does not write directly to the EHR.

Successful manual readings are cached in the local `Vitals` Sheet for an
offline glance. FastAPI remains the source of truth. If the API URL is unset,
the console clearly enters a Sheet-backed Jackson/Jimmy demo mode; enrollment,
consent, and backend status actions are disabled.

## Script Properties

Set these in **Apps Script → Project Settings → Script properties**:

| Property | Required | Description |
|----------|----------|-------------|
| `RPM_API_URL` | Yes for API mode | Public HTTPS FastAPI origin, without a trailing slash |
| `RPM_API_TOKEN` | When FastAPI `API_AUTH_TOKEN` is configured | Operator bearer token |

Example:

```text
RPM_API_URL=https://rpm.example.com
RPM_API_TOKEN=<same operator secret as FastAPI API_AUTH_TOKEN>
```

The token stays in server-side Apps Script properties. It must not be copied
into `Dashboard.html`, Sheet cells, or browser-side JavaScript.

`SPREADSHEET_ID` is created automatically for the local cache.
`DEVICE_MAP_JSON` is optional and belongs only to the de-prioritized watch
bridge.

## Adding patient data: per-patient vs. bulk

**Per patient** — use the console UI (dashboard forms), which call the same
enroll/consent/manual-vital endpoints described above, one action at a time.

**Bulk** — Apps Script menu items **4. Setup Bulk Import sheet** and
**5. Run Bulk Import from sheet** turn a spreadsheet into a batch importer.
This is the recommended bulk path from Apps Script — it reuses the exact
same per-patient endpoints (enroll, consent, manual vital) row-by-row rather
than requiring multipart CSV upload from Apps Script (which is awkward with
`UrlFetchApp`). Each row is independent: a bad row is recorded with a clear
error in the `status` column and does **not** block the rest of the batch.

Bulk Import sheet columns: `patient_id, mrn, name, dob, program,
conditions, consent_method, consent_obtained_by, vital_type, vital_value,
vital_unit, entered_by, status`. Leave `program` / `consent_method` /
`vital_type` blank on a row to skip that step for that patient — e.g. a
row can enroll-only, or enroll + consent + record one vital, in a single
pass.

`vital_value` accepts `"120/80"` shorthand for `blood_pressure` rows.

This was proven against a real, publicly-reachable FastAPI instance (not
mocked): a 4-row batch enrolled 3 patients across RPM/CCM with consent and
vitals in one call, correctly rejected 1 intentionally-invalid row via the
live server's own validation, and all 3 good patients were confirmed via a
follow-up `GET /v1/roster`.

**Alternative bulk path (backend-only, not Apps Script):** the FastAPI
service also has its own multipart CSV bulk endpoint,
`POST /v1/patients/bulk-upload` (patient_id, program, mrn, name, dob,
conditions columns) — useful for scripted/CI seeding or non-Apps-Script
clients, but it does not carry consent or vitals, so the Apps Script
Bulk Import sheet above is the more complete option for staff.

## Public HTTPS is an infrastructure dependency

**Google Apps Script runs on Google's servers and cannot reach `localhost`, a
loopback address, or a private service that is not reachable from Google's
network.**

For a real Apps Script deployment, `RPM_API_URL` must point to a publicly
reachable HTTPS endpoint. Valid approaches include:

1. A real FastAPI deployment with TLS.
2. A secured public reverse proxy in front of the service.
3. A temporary HTTPS tunnel such as ngrok or Cloudflare Tunnel for controlled
   integration testing.

This is an operational/infra dependency, not a code gap. The repository tests
use a queueable `UrlFetchApp` mock by design and do not claim live connectivity.

## Deployment and security checklist

1. Deploy the RPM FastAPI service or expose it through a controlled HTTPS
   endpoint.
2. Configure FastAPI `API_AUTH_TOKEN`.
3. Set `RPM_API_URL` and matching `RPM_API_TOKEN` in Apps Script.
4. Deploy the web app as the script owner and restrict access to signed-in,
   authorized staff. Do not expose this operator-token proxy anonymously.
5. Run `npm run test:appscript` before copying/deploying Apps Script changes.
6. Verify roster load and one non-production manual reading in the real Google
   deployment once the HTTPS API is reachable.

## Deferred work

The JS Watch 7 / FitCloudPro phone-APK bridge remains documented under
[`mobile/js-watch7/`](../mobile/js-watch7/) but is not the current ingestion
priority. Live end-to-end wiring also remains pending until a reachable API URL
and a real Google Apps Script deployment are available.
