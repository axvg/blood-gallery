#!/bin/sh
# Builds the page into docs/. Needs Blood 0.0.29, Clang and wasm-ld.
set -eu
cd "$(dirname "$0")"
BLOOD_WASM_LD="$PWD/link.sh" blood build gallery --target wasm32-unknown-unknown --emit cdylib -o docs/gallery.wasm

version=$(cat docs/app.js docs/sokol.js docs/style.css docs/gallery.wasm | sha256sum | cut -c1-8)
sed -i "s/?v=[0-9a-f]*/?v=$version/" docs/index.html
