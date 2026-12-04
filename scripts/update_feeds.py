#!/usr/bin/env python3
"""Récupère les flux RSS configurés et génère data/feeds.json (zéro dépendance externe)."""

import json
import re
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from html import unescape
from pathlib import Path

FEEDS = [
    {"key": "franceinfo", "name": "Franceinfo", "category": "actu", "url": "https://www.franceinfo.fr/titres.rss"},
    {"key": "france24", "name": "France 24", "category": "actu", "url": "https://www.france24.com/fr/rss"},
    {"key": "rfi", "name": "RFI", "category": "actu", "url": "https://www.rfi.fr/fr/rss"},
    {"key": "vert", "name": "Vert", "category": "ecolo", "url": "https://vert.eco/feed/"},
    {"key": "reporterre", "name": "Reporterre", "category": "ecolo", "url": "https://reporterre.net/spip.php?page=backend-simple"},
    {"key": "lemonde_planete", "name": "Le Monde Planète", "category": "ecolo", "url": "https://www.lemonde.fr/planete/rss_full.xml"},
    {"key": "bonpote", "name": "Bon Pote", "category": "ecolo", "url": "https://bonpote.com/feed/"},
]

HEADERS = {"User-Agent": "BriefingMatinal/1.0 (+https://github.com)"}


def clean_html(text: str) -> str:
    if not text:
        return ""
    stripped = re.sub(r"<[^>]+>", " ", text)
    stripped = unescape(stripped)
    stripped = re.sub(r"\s+", " ", stripped).strip()
    return stripped[:240] + ("…" if len(stripped) > 240 else "")


def parse_pubdate(raw: str) -> tuple[float, str]:
    if not raw:
        return 0.0, "Récent"
    try:
        dt = parsedate_to_datetime(raw)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        ts = dt.timestamp()
        diff_min = max(0, int((datetime.now(timezone.utc) - dt).total_seconds() // 60))
        if diff_min < 60:
            label = f"Il y a {max(1, diff_min)} min"
        elif diff_min < 1440:
            label = f"Il y a {diff_min // 60} h"
        else:
            label = f"Il y a {diff_min // 1440} j"
        return ts, label
    except Exception:
        return 0.0, "Récent"


def fetch_feed(feed_cfg: dict, per_source: int = 4) -> list[dict]:
    req = urllib.request.Request(feed_cfg["url"], headers=HEADERS)
    with urllib.request.urlopen(req, timeout=12) as resp:
        raw_xml = resp.read()
    root = ET.fromstring(raw_xml)

    items = []
    # Support RSS (<item>) et Atom (<entry>)
    nodes = root.findall(".//item")
    is_atom = False
    if not nodes:
        nodes = root.findall(".//{http://www.w3.org/2005/Atom}entry")
        is_atom = True

    for idx, node in enumerate(nodes[:per_source]):
        if not is_atom:
            title = (node.findtext("title") or "").strip()
            link = (node.findtext("link") or "").strip()
            desc = clean_html(node.findtext("description") or "")
            pub = node.findtext("pubDate") or ""
        else:
            ns = "{http://www.w3.org/2005/Atom}"
            title = (node.findtext(f"{ns}title") or "").strip()
            link_el = node.find(f"{ns}link")
            link = link_el.attrib.get("href", "") if link_el is not None else ""
            desc = clean_html(node.findtext(f"{ns}summary") or node.findtext(f"{ns}content") or "")
            pub = node.findtext(f"{ns}updated") or node.findtext(f"{ns}published") or ""

        if not title:
            continue
        ts, rel_label = parse_pubdate(pub)
        items.append(
            {
                "id": f"{feed_cfg['key']}-{idx}",
                "source": feed_cfg["name"],
                "sourceKey": feed_cfg["key"],
                "category": feed_cfg["category"],
                "title": unescape(title),
                "summary": desc,
                "link": link,
                "published": rel_label,
                "_ts": ts,
            }
        )
    return items


def build_feeds_payload() -> dict:
    collected = []
    for feed in FEEDS:
        try:
            collected.extend(fetch_feed(feed))
        except Exception as err:
            print(f"[Avertissement] Impossible de lire {feed['name']}: {err}")

    collected.sort(key=lambda x: x["_ts"], reverse=True)
    cleaned = [{k: v for k, v in item.items() if k != "_ts"} for item in collected[:24]]
    return {
        "updated_at": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "items": cleaned,
    }


def main() -> None:
    out_path = Path(__file__).resolve().parent.parent / "data" / "feeds.json"
    payload = build_feeds_payload()
    if payload["items"]:
        out_path.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")
        print(f"OK : {len(payload['items'])} titres enregistrés dans {out_path}")
    else:
        print("Aucun flux récupéré, conservation du fichier data/feeds.json existant.")


if __name__ == "__main__":
    main()
