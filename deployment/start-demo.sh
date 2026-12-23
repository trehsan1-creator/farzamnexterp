#!/usr/bin/env bash
set -euo pipefail
umask 077

cd /home/frappe/frappe-bench
state="$PWD/sites/.demo-services"
install -d -m 0700 "$state"
install -d -m 0750 -o mysql -g mysql "$state/db"
install -d -m 0750 -o redis -g redis "$state/cache" "$state/queue"
install -d -m 0755 -o mysql -g mysql /run/mysqld
socket=/run/mysqld/mysqld.sock

exec 8>"$state/lock"
flock --nonblock 8 || { echo "Demo services are already running on this disk." >&2; exit 1; }

# mysql and redis need to traverse the parent directory without listing it.
chmod 0711 "$state"
if [[ ! -d $state/db/mysql ]]; then
    mariadb-install-db --user=mysql --datadir="$state/db" --auth-root-authentication-method=socket --skip-test-db
fi

pids=()
cleanup() {
    trap - EXIT INT TERM
    if (( ${#pids[@]} )); then
        kill -TERM "${pids[@]}" 2>/dev/null || true
        wait || true
    fi
}
trap cleanup EXIT
trap 'exit 0' TERM INT

mariadbd --user=mysql --datadir="$state/db" --socket="$socket" \
    --bind-address=127.0.0.1 --port=3306 --skip-name-resolve \
    --character-set-server=utf8mb4 --collation-server=utf8mb4_unicode_ci \
    --innodb-buffer-pool-size=128M --max-connections=30 --table-open-cache=256 &
pids+=("$!")
setpriv --reuid=redis --regid=redis --init-groups redis-server --bind 127.0.0.1 \
    --port 6379 --dir "$state/cache" --save "" --maxmemory 64mb --maxmemory-policy allkeys-lru &
pids+=("$!")
setpriv --reuid=redis --regid=redis --init-groups redis-server --bind 127.0.0.1 \
    --port 6380 --dir "$state/queue" --save "" --appendonly yes --maxmemory 64mb &
pids+=("$!")

timeout 90 bash -c 'until mariadb --protocol=SOCKET --socket="$1" -e "SELECT 1" >/dev/null 2>&1; do sleep 2; done' bash "$socket"
export DB_HOST=127.0.0.1 REDIS_CACHE_URL=redis://127.0.0.1:6379 REDIS_QUEUE_URL=redis://127.0.0.1:6380
if [[ ! -f sites/farzam-erp-staging/.farzam-site-ready ]]; then
    export DB_BOOTSTRAP_USER=farzam_bootstrap
    DB_BOOTSTRAP_PASSWORD=$(openssl rand -hex 32)
    export DB_BOOTSTRAP_PASSWORD
    mariadb --socket="$socket" <<SQL
CREATE OR REPLACE USER 'farzam_bootstrap'@'127.0.0.1' IDENTIFIED BY '$DB_BOOTSTRAP_PASSWORD';
GRANT ALL PRIVILEGES ON *.* TO 'farzam_bootstrap'@'127.0.0.1' WITH GRANT OPTION;
SQL
fi

/opt/farzam/start.sh serve &
pids+=("$!")
unset DB_BOOTSTRAP_PASSWORD ERP_ADMIN_PASSWORD

deadline=$((SECONDS + 200))
until [[ -f sites/farzam-erp-staging/.farzam-site-ready ]]; do
    kill -0 "${pids[-1]}" 2>/dev/null || exit 1
    if (( SECONDS >= deadline )); then
        echo "Demo site setup did not finish in time." >&2
        exit 1
    fi
    sleep 2
done
mariadb --socket="$socket" --execute="DROP USER IF EXISTS 'farzam_bootstrap'@'127.0.0.1'"

wait -n "${pids[@]}" || exit $?
exit 1
