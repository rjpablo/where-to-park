#!/bin/bash
# Redirect-only deploy of the OLD address (where-to-park EAS project).
#   ./deploy.sh staging -> where-to-park--staging.expo.app  -> https://parkaboo--staging.expo.app
#   ./deploy.sh prod    -> where-to-park.expo.app           -> https://parkaboo.expo.app   (rj's OK first)
set -euo pipefail
cd "$(dirname "$0")"
target="${1:-}"
case "$target" in
  staging) export EXPO_PUBLIC_REDIRECT_ORIGIN=https://parkaboo--staging.expo.app; args="--alias staging" ;;
  prod)    export EXPO_PUBLIC_REDIRECT_ORIGIN=https://parkaboo.expo.app; args="--prod" ;;
  *) echo "usage: $0 staging|prod"; exit 2 ;;
esac
printf "export const TARGET = '%s';\n" "$EXPO_PUBLIC_REDIRECT_ORIGIN" > lib/target.ts
rm -rf public dist && mkdir -p public/.well-known
cp ../public/.well-known/assetlinks.json public/.well-known/
cp ../public/app-ads.txt public/
export CI=1
npx expo export -p web --clear > /tmp/web-redirect-export.log 2>&1 || { tail -30 /tmp/web-redirect-export.log; exit 1; }
grep -rq "$EXPO_PUBLIC_REDIRECT_ORIGIN" dist/server || { echo "redirect origin not in server bundle"; exit 1; }
npx -y eas-cli@latest deploy $args --non-interactive 2>&1 | tee /tmp/web-redirect-deploy.log | grep -E "URL|Alias|rror" || true
