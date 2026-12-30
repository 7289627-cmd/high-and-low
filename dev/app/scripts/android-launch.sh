#!/usr/bin/env bash
# Starts the finished Android file on the running emulator, the way a store phone gets it.
# scripts/android-launch.sh <app.aab> <package> <folder for pictures and log>
# Fails if the app closes, reports a crash or shows an empty screen after 45 seconds, on the first start and on the second.
# The Android 10 emulator has a browser part from 2019 that no Play phone still uses, so an empty screen only counts from 80 on.
set -uo pipefail
AAB=$1 PKG=$2 OUT=$3; mkdir -p "$OUT"
[ -f bundletool.jar ] || curl -fsSL -o bundletool.jar https://github.com/google/bundletool/releases/download/1.18.3/bundletool-all-1.18.3.jar
echo "a099cfa1543f55593bc2ed16a70a7c67fe54b1747bb7301f37fdfd6d91028e29  bundletool.jar" | sha256sum -c - || exit 1
[ -f launch.keystore ] || keytool -genkeypair -keystore launch.keystore -storepass android -keypass android -alias t -keyalg RSA -validity 30 -dname CN=launch-test
java -jar bundletool.jar build-apks --bundle="$AAB" --output=app.apks --overwrite --connected-device --ks=launch.keystore --ks-pass=pass:android --ks-key-alias=t --key-pass=pass:android || exit 1
adb uninstall "$PKG" >/dev/null 2>&1
java -jar bundletool.jar install-apks --apks=app.apks || exit 1
BAD=0
for n in 1 2; do
  adb logcat -c
  adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
  for s in 15 45; do sleep $((s == 15 ? 15 : 30)); adb exec-out screencap -p > "$OUT/start$n-${s}s.png"; done
  adb logcat -d > "$OUT/start$n.log"
  PID=$(adb shell pidof "$PKG" | tr -d '\r')
  TOP=$(adb shell dumpsys activity activities | grep -m1 -E 'topResumedActivity|mResumedActivity' | tr -d '\r')
  VIEW=$(grep -oE 'Loading com.google.android.webview version [0-9]+' "$OUT/start$n.log" | grep -oE '[0-9]+$' | tail -1); SIZE=$(stat -c %s "$OUT/start$n-45s.png")
  echo "start $n: browser part ${VIEW:-unknown}, picture $SIZE bytes"
  if grep -A12 'FATAL EXCEPTION' "$OUT/start$n.log" | grep -q "$PKG"; then echo "FAIL start $n: it crashed"; grep -A14 'FATAL EXCEPTION' "$OUT/start$n.log" | head -30; BAD=1
  elif [ -z "$PID" ]; then echo "FAIL start $n: it is not running"; BAD=1
  elif [ "$SIZE" -lt 60000 ] && [ "${VIEW:-99}" -ge 80 ]; then echo "FAIL start $n: the screen is empty"; BAD=1
  elif ! grep -q "$PKG" <<<"$TOP"; then echo "NOTE start $n: something else is in front: $TOP"; else echo "PASS start $n: running as $PID, in front"; fi
  grep -E 'Capacitor/Console|chromium.*(ERROR|Uncaught)' "$OUT/start$n.log" | tail -n 8
  adb shell am force-stop "$PKG"; sleep 2
done
exit $BAD
