#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:?Android SDK is required}}"
tools="$sdk/build-tools/${BUILD_TOOLS:-35.0.0}"
platform="$sdk/platforms/android-${ANDROID_API:-35}/android.jar"
temporary="$(mktemp -d)"
trap 'rm -rf -- "$temporary"' EXIT
mkdir -p "$temporary/classes" "$temporary/dex" "$temporary/res/drawable-nodpi" out
cp ../frontend/public/icon-192.png "$temporary/res/drawable-nodpi/minetrack.png"

"$tools/aapt2" compile --dir "$temporary/res" -o "$temporary/resources.zip"
"$tools/aapt2" link -I "$platform" --manifest AndroidManifest.xml \
  --version-code "${GITHUB_RUN_NUMBER:-1}" --version-name "1.0.${GITHUB_RUN_NUMBER:-1}" \
  -o "$temporary/unsigned.apk" "$temporary/resources.zip"
javac --release 8 -classpath "$platform" -d "$temporary/classes" MainActivity.java
jar cf "$temporary/classes.jar" -C "$temporary/classes" .
"$tools/d8" --min-api 26 --lib "$platform" --output "$temporary/dex" "$temporary/classes.jar"
zip -q -j "$temporary/unsigned.apk" "$temporary/dex/classes.dex"
"$tools/zipalign" -f 4 "$temporary/unsigned.apk" "$temporary/aligned.apk"

keytool -genkeypair -keystore "$temporary/debug.jks" -storepass android -keypass android \
  -alias minetrack-debug -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=MineTrack Test"
"$tools/apksigner" sign --ks "$temporary/debug.jks" --ks-pass pass:android \
  --out out/MineTrack.apk "$temporary/aligned.apk"
"$tools/apksigner" verify --verbose out/MineTrack.apk
"$tools/aapt2" dump badging out/MineTrack.apk | sed -n '1,5p'
