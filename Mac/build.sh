#!/bin/bash
set -eu
cd "$(dirname "$0")"
out=${1:-../dist}
bundle="$out/扑通.app"
mkdir -p "$bundle/Contents/MacOS" "$bundle/Contents/Resources"
cp Info.plist "$bundle/Contents/"
python3 ../web/build.py
cp ../dist/scene.html "$bundle/Contents/Resources/扑通.html"
cp ../LICENSE ../CREDITS.md "$bundle/Contents/Resources/"
if [ -f Seal.icns ];then cp Seal.icns "$bundle/Contents/Resources/";fi
xcrun swiftc -swift-version 5 -target arm64-apple-macos14 -module-cache-path "${TMPDIR:-/tmp}/putong-swift-cache" -O -o "$bundle/Contents/MacOS/Putong" main.swift PreviewLink.swift Updates.swift
codesign --force --sign - "$bundle"
codesign --verify --strict "$bundle"
python3 package.py "$bundle"
