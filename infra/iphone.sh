#!/bin/sh
# Builds the iPhone app and opens it in the Simulator. Run it with `make ios`.
set -eu
cd "$(dirname "$0")/.."
xcodebuild -version >/dev/null 2>&1 || {
  echo "Xcode isn't installed yet. See \"The phone apps\" in README.md." >&2
  exit 1
}
(cd frontend && npx cap sync ios)
build=mobile/ios/App/build
xcodebuild -quiet -project mobile/ios/App/App.xcodeproj -scheme App -configuration Debug \
  -destination 'generic/platform=iOS Simulator' -derivedDataPath "$build" build

phone=$(xcrun simctl list devices booted | sed -n 's/.*iPhone.*(\([0-9A-F-]\{36\}\)).*/\1/p' | head -1)
if [ -z "$phone" ]; then
  # The newest numbered model, such as "iPhone 17 (", because folding ones have two screens.
  phones=$(xcrun simctl list devices available | grep iPhone || true)
  phone=$( (echo "$phones"; echo "$phones" | grep -E 'iPhone [0-9]+ \(' || true) |
    sed -n 's/.*(\([0-9A-F-]\{36\}\)).*/\1/p' | tail -1)
  [ -n "$phone" ] || { echo "Add an iPhone in Xcode: Window > Devices and Simulators." >&2; exit 1; }
  xcrun simctl bootstatus "$phone" -b >/dev/null
fi
[ -n "${CI:-}" ] || open -a Simulator
xcrun simctl install "$phone" "$build/Build/Products/Debug-iphonesimulator/App.app"
xcrun simctl launch "$phone" app.rahal.game
