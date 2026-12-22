#!/bin/sh
# 配信するファイルを変えたのに sw.js の版を上げていなければ失敗する。
# 使い方：sh tools/check-sw-version.sh origin/main
set -eu
base=$1
git rev-parse --verify --quiet "$base^{commit}" >/dev/null || { echo "$base がありません" >&2; exit 2; }
version() { grep '^const VERSION' || true; }
if git diff --quiet "$base" -- index.html manifest.json sw.js icons src vendor; then
  echo "配信するファイルに変更なし"
elif [ "$(git show "$base:sw.js" 2>/dev/null | version)" = "$(version < sw.js)" ]; then
  echo "配信するファイルが変わっています。sw.js の VERSION を上げてください" >&2
  exit 1
else
  echo "sw.js の版は更新済み"
fi
