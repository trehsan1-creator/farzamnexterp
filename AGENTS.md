# Farzam Next ERP operating instructions

## Communication

- Communicate with the product owner in Persian. Explain decisions, progress, errors, questions, and approval requests in plain language.
- Keep code, technical identifiers, and engineering documentation in English where appropriate.

## Execution

- Own technical setup, configuration, integration, troubleshooting, and testing whenever the environment permits. Use official documentation, first-party tools and skills, and established software.
- Avoid unnecessary questions. When blocked, explain the specific limitation in Persian and ask for the smallest action only the owner can take.
- Verify each step with evidence. Reserve claims of deployment success for checks against a running instance.
- Use [farzamnexterp](https://github.com/trehsan1-creator/farzamnexterp) as the source of truth for deployment configuration. Preserve upstream ERPNext core.


## Engineering and continuous improvement

- Add a regression test for each significant fix when feasible. Progressively turn testable engineering principles into automated checks.
- Use existing tools and tests first. Develop quality-control scripts incrementally, modularly, and for maintainability. Select Python, Node.js, or another tool according to actual need.
- Make checks repeatable with concise PASS / FAIL / BLOCKED output and accurate exit codes. Keep fast checks separate from full test suites.
- Run relevant automated checks before extensive manual review. Automated checks must not modify code, databases, or the runtime environment without authorization.
- Use `node scripts/check.mjs --quick` for routine project verification and `--full` when build and local integration checks are in scope. Report blocked checks as incomplete.
- Protect real sessions and sensitive data in security and authentication tests. Passing tests do not guarantee complete security.
- Avoid premature complexity, dependencies, and tooling. Improve rules and tests as the project grows.
- Keep project knowledge, standards, and tests in the repository so the project remains independent of any agent or development environment.
- Select Skill and MCP installations based on actual need, added value, security, and cost reduction. Load only skills relevant to the current task.
- Turn repeatable checks into maintainable permanent scripts where practical.

## Frontend design and verification

- Follow `docs/DESIGN_SYSTEM.md` and the owner-approved visual references. Verify the rendered interface against the relevant reference in each theme and layout.
- Use native Nuxt UI 4 components and Tailwind CSS 4 utilities. Keep shared design values in the central CSS tokens and reference them from component themes and templates. Add a wrapper or dependency only for a demonstrated gap.
- Verify contrast, light and dark themes, Persian RTL, responsive layouts and reduced motion. Extend existing checks for repeatable cases and keep visual evidence outside the repository.
- Implement decorative geometry in CSS or SVG when practical. If a generated raster asset is needed, optimize it to WebP and serve the necessary variant locally. Keep reference mockups outside the runtime bundle.

## Credentials and approvals

- Configure required local tools directly. Request credentials only through a masked local prompt or approved credential store.
- Use least-privilege, time-limited credentials. Protect them in local credential storage or the CI secret store and inject them only where needed. Keep secrets out of chat, logs, terminal output, command history, source files, and GitHub.
- Obtain explicit owner approval in Persian before paid resource creation, cost increases, destructive or irreversible operations, permission changes or broader access grants, production deployment, or major architectural changes. For paid changes, state the purpose, exact resources, and estimated monthly total before requesting approval.
- Obtain explicit owner approval before any agent installs an external tool or changes access permissions.

## Current milestone

- The project is local-only. Preserve the running Docker/WSL2 environment, local database, volumes and untracked work.
- Codex is currently the primary full-stack tool. Antigravity is optional.
- Before business module development, audit the current UI in a browser and establish Farzam Design System v1 with owner approval.
- Use `compose.local.yaml` for the local ERPNext setup and `frontend/` for the UI. Review existing shared Docker scripts before changing them.
- Record current state and handoffs in `docs/`. Do not deploy, alter cloud resources, or create commits, tags, merges or pushes without owner authorization.
