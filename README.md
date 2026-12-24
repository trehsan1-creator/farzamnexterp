# Farzam Next ERP — Local development

The active project runs ERPNext v15 locally on Docker and WSL2. `compose.local.yaml` defines the local services; `frontend/` contains the Vue interface. Existing local databases, volumes and configuration must be preserved.

Project state, decisions and handoff are recorded in [docs/PROJECT_STATE.md](docs/PROJECT_STATE.md), [docs/DECISIONS.md](docs/DECISIONS.md) and [docs/HANDOFF.md](docs/HANDOFF.md).

The local Compose configuration uses the upstream ERPNext image directly.

## Quality checks

Run with the project's existing Node.js installation.

```sh
node scripts/check.mjs --quick
node scripts/check.mjs --full
```

From another directory, pass the absolute path to `scripts/check.mjs`.
Quick checks the project layout and Git whitespace, then runs Typecheck and the regression suites.
Full adds the production build, local page and Frappe ping checks, and Foundation in read-only mode.
Foundation requires the running Vite proxy on `127.0.0.1:5173`, local Peyda fonts, Playwright and its installed Chromium. Set `PLAYWRIGHT_PATH` if the existing Playwright installation is outside the module search path.
Exit codes are `0` for PASS, `1` for FAIL, and `2` for BLOCKED. FAIL takes precedence if both FAIL and BLOCKED occur.
