#!/usr/bin/env python3
"""Fetch public-domain photographs from Wikimedia Commons for the demo catalogue.

Only files whose Commons licence is Public domain or CC0 are accepted, so the seed
set carries no attribution obligation. Provenance for every downloaded file is
written to public/seed/CREDITS.md and public/seed/sources.json.

Usage:
    python3 scripts/fetch-seed-photos.py            # fill in anything missing
    python3 scripts/fetch-seed-photos.py --force    # re-download everything

Offline fallback: scripts/gen-seed-images.py renders procedural stand-ins with the
same filenames, so the build never depends on a successful fetch.
"""
from __future__ import annotations

import argparse
import io
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request

from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
OUT = os.path.join(ROOT, "public", "seed")
CREDITS = os.path.join(OUT, "CREDITS.md")
MANIFEST = os.path.join(OUT, "sources.json")

API = "https://commons.wikimedia.org/w/api.php"
UA = "celeslib-gallery-seed/1.0 (local demo asset fetch)"
TARGET = (1200, 1500)  # 4:5 portrait
PER_THEME = 5

THEMES = {
    "aurora": ["aurora borealis night sky", "aurora australis", "northern lights"],
    "kelp": ["kelp forest underwater", "giant kelp", "underwater seaweed", "seaweed forest"],
    "dune": ["sand dunes desert", "erg dunes sahara", "namib desert dunes", "sand ripples"],
    "tide": ["ocean waves shore", "sea waves beach", "breaking wave", "coast waves rocks"],
    "ash": ["bromo unsplash", "volcano unsplash", "volcanic eruption unsplash"],
    "signal": ["city skyline night lights", "city at night", "night skyline"],
}

# Titles that mean "not a photograph of the thing" — Commons search is generous.
# Orbital imagery is excluded explicitly: an ISS or MODIS frame of a volcano is a
# satellite picture, not a photograph of the landscape the album claims to show.
NOT_A_PHOTO = re.compile(
    r"drawing|painting|diagram|map\b|chart|graph|poster|logo|seal\b|coat of arms|"
    r"screenshot|illustration|engraving|lithograph|sketch|icon\b|flag\b|"
    r"\bmodis\b|\biss\b|satellite image|international space station|from space\b|"
    r"earth observatory|landsat|expedition \d+ crew|\borbit\b|"
    r"dirtbike|motocross|motorcycle",
    re.IGNORECASE,
)

FREE_LICENCES = re.compile(r"^(public domain|cc0|pd\b|no restrictions)", re.IGNORECASE)


def api(params: dict) -> dict:
    url = f"{API}?{urllib.parse.urlencode(params)}"
    last: Exception | None = None
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
            with urllib.request.urlopen(req, timeout=45) as res:
                return json.loads(res.read().decode("utf-8"))
        except Exception as exc:  # noqa: BLE001
            last = exc
            time.sleep(2 * (attempt + 1))
    raise RuntimeError(f"GET {url} failed: {last}")


def strip_html(value: str) -> str:
    return re.sub(r"<[^>]+>", "", value or "").strip()


SEARCH_CACHE = os.path.join(ROOT, ".cache", "commons")


def search(query: str, limit: int = 100) -> list[dict]:
    os.makedirs(SEARCH_CACHE, exist_ok=True)
    slug = re.sub(r"[^a-z0-9]+", "-", query.lower()).strip("-")
    cache_path = os.path.join(SEARCH_CACHE, f"{slug}.json")
    if os.path.exists(cache_path):
        with open(cache_path, encoding="utf-8") as fh:
            data = json.load(fh)
    else:
        data = api(
            {
                "action": "query",
                "format": "json",
                "formatversion": "2",
                "generator": "search",
                "gsrsearch": f"filetype:bitmap {query}",
                "gsrnamespace": "6",
                "gsrlimit": str(limit),
                "prop": "imageinfo",
                "iiprop": "url|size|extmetadata|mime",
                "iiurlwidth": "1600",
            }
        )
        with open(cache_path, "w", encoding="utf-8") as fh:
            json.dump(data, fh)
        time.sleep(1.0)  # be a good Commons citizen

    out = []
    for page in data.get("query", {}).get("pages", []):
        info = (page.get("imageinfo") or [{}])[0]
        meta = info.get("extmetadata", {})
        licence = strip_html(meta.get("LicenseShortName", {}).get("value", ""))
        if not FREE_LICENCES.match(licence):
            continue
        if NOT_A_PHOTO.search(page.get("title", "")):
            continue
        if info.get("mime") not in ("image/jpeg", "image/png"):
            continue
        if (info.get("width") or 0) < 1200 or (info.get("height") or 0) < 1200:
            continue
        thumb = info.get("thumburl") or info.get("url")
        if not thumb:
            continue
        out.append(
            {
                "title": page.get("title", "").removeprefix("File:"),
                "creator": strip_html(meta.get("Artist", {}).get("value", "")) or "unknown",
                "license": licence,
                "license_url": strip_html(meta.get("LicenseUrl", {}).get("value", "")),
                "foreign_landing_url": info.get("descriptionurl"),
                "original_url": info.get("url"),
                "download_url": thumb,
                "width": info.get("width"),
                "height": info.get("height"),
            }
        )
    return out


def download(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=120) as res:
        return res.read()


def crop_to_ratio(img: Image.Image, ratio: float = TARGET[0] / TARGET[1]) -> Image.Image:
    w, h = img.size
    if w / h > ratio:  # too wide
        new_w = int(h * ratio)
        left = (w - new_w) // 2
        return img.crop((left, 0, left + new_w, h))
    new_h = int(w / ratio)
    top = int((h - new_h) * 0.42)  # bias upward: skies and horizons read better
    return img.crop((0, top, w, top + new_h))


def save_pair(img: Image.Image, stem: str) -> tuple[int, int]:
    img = crop_to_ratio(img.convert("RGB")).resize(TARGET, Image.Resampling.LANCZOS)
    full = os.path.join(OUT, f"{stem}.jpg")
    img.save(full, "JPEG", quality=84, optimize=True, progressive=True)
    thumb = img.copy()
    thumb.thumbnail((600, 750), Image.Resampling.LANCZOS)
    thumb_path = os.path.join(OUT, f"{stem}-thumb.jpg")
    thumb.save(thumb_path, "JPEG", quality=80, optimize=True)
    return os.path.getsize(full), os.path.getsize(thumb_path)


def load_manifest() -> dict:
    if os.path.exists(MANIFEST):
        try:
            with open(MANIFEST, encoding="utf-8") as fh:
                return json.load(fh)
        except json.JSONDecodeError:
            return {}
    return {}


def write_credits(manifest: dict) -> None:
    lines = [
        "# Seed photo credits",
        "",
        "Demo images in this folder come from Wikimedia Commons, filtered to **public domain /",
        "CC0** files only, so no attribution is legally required. Provenance is recorded here",
        "anyway so the demo assets stay auditable.",
        "",
        "Regenerate with `python3 scripts/fetch-seed-photos.py --force`.",
        "Offline fallback: `python3 scripts/gen-seed-images.py`.",
        "",
        "| file | title | creator | licence | source |",
        "| --- | --- | --- | --- | --- |",
    ]
    for stem in sorted(manifest):
        item = manifest[stem]
        title = (item.get("title") or "untitled").replace("|", "\\|")[:90]
        creator = (item.get("creator") or "unknown").replace("|", "\\|")[:50]
        lines.append(
            f"| `{stem}.jpg` | {title} | {creator} | {item.get('license', '')} "
            f"| [Commons]({item.get('foreign_landing_url')}) |"
        )
    with open(CREDITS, "w", encoding="utf-8") as fh:
        fh.write("\n".join(lines) + "\n")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--force", action="store_true", help="re-download existing files")
    args = ap.parse_args()

    os.makedirs(OUT, exist_ok=True)
    manifest = load_manifest()
    used = {v.get("original_url") for v in manifest.values()}
    incomplete: list[str] = []

    for theme, queries in THEMES.items():
        # Fill only the free slots: a file already on disk (a real photo or a
        # procedural stand-in) counts as done, so a partial theme never rewrites
        # the images it already has and never reports a false gap.
        if args.force:
            slots = list(range(1, PER_THEME + 1))
        else:
            slots = [i for i in range(1, PER_THEME + 1) if not os.path.exists(os.path.join(OUT, f"{theme}-{i}.jpg"))]
        picked = PER_THEME - len(slots)
        for query in queries:
            if not slots:
                break
            try:
                candidates = search(query)
            except Exception as exc:  # noqa: BLE001 - a network hiccup must not abort the run
                print(f"[{theme}] search '{query}' failed: {exc}", file=sys.stderr)
                continue

            for item in candidates:
                if not slots:
                    break
                if item["original_url"] in used:
                    continue
                stem = f"{theme}-{slots[0]}"
                try:
                    img = Image.open(io.BytesIO(download(item["download_url"])))
                    img.load()
                    full_b, thumb_b = save_pair(img, stem)
                except Exception as exc:  # noqa: BLE001
                    print(f"[{theme}] skip {item['title'][:40]}: {exc}", file=sys.stderr)
                    continue
                used.add(item["original_url"])
                manifest[stem] = item
                slots.pop(0)
                picked += 1
                print(f"{stem}.jpg {full_b // 1024}KB (thumb {thumb_b // 1024}KB) — {item['title'][:60]}")
                time.sleep(0.3)

        if picked < PER_THEME:
            print(f"[{theme}] only {picked}/{PER_THEME} images", file=sys.stderr)
            incomplete.append(theme)

    with open(MANIFEST, "w", encoding="utf-8") as fh:
        json.dump(manifest, fh, indent=2, ensure_ascii=False, sort_keys=True)
    write_credits(manifest)

    if incomplete:
        print(f"incomplete themes: {', '.join(incomplete)} — run scripts/gen-seed-images.py for the gaps")
        return 1
    print(f"done — {len(manifest)} images, credits at {os.path.relpath(CREDITS, ROOT)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
