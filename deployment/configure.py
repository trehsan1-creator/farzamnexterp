"""Write bench settings and bootstrap the single staging site when needed."""

import json
import os
from pathlib import Path


SITE = "farzam-erp-staging"
SITES = Path("sites")


def required(name):
    value = os.environ.get(name)
    if not value:
        raise SystemExit(f"Missing deployment setting: {name}")
    return value


def main():
    settings = SITES / "common_site_config.json"
    config = json.loads(settings.read_text()) if settings.exists() else {}
    queue_url = required("REDIS_QUEUE_URL")
    config.update(
        db_host=required("DB_HOST"),
        db_port=int(os.environ.get("DB_PORT", "3306")),
        redis_cache=required("REDIS_CACHE_URL"),
        redis_queue=queue_url,
        redis_socketio=queue_url,
        socketio_port=9000,
        webserver_host="127.0.0.1",
        webserver_port=8000,
    )
    pending = settings.with_suffix(".json.new")
    pending.write_text(json.dumps(config) + "\n")
    pending.chmod(0o600)
    pending.replace(settings)
    (SITES / "apps.txt").write_text("frappe\nerpnext\n")

    site_path = SITES / SITE
    if (site_path / ".farzam-site-ready").is_file():
        return
    if site_path.exists():
        raise SystemExit("An incomplete staging site exists. Inspect it before retrying setup.")

    options = {
        "db_root_username": required("DB_BOOTSTRAP_USER"),
        "db_root_password": required("DB_BOOTSTRAP_PASSWORD"),
        "admin_password": required("ERP_ADMIN_PASSWORD"),
        "db_type": "mariadb",
        "db_host": config["db_host"],
        "db_port": config["db_port"],
        "mariadb_user_host_login_scope": "%",
        "install_app": ("erpnext",),
    }
    # Bench resolves its sites directory from its working directory.
    os.chdir(SITES)
    from frappe.commands.site import new_site

    new_site.callback(site=SITE, **options)
    (Path(SITE) / ".farzam-site-ready").touch()


if __name__ == "__main__":
    main()
