#!/usr/bin/env bash
# Deploy the AIDODO AI Outsourcing site to GitHub Pages (bitcard1-art/outsourcing-aidodo).
set -euo pipefail
cd "$(dirname "$0")"

MSG="${1:-site: update}"
git add -A
if git diff --cached --quiet; then
  echo "nothing to commit"
else
  git commit -m "$MSG"
fi
git push origin main
echo "pushed. live at https://bitcard1-art.github.io/outsourcing-aidodo/ (custom domain once bpo.aidodo.kr resolves)"
