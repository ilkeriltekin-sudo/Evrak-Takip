#!/usr/bin/env bash
# Android manifestine bildirim, alarm ve kamera izinlerini ekler.
set -euo pipefail
M="android/app/src/main/AndroidManifest.xml"
[ -f "$M" ] || { echo "Manifest bulunamadi: $M"; exit 1; }
add() { grep -q "$1" "$M" || sed -i "s#</manifest>#    <uses-permission android:name=\"$1\" />\n</manifest>#" "$M"; }
add android.permission.POST_NOTIFICATIONS
add android.permission.SCHEDULE_EXACT_ALARM
add android.permission.USE_EXACT_ALARM
add android.permission.RECEIVE_BOOT_COMPLETED
add android.permission.VIBRATE
add android.permission.CAMERA
echo "Manifest guncellendi."
