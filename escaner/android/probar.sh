#!/bin/bash
# Prueba la parte nativa sin teléfono ni emulador, con las clases verdaderas de Android 14 y 15 (Robolectric).
# Requisitos: los de armar.sh, JDK 17 o más nuevo y Maven. La primera vez baja unos 350 MB. Uso: android/probar.sh
set -euo pipefail
AQUI="$(cd "$(dirname "$0")" && pwd)"; C="$HOME/.cache/sonda"; T="${TMPDIR:-/tmp}/sonda-pruebas"
mkdir -p "$C/android" "$T"
"$AQUI/armar.sh" "$T/app.apk" > /dev/null # deja listos los recursos y el manifiesto
for v in 14-robolectric-10818077 15-robolectric-12650502; do
  f="$C/android/android-all-$v.jar"
  [ -f "$f" ] || { curl -fL --retry 4 --retry-delay 6 -o "$f.tmp" "https://repo.maven.apache.org/maven2/org/robolectric/android-all/$v/android-all-$v.jar"; mv "$f.tmp" "$f"; }
done
[ -d "$C/robolectric" ] || (cd "$AQUI/pruebas" && mvn -q -B dependency:copy-dependencies -DoutputDirectory="$C/robolectric")
mkdir -p "$T/java" "$T/clases/com/android/tools"
while IFS='|' read -r k v; do [ -n "$k" ] || continue; d="$T/java/$(dirname "${k//.//}")"; mkdir -p "$d"; printf 'package %s;\n%s\n' "${k%.*}" "$v" > "$d/${k##*.}.java"; done < "$AQUI/pruebas/sustitutos.txt"
A="${TMPDIR:-/tmp}/sonda-apk"
printf 'android_merged_manifest=%s\nandroid_resource_apk=%s\nandroid_merged_assets=%s\nandroid_custom_package=mx.sonda.obd\n' "$AQUI/AndroidManifest.xml" "$A/a.apk" "$A/assets" > "$T/clases/com/android/tools/test_config.properties"
CP="$C/robolectric/*:$C/android/android-all-14-robolectric-10818077.jar"
javac -nowarn --release 17 -encoding UTF-8 -cp "$CP" -d "$T/clases" $(find "$T/java" -name '*.java') "$AQUI"/java/mx/sonda/obd/*.java "$AQUI/pruebas/VidaTest.java" 2> >(grep -vE 'Picked up|^Note:|warning' >&2)
ABRE=(); for p in java.lang java.lang.reflect java.util java.io java.net java.security java.text java.nio; do ABRE+=(--add-opens "java.base/$p=ALL-UNNAMED"); done
java -Drobolectric.offline=true -Drobolectric.dependency.dir="$C/android" -Drobolectric.usePreinstrumentedJars=false "${ABRE[@]}" -cp "$T/clases:$CP" org.junit.runner.JUnitCore mx.sonda.obd.VidaTest 2>&1 | grep -vE '^\s+at (java|jdk|org\.junit|org\.robolectric|sun|android|com\.android)|Picked up'
