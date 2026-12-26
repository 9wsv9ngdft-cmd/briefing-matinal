#!/usr/bin/env python3
"""Horaires du bus d'Issy (TUVIM Épinettes) pour l'écran de la maison -> data/bus.json.

Source : données ouvertes de Zenbus / Grand Paris Seine Ouest (licence ODbL), sans clé.
https://www.data.gouv.fr/datasets/horaires-theoriques-et-temps-reel-du-reseau-gpso-gtfs-gtfs-rt
Le temps réel est ajouté ensuite par le Worker (route /brief/bus.json, dépôt wouaf-balades).
"""

import csv
import io
import json
import os
import sys
import urllib.request
import zipfile

URL = "https://zenbus.net/gtfs/static/download.zip?dataset=gpso-rt"
OUT = os.path.join(os.path.dirname(__file__), "..", "data", "bus.json")
LINE = "TUEp"  # nom court de la ligne dans les données
# La ligne fait une boucle : ces deux arrêts sont ceux du retour, en direction de Mairie d'Issy.
STOPS = [
    ("zenbus:StopPoint:SP:5980141357367296:LOC", "Émile Duployé"),
    ("zenbus:StopPoint:SP:5989321514418176:LOC", "Parc Henri Barbusse"),
]
DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]


def main():
    req = urllib.request.Request(URL, headers={"User-Agent": "BriefingMatinal/1.0"})
    with urllib.request.urlopen(req, timeout=40) as res:
        archive = zipfile.ZipFile(io.BytesIO(res.read()))

    def rows(name):
        return csv.DictReader(io.TextIOWrapper(archive.open(name), encoding="utf-8-sig"))

    routes = {r["route_id"] for r in rows("routes.txt") if r["route_short_name"] == LINE}
    trips = {t["trip_id"]: t["service_id"] for t in rows("trips.txt") if t["route_id"] in routes}
    services = {
        c["service_id"]: {"days": "".join(c[d] for d in DAYS), "from": c["start_date"], "to": c["end_date"], "add": [], "del": []}
        for c in rows("calendar.txt")
        if c["service_id"] in set(trips.values())
    }
    for c in rows("calendar_dates.txt"):
        if c["service_id"] in services:
            services[c["service_id"]]["add" if c["exception_type"] == "1" else "del"].append(c["date"])

    wanted = dict(STOPS)
    times = {sid: {} for sid in wanted}
    for st in rows("stop_times.txt"):
        if st["trip_id"] in trips and st["stop_id"] in wanted:
            h, m, _ = st["departure_time"].split(":")
            passage = [int(h) * 60 + int(m), st["trip_id"], int(st["stop_sequence"])]
            times[st["stop_id"]].setdefault(trips[st["trip_id"]], []).append(passage)

    if not all(times.values()):
        # arrêt ou ligne renommés chez Zenbus : on garde le dernier fichier valable
        sys.exit("Aucun passage trouvé pour un des arrêts : data/bus.json n'est pas changé.")

    data = {
        "line": "TUVIM Épinettes",
        "to": "Mairie d'Issy",
        "services": services,
        "stops": [{"id": sid, "name": name, "times": {s: sorted(p) for s, p in times[sid].items()}} for sid, name in STOPS],
    }
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"), sort_keys=True)
        f.write("\n")
    print("data/bus.json :", ", ".join(f"{s['name']} {sum(map(len, s['times'].values()))} passages" for s in data["stops"]))


if __name__ == "__main__":
    main()
