#!/usr/bin/env bash
# Downloads the openly licensed upstream snapshots ZAAD derives its content from.
# Runs on GitHub-hosted runners; every file is recorded with its SHA-256 in MANIFEST.tsv.
set -euo pipefail
out="${1:?output directory}"
mkdir -p "$out"
cd "$out"
report=REPORT.txt
: > "$report"
log() { printf '%s\n' "$*" | tee -a "$report"; }
get() { # url path
  mkdir -p "$(dirname "$2")"
  curl -fsSL --retry 4 --retry-delay 3 -o "$2" "$1"
}

# 1. ArabicMMLU (CC BY-NC-SA 4.0) — Islamic Studies exam questions.
mmlu_sha="$(curl -fsSL https://huggingface.co/api/datasets/MBZUAI/ArabicMMLU | python3 -c 'import json,sys;print(json.load(sys.stdin)["sha"])')"
log "ArabicMMLU revision $mmlu_sha"
curl -fsSL "https://huggingface.co/api/datasets/MBZUAI/ArabicMMLU/tree/$mmlu_sha" |
  python3 -c 'import json,sys;[print(x["path"]) for x in json.load(sys.stdin) if "Islamic" in x["path"]]' > mmlu-dirs.txt
while IFS= read -r dir; do
  for split in dev test; do
    enc="$(python3 -c 'import sys,urllib.parse;print(urllib.parse.quote(sys.argv[1]))' "$dir")"
    get "https://huggingface.co/datasets/MBZUAI/ArabicMMLU/resolve/$mmlu_sha/$enc/$split.csv" "arabicmmlu/$dir/$split.csv" || log "missing $dir/$split"
  done
done < mmlu-dirs.txt

# 2. IslamicFaithQA (Apache-2.0) — curated Arabic questions with reference answers.
faith_sha="$(curl -fsSL https://huggingface.co/api/datasets/QCRI/IslamicFaithQA | python3 -c 'import json,sys;print(json.load(sys.stdin)["sha"])')"
log "IslamicFaithQA revision $faith_sha"
curl -fsSL "https://huggingface.co/api/datasets/QCRI/IslamicFaithQA/tree/$faith_sha?recursive=true" |
  python3 -c 'import json,sys;[print(x["path"]) for x in json.load(sys.stdin) if x["type"]=="file"]' > faith-files.txt
while IFS= read -r path; do
  case "$path" in *.md|*.jsonl|*.json|*.csv|*.parquet|LICENSE*) get "https://huggingface.co/datasets/QCRI/IslamicFaithQA/resolve/$faith_sha/$path" "islamicfaithqa/$path" ;; esac
done < faith-files.txt

# 3. hadith-api (Unlicense) — complete Arabic editions.
rev=df57907be35291c91ad6a6691180e22ca9920784
get "https://raw.githubusercontent.com/fawazahmed0/hadith-api/$rev/editions.json" hadith/editions.json
get "https://raw.githubusercontent.com/fawazahmed0/hadith-api/$rev/info.json" hadith/info.json
python3 - <<'PY' > hadith-list.txt
import json
for book in json.load(open('hadith/editions.json')).values():
    for edition in book['collection']:
        if edition['name'].startswith('ara-'): print(edition['name'])
PY
while IFS= read -r name; do
  get "https://raw.githubusercontent.com/fawazahmed0/hadith-api/$rev/editions/$name.min.json" "hadith/$name.json"
done < hadith-list.txt
log "hadith editions: $(tr '\n' ' ' < hadith-list.txt)"

# 4. Hisnul Muslim (hisnmuslim.com, free distribution per the author's notice).
get https://www.hisnmuslim.com/api/ar/husn_ar.json hisn/index.json
python3 - <<'PY' > hisn-ids.txt
import json
data = json.loads(open('hisn/index.json', encoding='utf-8-sig').read())
for chapter in list(data.values())[0]: print(chapter['ID'])
PY
while IFS= read -r id; do get "https://www.hisnmuslim.com/api/ar/$id.json" "hisn/$id.json"; done < hisn-ids.txt
log "hisn chapters: $(wc -l < hisn-ids.txt)"

# 5. Tanzil metadata (CC BY 3.0).
get https://tanzil.net/res/text/metadata/quran-data.xml tanzil/quran-data.xml || log "tanzil metadata unavailable"

# 6. OpenITI (CC BY-NC-SA 4.0) — discover classical books on the Prophets, Seerah and Companions.
for repo in 0225AH 0300AH 0475AH 0650AH 0750AH 0775AH 0875AH; do
  git clone -q --depth 1 --filter=blob:none --no-checkout "https://github.com/OpenITI/$repo" "openiti-git/$repo" || { log "clone failed $repo"; continue; }
  git -C "openiti-git/$repo" ls-tree -r --name-only HEAD |
    grep -Ei 'Sira|Qisas|Anbiya|Isticab|Usd|Isaba|Ghaba|Shamail|Sahaba|Tabaqat|Bidaya|Zad' >> openiti-listing.txt || true
done
log "OpenITI candidates: $(wc -l < openiti-listing.txt)"

find . -path ./openiti-git -prune -o -type f -print | sort | while IFS= read -r f; do
  printf '%s\t%s\t%s\n' "$(sha256sum "$f" | cut -d' ' -f1)" "$(stat -c %s "$f")" "$f"
done > MANIFEST.tsv
rm -rf openiti-git
