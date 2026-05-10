# AGENTS.md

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

CI workflows: **`web-ci.yml`** (Next.js lint + build on `web/` changes), **`python-ci.yml`** (`pytest` when `src/` or `tests/` change).
