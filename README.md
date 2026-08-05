# applypilot.ai

Web application lives in [`web/`](./web/) (Next.js App Router, TypeScript, Tailwind CSS).

Core domain models for tracking job applications live in [`src/applypilot/`](./src/applypilot/).

Hospital microbiology interview coach (Silver Cross–style complex lab prep) lives in [`interview-coach/microbiology-silver-cross/`](./interview-coach/microbiology-silver-cross/).

## Workspace location (Google Drive)

The project directory may live under **Google Drive** (e.g. Google Drive for desktop). The same files are available **in the cloud** via [Google Drive](https://drive.google.com) and locally wherever Drive syncs them on your machine.

**Tips when the repo is on Drive:**

- Prefer **GitHub** as the source of truth; clone or pull to refresh after moving folders.
- After relocating, open a terminal in the **new** project root and reinstall: `cd web && npm ci`, and recreate `.venv` for Python if needed.
- Large generated folders (`web/node_modules`, `web/.next`) sync slowly; they are gitignored. Avoid editing the same clone from two machines before Drive finishes syncing.

## Local development

### Web frontend

```bash
cd web
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

**From the repo root** you can also run the web dev server without `cd web`: `npm run dev` (see scripts table).

### Python domain package

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
pip install -e ".[dev]"
```

### Patient vitals Apps Script (Jackson & Jimmy)

Google Apps Script web app that stores watch vitals in Sheets and serves a dashboard:

- Source: [`appscript/patient-vitals-dashboard/`](./appscript/patient-vitals-dashboard/)
- Setup and deploy steps: [`appscript/patient-vitals-dashboard/README.md`](./appscript/patient-vitals-dashboard/README.md)
- **JS Watch 7 phone APK** drop zone + ingest wiring: [`mobile/js-watch7/`](./mobile/js-watch7/)

## Scripts

| Command | Description |
|---------|--------------|
| `npm run zip` | Build `applypilot.ai-complete.zip` and `applypilot.ai-source.zip`; see [`PROJECT_MAP.md`](./PROJECT_MAP.md) |
| `npm run ci:web` | `npm ci` + lint + production build inside `web/` (mirrors CI) |
| `npm run dev` | Same as `cd web && npm run dev` |
| `npm run lint` | Same as `cd web && npm run lint` |
| `npm run build` | Same as `cd web && npm run build` |
| _(in `web/` only)_ `npm run start` | Production server |
| `pytest` (with `.venv`) | Python domain tests |

### Extra git remote (e.g. `shealthmedia`)

There is no `shealthmedia` remote in the default clone. To pull from another fork or org, add it once, then pull a **branch name** (not the remote name alone):

```bash
git remote add shealthmedia https://github.com/ORG/applypilot.ai.git
git fetch shealthmedia
git pull shealthmedia main
```

Replace `ORG` and `main` with the organization and branch you use.

## Deploy / host (web)

The Next.js app lives under **`web/`** and supports two build modes (see [`web/next.config.ts`](web/next.config.ts)):

| Mode | When | Output |
|------|------|--------|
| **standalone** (default) | `npm run build` with no extra env | Node server; used by [`web/Dockerfile`](web/Dockerfile), Vercel, etc. |
| **static export** | `NEXT_OUTPUT_MODE=export` | Static files for GitHub Pages |

### Vercel (dashboard)

1. In [Vercel](https://vercel.com/new), import this GitHub repo.
2. Set **Root Directory** to `web`, then deploy. You get a `*.vercel.app` URL; add a custom domain under Project Settings → Domains.

### Vercel CLI (local)

```bash
cd web
npx vercel login
npx vercel        # preview
npx vercel --prod
```

### Docker (Fly.io, Railway, ECS, etc.)

From the repository root:

```bash
docker build -f web/Dockerfile -t applypilot-web web
docker run -p 3000:3000 applypilot-web
```

Open [http://localhost:3000](http://localhost:3000). Push the image to a registry and run it on your platform of choice.

### GitHub Pages (static)

[`.github/workflows/deploy-github-pages.yml`](.github/workflows/deploy-github-pages.yml) builds with `NEXT_OUTPUT_MODE=export` on every push to `main` (validates the static export). **Deploying** to Pages is opt-in so pushes do not fail before the feature is turned on:

1. **Enable Pages:** **Settings → Pages → Build and deployment** → source **GitHub Actions**.
2. **Opt in to deploy on push:** **Settings → Secrets and variables → Actions → Variables** → add `GITHUB_PAGES_DEPLOY` = `true`.
3. Or use **Actions → Deploy web to GitHub Pages → Run workflow** (always runs build + deploy).

- **Live URL (after a successful deploy):** `https://shealth00.github.io/applypilot.ai/`

The workflow sets `NEXT_PUBLIC_BASE_PATH=/applypilot.ai` so assets resolve under the default project Pages path.

If **Deploy to GitHub Pages** fails with “Failed to create deployment” / HTTP 404, Pages is still disabled: complete step **1** above, then **re-run** the workflow. The deploy job also runs a quick API check and exits with a clear error when Pages is off.

### GitHub Actions (optional Vercel CLI deploy)

[`.github/workflows/vercel-deploy.yml`](./.github/workflows/vercel-deploy.yml) runs on **manual** `workflow_dispatch` and deploys from `web/` using the Vercel CLI. Add repository secrets `VERCEL_TOKEN`, `VERCEL_ORG_ID`, and `VERCEL_PROJECT_ID`. If you use Vercel’s normal Git integration for the same branch, skip this workflow to avoid duplicate deploys.

### CI

- [`.github/workflows/web-ci.yml`](.github/workflows/web-ci.yml) — ESLint + production **Next.js** build when `web/` changes.
- [`.github/workflows/python-ci.yml`](.github/workflows/python-ci.yml) — **`pytest`** when `src/applypilot/` or `tests/` change.

## Usage example

```python
from datetime import date
from applypilot import ApplicationStatus, JobApplication

app = JobApplication(
    company="OpenAI",
    role="Software Engineer",
    source="Careers page",
    applied_on=date.today(),
)

app.transition_to(ApplicationStatus.APPLIED)
app.transition_to(ApplicationStatus.INTERVIEW)
app.transition_to(ApplicationStatus.OFFER)
```
