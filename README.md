# Farzam Next ERP staging

ERPNext v15.129.3 on one Liara Docker PaaS app. The upstream Linux amd64 image is pinned by digest. Docker is needed by CI runners only. Staging uses synthetic data.

## Liara deployment

1. Use one private Liara network for the app, managed MariaDB and two Redis services. Keep database and Redis public access disabled.
2. Mount a persistent disk named `sites` at the path in `liara.json`. Use one replica and disable zero-downtime deployments, so an old release stops before the next release can acquire the site disk lock.
3. Configure the following runtime values directly in Liara. A MariaDB login with site-creation and grant permissions is used only for the first successful boot. Keep that login and the administrator password out of GitHub and CI, and remove their bootstrap variables after verification.

| Runtime variable | Purpose |
|---|---|
| `DB_HOST`, `DB_PORT` | Managed MariaDB private host and port. The default port is 3306. |
| `REDIS_CACHE_URL`, `REDIS_QUEUE_URL` | Two private Redis connection URLs. Include credentials through Liara runtime secrets. |
| `DB_BOOTSTRAP_USER`, `DB_BOOTSTRAP_PASSWORD` | One-time MariaDB site-creation credentials. |
| `ERP_ADMIN_PASSWORD` | One-time Administrator password. |

4. Link the Liara app to GitHub branch `main`. Enable auto-deployment after checks pass using Liara's GitHub integration (`autoDeploy` and `checkSuite`). Use the existing GitHub integration instead of adding a Liara token to GitHub.
5. On the first Liara release, verify HTTPS, Administrator login, a real queue job and scheduled job, Socket.IO upgrade, private database access, and persistence after an app restart. Test a database and file restore to a separate synthetic site. Save an encrypted off-host copy, including the site encryption key, through an approved path.

The GitHub workflow builds the image and exercises first boot, Administrator login, and a restart with synthetic credentials. The app creates its site once, takes a backup before a version migration, and refuses to start over a newer migrated site. For rollback after a migration, restore the matching database and site files into an isolated site before any cutover.

[Liara staging architecture, price and test gates](LIARA.md)
