#!/usr/bin/env bash
set -euo pipefail
umask 077

cd /home/frappe/frappe-bench

if [[ $(id -u) == 0 ]]; then
    frappe_group=$(id -g frappe)
    chown "frappe:$frappe_group" sites
    chmod 0755 sites
    exec setpriv --reuid=frappe --regid="$frappe_group" --init-groups "$0" "$@"
fi

if [[ ${1:-} != serve ]]; then
    exec "$@"
fi

# Fail closed if Liara overlaps releases. Use stop-before-start deployments.
exec 9>sites/.farzam-runtime.lock
if ! flock --nonblock 9; then
    echo "The site disk is already in use by another Farzam release." >&2
    exit 1
fi

if [[ -e sites/assets && ! -L sites/assets ]]; then
    echo "Expected sites/assets to be absent or a symbolic link." >&2
    exit 1
fi
ln -sfn "$PWD/assets" sites/assets

export FRAPPE_SITE_NAME_HEADER=farzam-erp-staging
export BACKEND=127.0.0.1:8000 SOCKETIO=127.0.0.1:9000 NGINX_LISTEN_PORT=8080
export TRUST_UPSTREAM_FORWARDED_PROTO=on UPSTREAM_REAL_IP_RECURSIVE=off
export GUNICORN_WORKERS=2 GUNICORN_THREADS=2
if [[ ${FARZAM_LOW_MEMORY:-0} == 1 ]]; then
    export GUNICORN_WORKERS=1
fi

env/bin/python /opt/farzam/configure.py
unset DB_BOOTSTRAP_USER DB_BOOTSTRAP_PASSWORD ERP_ADMIN_PASSWORD
unset REDIS_CACHE_URL REDIS_QUEUE_URL

state="sites/$FRAPPE_SITE_NAME_HEADER/.farzam-erp-version"
if [[ -f $state ]]; then
    previous=$(<"$state")
    if [[ $(printf '%s\n' "$previous" "$FARZAM_ERP_VERSION" | sort -V | head -n 1) != "$previous" ]]; then
        echo "This site already ran a newer ERPNext release. Restore its backup before downgrading." >&2
        exit 1
    fi
fi
if [[ ! -f $state ]] || [[ $(<"$state") != "$FARZAM_ERP_VERSION" ]]; then
    if [[ -f $state ]]; then
        bench --site "$FRAPPE_SITE_NAME_HEADER" backup --with-files
    fi
    bench --site "$FRAPPE_SITE_NAME_HEADER" migrate
    printf '%s\n' "$FARZAM_ERP_VERSION" > "$state"
fi

pids=()
stop_children() {
    trap - TERM INT
    kill -TERM "${pids[@]}" 2>/dev/null || true
    wait || true
}
trap 'stop_children; exit 0' TERM INT

start.sh & pids+=("$!")
node apps/frappe/socketio.js & pids+=("$!")
if [[ ${FARZAM_LOW_MEMORY:-0} == 1 ]]; then
    bench worker --queue short,default,long & pids+=("$!")
else
    bench worker --queue short,default & pids+=("$!")
    bench worker --queue long & pids+=("$!")
fi
bench schedule & pids+=("$!")
nginx-entrypoint.sh & pids+=("$!")

set +e
wait -n "${pids[@]}"
status=$?
stop_children
if [[ $status == 0 ]]; then
    status=1
fi
exit "$status"
