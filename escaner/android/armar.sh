#!/bin/bash
# Arma el APK sin Android Studio ni el SDK de Google: usa los paquetes de Ubuntu y las clases de Android que publica
# Robolectric en Maven Central. Requisitos: apt-get install aapt apksigner zipalign dalvik-exchange, y un JDK.
# Uso: android/armar.sh [salida.apk]
set -euo pipefail
AQUI="$(cd "$(dirname "$0")" && pwd)"
SAL="$(realpath -m "${1:-$AQUI/../sonda.apk}")"
cd "$AQUI"
callado() { "$@" 2> >(grep -vE 'Picked up|^warning|^Note:|^[0-9]+ warning' >&2); }
T="${TMPDIR:-/tmp}/sonda-apk"; rm -rf "$T"; mkdir -p "$T/clases" "$T/assets"
V=14-robolectric-10818077
JAR="${ANDROID_JAR:-$HOME/.cache/sonda/android-all-$V.jar}"
[ -f "$JAR" ] || { mkdir -p "$(dirname "$JAR")"; curl -fL --retry 4 -o "$JAR.tmp" "https://repo.maven.apache.org/maven2/org/robolectric/android-all/$V/android-all-$V.jar"; mv "$JAR.tmp" "$JAR"; }
cp -r ../app "$T/assets/app"
callado javac -nowarn --release 8 -encoding UTF-8 -cp "$JAR" -d "$T/clases" java/mx/sonda/obd/*.java
callado dalvik-exchange --dex --min-sdk-version=26 --output="$T/classes.dex" "$T/clases"
aapt package -f -M AndroidManifest.xml -S res -A "$T/assets" -I "$JAR" -F "$T/a.apk"
(cd "$T" && aapt add a.apk classes.dex > /dev/null)
zipalign -f 4 "$T/a.apk" "$T/b.apk"
# Llave de pruebas, a la vista a propósito: así cualquier sesión puede armar una actualización que se instale encima.
[ -f pruebas.keystore ] || callado keytool -genkeypair -keystore pruebas.keystore -storepass android -keypass android -alias pruebas -keyalg RSA -keysize 2048 -validity 10950 -dname "CN=Sonda pruebas"
callado apksigner sign --ks pruebas.keystore --ks-pass pass:android --ks-key-alias pruebas --min-sdk-version 26 --out "$SAL" "$T/b.apk"
rm -f "$SAL.idsig"
callado apksigner verify --min-sdk-version 26 "$SAL"
ls -la "$SAL"
