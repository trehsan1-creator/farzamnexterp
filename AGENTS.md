# Farzam Next ERP operating instructions

## Communication

- Communicate with the product owner in Persian. Explain decisions, progress, errors, questions, and approval requests in plain language.
- Keep code, technical identifiers, and engineering documentation in English where appropriate.

## Execution

- Own technical setup, configuration, integration, troubleshooting, and testing whenever the environment permits. Use official documentation, first-party tools and skills, and established software.
- Avoid unnecessary questions. When blocked, explain the specific limitation in Persian and ask for the smallest action only the owner can take.
- Verify each step with evidence. Reserve claims of deployment success for checks against a running instance.
- Use [farzamnexterp](https://github.com/trehsan1-creator/farzamnexterp) as the source of truth for deployment configuration. Preserve upstream ERPNext core.

## Credentials and approvals

- Configure Liara MCP, Agent Skills, CLI, GitHub integration, and other tools directly. Request credentials only through a masked local prompt or approved credential store.
- Use least-privilege, time-limited credentials. Protect them in local credential storage or the CI secret store and inject them only where needed. Keep secrets out of chat, logs, terminal output, command history, source files, and GitHub.
- Keep Liara infrastructure MCP separate from Farzam business MCP, with separate identities and credentials.
- Obtain explicit owner approval in Persian before paid resource creation, cost increases, destructive or irreversible operations, permission changes or broader access grants, production deployment, or major architectural changes. For paid changes, state the purpose, exact resources, and estimated monthly total before requesting approval.

## Current milestone

- Build a reproducible, synthetic-data ERPNext staging site directly on Liara. A local Docker engine is optional.
- Prefer managed Liara services and minimal maintenance. Verify compatibility, scope, and cost before provisioning. Consider a Liara Linux VPS only after documenting why the managed path cannot reliably meet the requirements and obtaining approval for the architecture change.
- Verify HTTPS, administrator login, workers, scheduler, realtime, private networking, site-file persistence, migrations, and backup restoration in staging.
- Keep custom UI, business modules, and Farzam business MCP out of this milestone.
