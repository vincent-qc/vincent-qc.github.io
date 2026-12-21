#!/bin/sh
set -eu
cd "$(dirname "$0")"
dir=$(mktemp -d)
cp index.html "$dir/"
NODE_PATH="$PWD/../old/node_modules" ../old/node_modules/.bin/esbuild main.jsx --bundle --jsx=automatic --minify --outfile="$dir/app.js"
exec python3 -m http.server 5187 --bind 127.0.0.1 --directory "$dir"
