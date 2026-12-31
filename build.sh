#!/bin/sh
# Builds the page into docs/. Needs Blood 0.0.29, Clang and wasm-ld.
set -eu
cd "$(dirname "$0")"
BLOOD_WASM_LD="$PWD/link.sh" blood build gallery --target wasm32-unknown-unknown --emit cdylib -o docs/gallery.wasm
