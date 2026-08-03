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
6. Cloud Secrets / VM snapshot do **not** transfer — recreate any `.env` or API keys on your machine. Recreate Apps Script `RPM_API_URL` / `RPM_API_TOKEN` properties in the real Google project. The JS Watch 7 APK is needed only if resuming the deferred device bridge.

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
- **Apps Script RPM console tests:** `npm run test:appscript` — runs `appscript/patient-vitals-dashboard/Code.gs` against mocked Apps Script globals and `UrlFetchApp`; retains the Jackson/Jimmy ingest guarantees and verifies the FastAPI roster/manual-vital/consent/enrollment/status contract without a live deployment.

CI workflows: **`web-ci.yml`** (Next.js lint + build on `web/` changes), **`python-ci.yml`** (`pytest` when `src/` or `tests/` change), **`appscript-ci.yml`** (mocked ingest tests when `appscript/`, `mobile/js-watch7/`, or `scripts/appscript/` change).

## RPM staff console / Jackson & Jimmy fallback

- Product direction is manual staff entry through an all-patient console. With
  `RPM_API_URL` configured, FastAPI `GET /v1/roster` is authoritative and
  `Code.gs` proxies manual vitals, CCM/BHI enrollment, RPM/CCM/BHI consent, and
  monthly status using the operator `RPM_API_TOKEN`.
- Google Apps Script runs on Google's servers and cannot reach `localhost`.
  Real wiring requires a publicly reachable HTTPS FastAPI deployment, reverse
  proxy, or temporary tunnel.
- If `RPM_API_URL` is unset, `ensureSetup_()` seeds **Jackson** and **Jimmy** and
  the original Sheet-backed demo remains usable. The 23 original FitCloudPro
  assertions still protect canonical payloads, field aliases, device mapping,
  rejection of unmapped devices, and per-patient grouping.
- The JS Watch 7 / FitCloudPro APK bridge under `mobile/js-watch7/` is
  **de-prioritized**. Keep its docs and fixtures, but do not treat device ingest
  or the local Sheet as the production source of truth.
- Real Google deployment and live API wiring remain external operations:
  configure Script Properties in the deployed Apps Script project, restrict the
  web app to authorized staff, and use a reachable FastAPI HTTPS URL.
