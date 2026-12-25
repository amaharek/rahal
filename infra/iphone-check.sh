#!/bin/sh
# Checks the iPhone app in the Simulator: it opens in the phone's language, starts today's game, is
# still the same player after it is closed, and shows its screen. CI runs it after `make ios`.
# Usage: iphone-check.sh <the API's log> <database address> <folder for pictures>
set -eu
log=$1 database=$2 pictures=$3
app=app.rahal.game
mkdir -p "$pictures"

count() { psql "$database" -Atc "select count(*) from $1"; }
# Waits until a command prints at least the number asked for.
until_at_least() {
  what=$1 wanted=$2
  shift 2
  for _ in $(seq 60); do
    [ "$("$@")" -ge "$wanted" ] && { echo "ok: $what"; return; }
    sleep 1
  done
  echo "Never happened: $what" >&2
  picture problem || true
  tail -40 "$log" >&2
  exit 1
}
picture() { xcrun simctl io booted screenshot "$pictures/$1.png" 2>/dev/null; }
heard() { grep -c "$1" "$log" || true; }

# A fresh phone, set to Arabic.
xcrun simctl terminate booted "$app" || true
xcrun simctl get_app_container booted "$app" app >/dev/null
built=$(mktemp -d)/App.app
cp -R "$(xcrun simctl get_app_container booted "$app" app)" "$built"
xcrun simctl uninstall booted "$app"
xcrun simctl install booted "$built"
psql "$database" -qc "truncate players cascade"
: >"$log"

open_app() { xcrun simctl launch booted "$app" -AppleLanguages "($1)"; }
open_app ar
until_at_least "the app opened in Arabic" 1 heard "lang=ar"
until_at_least "it started today's game" 1 count games
sleep 3
picture arabic
swift infra/read-picture.swift "$pictures/arabic.png" ar-SA

before=$(heard "POST /api/games")
xcrun simctl terminate booted "$app"
open_app ar
until_at_least "it opened again" $((before + 1)) heard "POST /api/games"
[ "$(count players)" = 1 ] || { echo "The app forgot who was playing." >&2; exit 1; }
echo "ok: it is still the same player"

# A new phone in English, to read the screen.
xcrun simctl uninstall booted "$app"
xcrun simctl install booted "$built"
open_app en
until_at_least "it opened in English" 1 heard "lang=en"
sleep 3
picture english
words=$(swift infra/read-picture.swift "$pictures/english.png")
echo "$words"
for word in Rahal English Menu Today Practice Race Rankings Stats; do
  echo "$words" | grep -q "$word" || { echo "Not on the screen: $word" >&2; exit 1; }
done
echo "ok: the screen shows the game and the tabs"
