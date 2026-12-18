#!/bin/sh
set -eu
cd "$(dirname "$0")"
dir=$(mktemp -d)
sh build.sh "$dir"
exec python3 -m http.server 5188 --bind 127.0.0.1 --directory "$dir"
