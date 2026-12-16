#!/bin/sh
# Builds the one-site version: hub/site/ = the menu page + the four explorables (only the files a browser needs).
set -e
cd "$(dirname "$0")"
rm -rf site && mkdir site
cp index.html site/index.html
for d in gps quiet sky shazam; do
  mkdir -p "site/$d"
  cp "../$d/index.html" "../$d/style.css" "site/$d/"
  cp -r "../$d/src" "site/$d/src"
  [ -d "../$d/vendor" ] && cp -r "../$d/vendor" "site/$d/vendor"
done
echo "built hub/site"
