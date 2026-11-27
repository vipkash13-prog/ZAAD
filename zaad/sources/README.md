# Upstream snapshots

`fetch.sh` and `openiti.txt` run on GitHub-hosted runners through
`.github/workflows/zaad-sources.yml` on the `zaad-sources` branch, which keeps the raw
files (commit `267c748b6d58736bf87c32749838ea852705889e`). `MANIFEST.tsv` records each file's SHA-256.

`../scripts/generate_content.py` turns that snapshot into `../content/generated/`:

    git worktree add /tmp/zaad-sources zaad-sources
    python3 -I zaad/scripts/generate_content.py /tmp/zaad-sources/zaad/sources/raw zaad/content/generated

| Data | Source | License |
| --- | --- | --- |
| Hadith collections (Arabic) | fawazahmed0/hadith-api @ df57907 | Unlicense |
| Quiz exam items (reviewed subset) | MBZUAI ArabicMMLU, Islamic Studies | CC BY-NC-SA 4.0 |
| Hisnul Muslim | hisnmuslim.com API | free distribution per the author's notice |
| Surah metadata | Tanzil quran-data.xml | CC BY 3.0 |
| Bidaya (prophets), Ibn Hisham, Shamail, Isti'ab | OpenITI corpus | CC BY-NC-SA 4.0 |
