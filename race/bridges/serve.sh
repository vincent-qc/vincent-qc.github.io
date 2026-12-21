#!/bin/sh
set -eu
cd "$(dirname "$0")"
out=$(mktemp -d)
cp index.html "$out/"
NODE_PATH="$PWD/../../old/node_modules" ../../old/node_modules/.bin/esbuild demo.js --bundle --outfile="$out/demo.js"
exec python3 -m http.server 5198 --bind 127.0.0.1 --directory "$out"
