#!/bin/sh
set -eu
cd "$(dirname "$0")"
out=$(mktemp -d)
cp index.html ../little-worlds/body.glb "$out/"
NODE_PATH="$PWD/../old/node_modules" ../old/node_modules/.bin/esbuild view.js --bundle --outfile="$out/view.js"
exec python3 -m http.server 5197 --bind 127.0.0.1 --directory "$out"
