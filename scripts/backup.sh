#!/bin/sh
set -eu
: "${DATABASE_URL:?DATABASE_URL required}"
: "${BACKUP_DIR:?BACKUP_DIR must point to persistent encrypted storage}"
umask 077
mkdir -p "$BACKUP_DIR"
file="$BACKUP_DIR/legacy27-$(date -u +%Y%m%dT%H%M%SZ).dump"
trap 'rm -f "$file.tmp"' EXIT
pg_dump --format=custom --no-owner --file="$file.tmp" "$DATABASE_URL"
mv "$file.tmp" "$file"
