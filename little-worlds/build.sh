#!/bin/sh
set -eu
cd "$(dirname "$0")"
# The viewer loads the active coordinated checkpoint as team.json.
cp ../agents/full/full.bin ../agents/full/LICENSE.openai "$1/"
cp ../agents/build/duel.json "$1/team.json"
cp ../agents/build/fountain.json ../agents/build/placement.json ../agents/recurrent/bootstrap.bin ../agents/recurrent/open.bin ../agents/recurrent/actors.bin index.html gallery.html body.glb "$1/"
export NODE_PATH="$PWD/../old/node_modules"
../old/node_modules/.bin/esbuild app=main.jsx fort=fort.jsx full-worker=../agents/full/worker.mjs --bundle --jsx=automatic --minify --outdir="$1"
