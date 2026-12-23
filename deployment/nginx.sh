#!/usr/bin/env bash
set -euo pipefail

# Use the inherited stderr descriptor after the container drops privileges.
exec /usr/sbin/nginx -e stderr "$@"
