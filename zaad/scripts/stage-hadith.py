"""Import pinned Arabic editions into a local review database, never the app bundle."""
import argparse
import hashlib
import json
import sqlite3
from pathlib import Path


EDITIONS = {
    "bukhari": "f887d8724f75fb6e1d5d29342a173af5346ad9b933173c85e6e3cb570063ea33",
    "muslim": "2cb296f3455ff8a3da9f6a0ca3de75da675788b2fb446ad316df297838e48217",
    "tirmidhi": "22b7ffbbca9beb5d4f108cc0389a3cd16917876b3ceb32993c46e1554afd871b",
}
REVISION = "df57907be35291c91ad6a6691180e22ca9920784"
SOURCE = "https://raw.githubusercontent.com/fawazahmed0/hadith-api/" + REVISION
REVIEW_REASONS = (
    "edition rights, Arabic text against a reference edition, canonical citation, "
    "and attributed grade"
)


def stage(db, edition, path):
    size = 500
    raw = path.read_bytes()
    digest = hashlib.sha256(raw).hexdigest()
    if digest != EDITIONS[edition]:
        raise ValueError(f"Unexpected edition fingerprint: {edition}")
    records = json.loads(raw)["hadiths"]
    rows = []
    missing = 0
    keys = set()
    for record in records:
        text = record["text"]
        if not text.strip():
            missing += 1
            continue
        token = str(record["hadithnumber"])
        if token in keys:
            raise ValueError(f"Duplicate identifier: {edition} {token}")
        keys.add(token)
        rows.append((
            edition, token, str(record.get("arabicnumber", "")), text,
            json.dumps(record["reference"], ensure_ascii=False),
            json.dumps(record["grades"], ensure_ascii=False),
            hashlib.sha256(text.encode()).hexdigest(),
        ))
    with db:
        db.execute(
            "INSERT OR IGNORE INTO editions VALUES (?, ?, ?, ?, ?)",
            (edition, f"{SOURCE}/editions/{path.name}", digest, len(records), missing),
        )
        for start in range(0, len(rows), size):
            db.executemany("""
                INSERT OR IGNORE INTO hadith
                    (edition, source_number, arabic_number, text, reference, grades, text_sha256)
                VALUES (?, ?, ?, ?, ?, ?, ?)
            """, rows[start:start + size])
    print(f"{edition}: {len(rows)} staged, {missing} without Arabic text")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("snapshots", type=Path)
    parser.add_argument("database", type=Path)
    args = parser.parse_args()
    if args.database.resolve().is_relative_to(Path(__file__).resolve().parents[1]):
        parser.error("Store source review databases outside the application's directory.")
    args.database.touch(mode=0o600, exist_ok=True)
    db = sqlite3.connect(args.database)
    try:
        db.execute("PRAGMA foreign_keys = ON")
        db.executescript("""
            CREATE TABLE IF NOT EXISTS editions (
                code TEXT PRIMARY KEY, url TEXT NOT NULL, sha256 TEXT NOT NULL,
                source_count INTEGER NOT NULL, missing_text INTEGER NOT NULL
            );
            CREATE TABLE IF NOT EXISTS hadith (
                edition TEXT NOT NULL REFERENCES editions(code),
                source_number TEXT NOT NULL, arabic_number TEXT NOT NULL,
                text TEXT NOT NULL, reference TEXT NOT NULL, grades TEXT NOT NULL,
                text_sha256 TEXT NOT NULL,
                PRIMARY KEY (edition, source_number)
            );
            CREATE INDEX IF NOT EXISTS hadith_text_digest ON hadith(text_sha256);
            CREATE VIEW IF NOT EXISTS pending_hadith AS
                SELECT edition, source_number, arabic_number, reference, grades FROM hadith;
        """)
        for edition in EDITIONS:
            stage(db, edition, args.snapshots / f"ara-{edition}.min.json")
        duplicates = db.execute("""
            SELECT COUNT(*) - COUNT(DISTINCT text_sha256) FROM hadith
        """).fetchone()[0]
        print(f"Exact duplicate text occurrences across editions: {duplicates}")
        print(f"Review required: {REVIEW_REASONS}.")
    finally:
        db.close()


if __name__ == "__main__":
    main()
