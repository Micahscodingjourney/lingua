#!/usr/bin/env bash
# Downloads the source datasets used by build-seed.mjs into .data/ (git-ignored).
#   KANJIDIC2 + JMdict (common) as JSON: scriptin/jmdict-simplified, CC BY-SA 4.0 (EDRDG)
#   JLPT levels (jlpt_new, Jonathan Waller's lists): davidluzgouveia/kanji-data, MIT
#   How often words are used: rspeer/wordfreq, CC BY-SA 4.0
# Override the release with JMDICT_SIMPLIFIED_TAG=3.6.2+20261208010459
set -euo pipefail
cd "$(dirname "$0")/../.."
mkdir -p .data && cd .data

TAG="${JMDICT_SIMPLIFIED_TAG:-}"
if [ -z "$TAG" ]; then
  # /releases/latest/download/<asset> redirects to the tagged URL; read the tag from it
  TAG=$(curl -sS -o /dev/null -w '%{redirect_url}' \
    https://github.com/scriptin/jmdict-simplified/releases/latest/download/checksums.txt \
    | sed -E 's#.*/download/([^/]+)/checksums.txt#\1#')
fi
echo "jmdict-simplified release: $TAG"
BASE="https://github.com/scriptin/jmdict-simplified/releases/download/${TAG//+/%2B}"
for name in kanjidic2-en jmdict-eng-common; do
  curl -fsSL -o "$name.zip" "$BASE/$name-${TAG//+/%2B}.json.zip"
  unzip -o -q "$name.zip" -d "$name.tmp"
  mv "$name.tmp"/*.json "$name.json"
  rm -rf "$name.tmp" "$name.zip"
done

curl -fsSL -o jlpt-kanji.json \
  https://raw.githubusercontent.com/davidluzgouveia/kanji-data/master/kanji.json
curl -fsSL --create-dirs -o wordfreq/large_ja.msgpack.gz \
  https://raw.githubusercontent.com/rspeer/wordfreq/v3.0.2/wordfreq/data/large_ja.msgpack.gz
echo "$TAG" > jmdict-simplified.version
ls -la
