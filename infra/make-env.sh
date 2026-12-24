#!/bin/sh
# Writes .env with fresh local secrets. Never overwrites an existing file.
set -eu
[ -f .env ] && exit 0
secret() { LC_ALL=C tr -dc 'a-zA-Z0-9' </dev/urandom | head -c 48; }
umask 077
while IFS= read -r line; do
  case "$line" in
    *=GENERATE) printf '%s=%s\n' "${line%%=*}" "$(secret)" ;;
    *) printf '%s\n' "$line" ;;
  esac
done <.env.example >.env
echo "Created .env with fresh local secrets."
