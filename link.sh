#!/bin/sh
# docs/sokol.js supplies the GL functions. The flag is not in package.blood, because native tests refuse it.
exec wasm-ld --allow-undefined "$@"
