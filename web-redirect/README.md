# web-redirect (Parkaboo rename)

A tiny Expo Router server project that keeps the old web address alive after the rename to Parkaboo.
It deploys into the ORIGINAL EAS project (slug `where-to-park`, id 811e8d6d-…), so it takes over
`where-to-park.expo.app` (with `--prod`) or `where-to-park--staging.expo.app` (with `--alias staging`).
The real website now deploys to the separate `parkaboo` EAS project (see web-host.json and
/workspace/wtp-test/deploy-web.sh).

What it serves:
- `/.well-known/assetlinks.json` and `/app-ads.txt`: copied from ../public at deploy time and served
  directly (HTTP 200, no redirect). Android App Link verification for 1.1.4 and older installs, and
  AdMob's app-ads.txt crawl of the Play listing's developer website, both need this.
- Everything else: HTTP 301 to the same path and query on the new origin
  (`EXPO_PUBLIC_REDIRECT_ORIGIN`, e.g. https://parkaboo.expo.app).

Deploy: `./deploy.sh staging` or `./deploy.sh prod` (prod only with rj's OK).
Never change or delete the where-to-park preview subdomain: EAS reserves subdomains permanently,
so a released name can never be claimed again.
