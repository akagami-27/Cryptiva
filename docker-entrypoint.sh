#!/bin/sh
set -eu

# ClamAV runs as a dedicated Kubernetes/Compose sidecar. The application must
# never start its own one-shot database updater or silently fall back to clamscan.
sed \
    -e "s/^TCPAddr .*/TCPAddr ${CLAMAV_HOST}/" \
    -e "s/^TCPSocket .*/TCPSocket ${CLAMAV_PORT}/" \
    /app/config/clamdscan.conf > "${CLAMAV_CONFIG_PATH}"
chown node:node "${CLAMAV_CONFIG_PATH}"
chmod 640 "${CLAMAV_CONFIG_PATH}"
exec gosu node node /app/server.js
