#!/bin/zsh
set -e
cd -- "$(dirname -- "$0")"
echo "Checking Tuna's API connections..."
npm run check
echo "Starting Tuna. Keep this terminal open while testing."
npm start
