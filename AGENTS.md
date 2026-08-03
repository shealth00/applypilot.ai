# AGENTS.md

## Local agent handoff (from Cloud Agent)

To continue this repo on your machine instead of a Cloud Agent:

1. Clone or open `https://github.com/shealth00/applypilot.ai` in **Cursor Desktop**.
2. Fetch the branch you care about (example — vitals / Watch 7 work):
   ```bash
   git fetch origin
   git checkout cursor/patient-vitals-appscript-c2d7
   ```
   Or stay on `main` after that PR is merged.
3. In the Agents input, use a **local** agent (do **not** select **Cloud**).
4. Optional: in the Agents Window, open the finished cloud run → **Move to → Local** (only if a local agent for this repo already exists).
5. Install deps once locally: `cd web && npm ci`, and `python3 -m venv .venv && source .venv/bin/activate && pip install -e ".[dev]"`.
6. Cloud Secrets / VM snapshot do **not** transfer — recreate any `.env` or API keys on your machine. Drop the JS Watch 7 APK under `mobile/js-watch7/apks/` locally if needed.

## Cursor Cloud specific instructions

### Project overview

applypilot.ai is a job application tracking tool with two components:

| Component | Location | Tech | Run |
|-----------|----------|------|-----|
| Web frontend | `web/` | Next.js 16, React 19, TypeScript, Tailwind CSS 4 | `cd web && npm run dev` (port 3000) |
| Domain package | `src/applypilot/` | Python 3.12, pytest | `source .venv/bin/activate && pytest` |

### Caveats

- **Google Drive:** The project path may be under a Drive-synced folder. Files are also reachable via the Google Drive web/app. If sync conflicts or slow `node_modules` appear, clone to a non-Drive path for heavy builds or ensure only one active working copy.
- The full codebase is on `main` (merged via PR #3). Older draft PRs for the standalone web and Python branches may still exist on GitHub but are superseded; close them if they are no longer needed.
- `python3.12-venv` must be installed (`sudo apt-get install -y python3.12-venv`) before creating the Python venv. The update script handles this.
- Next.js 16 has breaking API changes from earlier versions. See `web/AGENTS.md` — always check `node_modules/next/dist/docs/` before writing Next.js code.
- The Python package has no runtime dependencies; `pytest` is the only dev dependency.
- ESLint config uses the flat config format (`eslint.config.mjs`) with `eslint-config-next`.

### Commands reference

See `README.md` for the full scripts table. Key commands:

- **Dev (frontend):** `npm run dev` from repo root, or `cd web && npm run dev`
- **Lint (frontend):** `npm run lint` from root, or `cd web && npm run lint`
- **Build (frontend):** `npm run build` from root, or `cd web && npm run build`
- **Web CI parity (root):** `npm run ci:web`
- **Python tests:** `source .venv/bin/activate && pytest`
- **Apps Script ingest tests (Jackson/Jimmy watch payloads):** `npm run test:appscript` — runs `appscript/patient-vitals-dashboard/Code.gs` against mocked Apps Script globals to verify FitCloudPro/JS Watch 7 payloads resolve to the correct patient, with no Google deployment needed.

CI workflows: **`web-ci.yml`** (Next.js lint + build on `web/` changes), **`python-ci.yml`** (`pytest` when `src/` or `tests/` change), **`appscript-ci.yml`** (mocked ingest tests when `appscript/`, `mobile/js-watch7/`, or `scripts/appscript/` change).

## JS Watch 7 / FitCloudPro — Jackson & Jimmy

- Patient records for **Jackson** and **Jimmy** are seeded by `ensureSetup_()` in `Code.gs` (`DEFAULT_PATIENTS`) — created automatically on first `doPost`/`setupWorkbook`, no manual step needed.
- Per-patient FitCloudPro population is proven by `npm run test:appscript` (23 assertions): canonical payloads, FitCloudPro field aliases, `device_id` → patient resolution via the `Devices` sheet / `DEVICE_MAP_JSON`, rejection of unmapped device ids, and the dashboard grouping readings by patient.
- **Still an external/manual action** (cannot be done from an agent session): install the real APK on each phone (`mobile/js-watch7/apks/`, gitignored), deploy `appscript/patient-vitals-dashboard/` to a real Google account via clasp or the Apps Script editor, and confirm the real APK's JSON shape matches `mobile/js-watch7/sample-fitcloudpro-payload.json` (extend `normalizeWatchPayload_()` + add a test fixture if it differs).
