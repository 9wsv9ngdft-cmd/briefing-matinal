#!/usr/bin/env python3
"""Récupère les perturbations en cours du réseau Île-de-France Mobilités et écrit data/transport.json.

Source : API PRIM « Messages Info Trafic » (disruptions_bulk), clé gratuite sur prim.iledefrance-mobilites.fr.
Variable d'environnement : PRIM_API_KEY (secret du dépôt). Sans clé, l'étape est ignorée.

Le fichier produit liste, pour chaque ligne qui a au moins un message, ses messages encore valables
(avec leurs périodes). La page choisit ensuite les lignes favorites de chacun et filtre selon l'heure.
"""

import json
import os
import re
import sys
import urllib.request
from datetime import datetime, timedelta, timezone
from html import unescape
from pathlib import Path
from zoneinfo import ZoneInfo

URL = "https://prim.iledefrance-mobilites.fr/marketplace/disruptions_bulk/disruptions/v2"
OUT_PATH = Path(__file__).resolve().parent.parent / "data" / "transport.json"
PARIS = ZoneInfo("Europe/Paris")
HORIZON = timedelta(hours=36)  # on garde ce qui est en cours ou commence dans les 36 h


def plain(text: str | None, limit: int = 280) -> str:
    if not text:
        return ""
    t = unescape(re.sub(r"<[^>]+>", " ", text))
    t = re.sub(r"\s+", " ", t).strip()
    t = re.sub(r"\s+([.,])", r"\1", t)
    return t[:limit] + ("…" if len(t) > limit else "")


def parse_prim_time(raw: str) -> datetime | None:
    """PRIM donne des heures locales au format 20261209T063000."""
    for fmt in ("%Y%m%dT%H%M%S", "%Y-%m-%dT%H:%M:%S"):
        try:
            return datetime.strptime(raw, fmt).replace(tzinfo=PARIS)
        except (TypeError, ValueError):
            continue
    return None


def iso(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")


def build_payload(payload: dict, now: datetime) -> dict:
    disruptions = {}
    for item in payload.get("disruptions", []):
        periods = []
        for p in item.get("applicationPeriods", []):
            begin, end = parse_prim_time(p.get("begin")), parse_prim_time(p.get("end"))
            if not begin or not end:
                continue
            if end >= now and begin <= now + HORIZON:
                periods.append([iso(begin), iso(end)])
        if not periods:
            continue
        disruptions[item.get("id")] = {
            "severity": item.get("severity", "INFORMATION"),
            "cause": item.get("cause", ""),
            "title": plain(item.get("title"), 160),
            "message": plain(item.get("message")),
            "periods": periods,
        }

    lines = []
    for line in payload.get("lines", []):
        ids = []
        for impacted in line.get("impactedObjects", []):
            for d_id in impacted.get("disruptionIds", []):
                if d_id in disruptions and d_id not in ids:
                    ids.append(d_id)
        if not ids:
            continue
        lines.append(
            {
                "id": str(line.get("id", "")).removeprefix("line:IDFM:"),
                "name": line.get("name", ""),
                "shortName": line.get("shortName", ""),
                "mode": line.get("mode", ""),
                "disruptions": ids,
            }
        )

    used = {d for line in lines for d in line["disruptions"]}
    return {
        "updated_at": iso(now),
        "source": "Île-de-France Mobilités (PRIM)",
        "lines": lines,
        "disruptions": {k: v for k, v in disruptions.items() if k in used},
    }


def main() -> int:
    key = os.environ.get("PRIM_API_KEY", "").strip()
    if not key:
        print("PRIM non configuré (secret PRIM_API_KEY absent) : étape ignorée.")
        return 0
    req = urllib.request.Request(URL, headers={"apikey": key, "Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            raw = json.load(resp)
    except Exception as err:  # noqa: BLE001
        print(f"[Erreur] PRIM injoignable : {err}")
        return 1

    out = build_payload(raw, datetime.now(PARIS))
    OUT_PATH.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"OK : {len(out['lines'])} lignes avec messages, {len(out['disruptions'])} messages.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
