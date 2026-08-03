# JS Watch 7 — phone APK bridge (de-prioritized)

The watch/APK ingestion bridge is **de-prioritized**. Manual staff entry through
the [RPM staff console](../../appscript/patient-vitals-dashboard/) is now the
primary workflow. When configured with `RPM_API_URL` and `RPM_API_TOKEN`, that
console loads all patients from the authoritative FastAPI backend and writes
manual vitals, enrollment, consent, and status operations there.

This tree remains for historical bridge work, fixtures, and the standalone
Jackson/Jimmy demo. It is not the source of truth for the production RPM roster.

The content below documents the deferred device path:

```text
Watch (JS Watch 7)
    │ Bluetooth
    ▼
Phone APK  ──POST JSON──►  Apps Script web app (doPost)
                              │
                              ▼
                         Google Sheet (Vitals)
                              │
                              ▼
                         Dashboard (doGet)
```

## Deferred: drop the APK here

Place the installable file in this directory:

```text
mobile/js-watch7/apks/
  FitCloudPro.apk          # or your custom bridge APK
  README.txt               # optional notes (version, source)
```

`*.apk` files are **gitignored** (large binaries). Prefer:

1. Commit only docs + config in git
2. Attach the APK to a **GitHub Release**, or keep it on Drive and link it from `apks/README.txt`

## Install on the phone

1. Enable **Install unknown apps** for your file manager / browser.
2. Install the APK from `apks/`.
3. Pair the **JS Watch 7** over Bluetooth.
4. Confirm the app shows HR / SpO₂ / BP / steps / sleep.

## Deferred: transmission → local cache

Point the phone app (or a small bridge) at the deployed Apps Script **web app
URL** with `POST` + `Content-Type: application/json`. This writes the local
Sheet cache; it does not replace the authoritative FastAPI manual-vital route.

### Preferred payload (explicit patient)

```json
{
  "patient_id": "jackson",
  "heart_rate_bpm": 72,
  "spo2_pct": 98,
  "steps": 540,
  "systolic_mmhg": 118,
  "diastolic_mmhg": 76,
  "source": "js_watch7"
}
```

Use `"jimmy"` for Jimmy’s phone.

### FitCloudPro-style aliases (also accepted)

```json
{
  "device_id": "jackson-phone",
  "hr": 74,
  "bloodOxygen": 97,
  "steps": 320,
  "bloodPressure": { "systolic": 120, "diastolic": 78 },
  "sleep": 6.5,
  "app": "FitCloudPro"
}
```

`device_id` is mapped via the Sheet **Devices** tab (created by Setup):

| device_id | patient_id |
|-----------|------------|
| jackson-phone | jackson |
| jimmy-phone | jimmy |

Edit those rows to match each phone’s real id / MAC / label.

### Sample files

- [`sample-fitcloudpro-payload.json`](./sample-fitcloudpro-payload.json) — alias-style body
- [`device-map.example.json`](./device-map.example.json) — optional Script Property `DEVICE_MAP_JSON`

In Apps Script: **Project Settings → Script properties** → add  
`DEVICE_MAP_JSON` = contents of `device-map.example.json` (optional; Sheet `Devices` is enough).

## Two-phone setup

| Patient | Phone | Watch | `patient_id` / `device_id` |
|---------|-------|-------|----------------------------|
| Jackson | Phone A | JS Watch 7 | `jackson` / `jackson-phone` |
| Jimmy | Phone B | JS Watch 7 | `jimmy` / `jimmy-phone` |

## If the stock FitCloudPro APK cannot POST

Stock FitCloudPro usually syncs only to its own cloud. Options:

1. Use a **custom bridge APK** that reads exported/shared vitals and POSTs here (preferred for this project).
2. Export CSV from the phone periodically and paste into the `Vitals` sheet (manual).
3. Tell us the APK’s exact JSON schema after you add it — we will extend `normalizeWatchPayload_()` in `Code.gs`.

## Verify the mapping before deploying

You don't need a live Google Apps Script deployment to check that a FitCloudPro
payload will land on the right patient. A mocked-GAS test harness runs
`Code.gs`'s real ingest/normalize logic against sample payloads (including
this folder's `sample-fitcloudpro-payload.json`) and asserts each one is
attributed to `jackson` or `jimmy` correctly:

```bash
node scripts/appscript/run-appscript-tests.mjs
# or: npm run test:appscript
```

If your APK's real JSON differs from the sample, add a new payload fixture
here and a matching assertion in
`scripts/appscript/run-appscript-tests.mjs` — that's the fastest way to
confirm field mapping without burning a real device sync.

## Related

- All-patient RPM staff console: [`../../appscript/patient-vitals-dashboard/`](../../appscript/patient-vitals-dashboard/)
- Integration and public-HTTPS requirements: [`../../docs/RPM_CONSOLE_INTEGRATION.md`](../../docs/RPM_CONSOLE_INTEGRATION.md)
- Ingest verification harness: [`../../scripts/appscript/`](../../scripts/appscript/)
