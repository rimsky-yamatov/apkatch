#!/usr/bin/env bash
# Builds docs/template/template.apk: classes.dex + resources.arsc + default icons.
# The per-app manifest, config, assets and signature are produced in the browser (docs/lib).
# Requires: openjdk (javac), aapt, dalvik-exchange (dx) and libandroid-23-java (android.jar).
set -euo pipefail
cd "$(dirname "$0")"
ROOT=$(pwd)/..
OUT=$ROOT/build/template
ANDROID_JAR=${ANDROID_JAR:-/usr/share/java/com.android.android-23.jar}
DX=${DX:-/usr/share/java/com.android.dx.jar}
rm -rf "$OUT" && mkdir -p "$OUT/classes" "$OUT/gen"

# 1. Java -> class -> dex (Java 8 bytecode so dx can read it)
javac --release 8 -Xlint:-options -cp "$ANDROID_JAR" -d "$OUT/classes" $(find src -name '*.java')
java -cp "$DX" com.android.dx.command.Main --dex --min-sdk-version=21 --output="$OUT/classes.dex" "$OUT/classes"

# 2. resources.arsc + compiled manifest/res via aapt (manifest is replaced later in the browser)
aapt package -f -M AndroidManifest.xml -S res -I "$ANDROID_JAR" --min-sdk-version 21 --target-sdk-version 33 -F "$OUT/base.apk" -J "$OUT/gen"

# 3. add classes.dex, store everything for easy re-zipping
cp "$OUT/classes.dex" "$OUT/classes.dex.tmp"
( cd "$OUT" && mv classes.dex.tmp classes.dex && zip -q -j base.apk classes.dex )
mkdir -p "$ROOT/docs/template"
cp "$OUT/base.apk" "$ROOT/docs/template/template.apk"
unzip -l "$ROOT/docs/template/template.apk"
