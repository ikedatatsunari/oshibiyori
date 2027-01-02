#!/bin/bash
# フォルダを zip にして、下書きリリース（書き込める人だけが見られる）に置き、置けた大きさを確かめる
# 使い方: GH_TOKEN と GH_REPO を渡して save.sh フォルダ 名前
set -euo pipefail
: "${GH_REPO:?}" "${GH_TOKEN:?}" "${GITHUB_RUN_ID:?}"
TAG="sns-footage-${GITHUB_RUN_ID}"
ZIP="${RUNNER_TEMP:-/tmp}/$2.zip"
rm -f "$ZIP"
python3 - "$1" "$ZIP" <<'P'
import os, sys, zipfile
src, dst = sys.argv[1:]
with zipfile.ZipFile(dst, 'w', zipfile.ZIP_STORED) as z:
    for d, _, fs in os.walk(src):
        for f in fs:
            z.write(os.path.join(d, f), os.path.relpath(os.path.join(d, f), src))
P
cd /
for n in 1 2 3; do
  gh release view "$TAG" >/dev/null 2>&1 || gh release create "$TAG" --draft --title "SNS footage ${GITHUB_RUN_ID}" --notes "SNS用の録画（非公開の下書き）" || true
  if gh release upload "$TAG" "$ZIP" --clobber; then
    WANT=$(wc -c < "$ZIP" | tr -d ' ')
    GOT=$(gh release view "$TAG" --json assets --jq ".assets[]|select(.name==\"$2.zip\")|.size")
    if [ "$WANT" = "$GOT" ]; then echo "saved $2.zip $GOT bytes"; exit 0; fi
  fi
  sleep $((n * 10))
done
echo "could not save $2.zip" >&2
exit 1
