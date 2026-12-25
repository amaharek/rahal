#!/bin/sh
# Builds the Android app and opens it. Uses the phone or emulator that is connected, and starts
# the emulator called "rahal" if there is none. Run it with `make android`.
set -eu
cd "$(dirname "$0")/.."

: "${ANDROID_HOME:=$HOME/Library/Android/sdk}"
if [ -z "${JAVA_HOME:-}" ] && [ -d /opt/homebrew/opt/openjdk@21 ]; then
  JAVA_HOME=/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home
fi
export ANDROID_HOME JAVA_HOME
PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$PATH"
command -v adb >/dev/null && [ -d "${JAVA_HOME:-/nowhere}" ] || {
  echo "The Android tools aren't installed yet. See \"The phone apps\" in README.md." >&2
  exit 1
}

if ! adb devices | grep -q 'device$'; then
  echo "Starting the emulator..."
  # shellcheck disable=SC2086 # The options are meant to split.
  log="${TMPDIR:-/tmp}/rahal-emulator.log"
  nohup emulator -avd rahal -no-metrics ${EMULATOR_OPTIONS:-} >"$log" 2>&1 &
  emulator=$!
  waited=0
  until [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ]; do
    if ! kill -0 "$emulator" 2>/dev/null || [ "$waited" -ge 300 ]; then
      tail -20 "$log" >&2
      echo "The emulator didn't start. Its messages are above and in $log." >&2
      exit 1
    fi
    sleep 1
    waited=$((waited + 1))
  done
fi

(cd frontend && npx cap sync android)
(cd mobile/android && ./gradlew --quiet installDebug)
# "localhost" on the phone now reaches this computer, over the cable too.
port=$(echo "$NEXT_PUBLIC_RAHAL_SITE" | sed -n 's|^http://localhost:\([0-9]*\).*|\1|p')
[ -z "$port" ] || adb reverse "tcp:$port" "tcp:$port" >/dev/null
adb shell am start -n app.rahal.game/.MainActivity >/dev/null
echo "Rahal is open on $(adb shell getprop ro.product.model | tr -d '\r')."
