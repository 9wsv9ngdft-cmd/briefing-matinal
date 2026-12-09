#!/usr/bin/env python3
"""Calcule la température du quartier à partir des stations Netatmo publiques voisines.

Écrit data/netatmo.json (zéro dépendance externe). Prévu pour tourner dans la GitHub Action :
les identifiants Netatmo viennent des secrets du dépôt et ne sont jamais écrits dans le dépôt.

Variables d'environnement :
  NETATMO_CLIENT_ID, NETATMO_CLIENT_SECRET, NETATMO_REFRESH_TOKEN  (obligatoires)
  NETATMO_NEW_REFRESH_FILE  fichier (hors dépôt) où écrire le nouveau refresh token s'il a changé
  NETATMO_LAT, NETATMO_LON  centre de recherche par défaut (Issy-les-Moulineaux)
  NETATMO_REF_STATION       station qui sert de point de repère pour centrer la zone (secret, facultatif)

Confidentialité : le fichier produit est public (GitHub Pages). Il ne contient ni identifiant de station
ni coordonnées GPS : seulement des positions relatives au centre, arrondies à 100 m.
"""

import json
import math
import os
import statistics
import sys
import time
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

TOKEN_URL = "https://api.netatmo.com/oauth2/token"
PUBLIC_URL = "https://api.netatmo.com/api/getpublicdata"

DEFAULT_LAT = 48.8245
DEFAULT_LON = 2.2734

MAX_RADIUS_KM = 3.0  # stations envoyées à la page (le rayon se règle dans le radar)
DEFAULT_RADIUS_KM = 0.5  # rayon par défaut de la médiane
RADII_KM = (0.5, 0.75, 1.0, 1.5, 2.0, 3.0)  # on élargit si trop peu de stations
MIN_STATIONS = 3
GRID_KM = 0.1  # positions publiées arrondies à 100 m
MAX_AGE_S = 3600  # on ignore les mesures de plus d'une heure

OUT_PATH = Path(__file__).resolve().parent.parent / "data" / "netatmo.json"


def post_form(url: str, data: dict) -> dict:
    body = urllib.parse.urlencode(data).encode()
    req = urllib.request.Request(url, data=body, headers={"Content-Type": "application/x-www-form-urlencoded"})
    with urllib.request.urlopen(req, timeout=15) as resp:
        return json.load(resp)


def refresh_access_token(client_id: str, client_secret: str, refresh_token: str) -> tuple[str, str]:
    payload = post_form(
        TOKEN_URL,
        {
            "grant_type": "refresh_token",
            "refresh_token": refresh_token,
            "client_id": client_id,
            "client_secret": client_secret,
        },
    )
    return payload["access_token"], payload.get("refresh_token", refresh_token)


def get_public_data(access_token: str, lat: float, lon: float) -> list[dict]:
    # Carré d'environ 2 × 4 km autour du centre (1° de latitude ≈ 111 km)
    half_lat = (MAX_RADIUS_KM + 1) / 111.0
    half_lon = (MAX_RADIUS_KM + 1) / (111.0 * math.cos(math.radians(lat)))
    params = urllib.parse.urlencode(
        {
            "lat_ne": lat + half_lat,
            "lon_ne": lon + half_lon,
            "lat_sw": lat - half_lat,
            "lon_sw": lon - half_lon,
            "required_data": "temperature",
            "filter": "true",
        }
    )
    req = urllib.request.Request(f"{PUBLIC_URL}?{params}", headers={"Authorization": f"Bearer {access_token}"})
    with urllib.request.urlopen(req, timeout=20) as resp:
        return json.load(resp).get("body", [])


def distance_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def extract_station(raw: dict, now: float) -> dict | None:
    """Renvoie {id, lat, lon, temperature, humidity, rain_60min} pour une station, ou None."""
    loc = (raw.get("place") or {}).get("location") or []
    if len(loc) != 2:
        return None
    lon, lat = loc
    out = {"id": raw.get("_id"), "lat": lat, "lon": lon}

    for module in (raw.get("measures") or {}).values():
        if "res" in module and "type" in module:
            # Module extérieur : {"res": {"<ts>": [temp, humidité]}, "type": ["temperature", "humidity"]}
            latest_ts = max(module["res"], key=int)
            if now - int(latest_ts) > MAX_AGE_S:
                continue
            values = dict(zip(module["type"], module["res"][latest_ts]))
            if isinstance(values.get("temperature"), (int, float)):
                out["temperature"] = values["temperature"]
            if isinstance(values.get("humidity"), (int, float)):
                out["humidity"] = values["humidity"]
        elif "rain_60min" in module:
            ts = module.get("rain_timeutc")
            if ts is None or now - ts <= MAX_AGE_S:
                out["rain_60min"] = module["rain_60min"]

    return out if "temperature" in out else None


def median_or_none(values: list[float]) -> float | None:
    return round(statistics.median(values), 1) if values else None


def build_payload(stations_raw: list[dict], center_lat: float, center_lon: float, ref_id: str) -> dict | None:
    now = time.time()
    stations = [s for s in (extract_station(r, now) for r in stations_raw) if s]

    ref = next((s for s in stations if ref_id and s["id"] == ref_id), None)
    if ref is None:
        ref_raw = next((r for r in stations_raw if r.get("_id") == ref_id), None)
        loc = ((ref_raw or {}).get("place") or {}).get("location") or []
        if len(loc) == 2:
            center_lon, center_lat = loc
    else:
        center_lat, center_lon = ref["lat"], ref["lon"]

    for s in stations:
        s["d"] = round(distance_km(center_lat, center_lon, s["lat"], s["lon"]), 3)
    in_range = sorted((s for s in stations if s["d"] <= MAX_RADIUS_KM), key=lambda s: s["d"])
    if not in_range:
        return None

    for radius in RADII_KM:
        near = [s for s in in_range if s["d"] <= radius]
        if len(near) >= MIN_STATIONS:
            break
    if not near:
        near = in_range

    temps = [s["temperature"] for s in near]
    return {
        "updated_at": datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z"),
        "source": "Netatmo (stations publiques)",
        "radius_km": radius,
        "stations": len(near),
        "temperature": {"median": median_or_none(temps), "min": min(temps), "max": max(temps)},
        "humidity": median_or_none([s["humidity"] for s in near if "humidity" in s]),
        "rain_60min": median_or_none([s["rain_60min"] for s in near if "rain_60min" in s]),
        # Stations jusqu'à 3 km pour le radar : position relative au centre (x vers l'est, y vers le nord,
        # en km, arrondie à 100 m), sans identifiant ni coordonnées GPS
        "max_radius_km": MAX_RADIUS_KM,
        "station_list": [relative(s, center_lat, center_lon) for s in in_range],
    }


def snap(v: float) -> float:
    return round(round(v / GRID_KM) * GRID_KM, 1)


def relative(s: dict, lat0: float, lon0: float) -> dict:
    x = (s["lon"] - lon0) * 111.32 * math.cos(math.radians(lat0))
    y = (s["lat"] - lat0) * 110.57
    out = {"x": snap(x), "y": snap(y), "d": round(round(s["d"] / 0.05) * 0.05, 2), "t": s["temperature"]}
    if "humidity" in s:
        out["h"] = s["humidity"]
    return out


def main() -> int:
    client_id = os.environ.get("NETATMO_CLIENT_ID", "").strip()
    client_secret = os.environ.get("NETATMO_CLIENT_SECRET", "").strip()
    refresh_token = os.environ.get("NETATMO_REFRESH_TOKEN", "").strip()
    if not (client_id and client_secret and refresh_token):
        print("Netatmo non configuré (secrets absents) : étape ignorée, le briefing utilisera Open-Meteo.")
        return 0

    lat = float(os.environ.get("NETATMO_LAT") or DEFAULT_LAT)
    lon = float(os.environ.get("NETATMO_LON") or DEFAULT_LON)
    ref_id = os.environ.get("NETATMO_REF_STATION", "").strip().lower()

    try:
        access_token, new_refresh = refresh_access_token(client_id, client_secret, refresh_token)
    except Exception as err:  # noqa: BLE001
        print(f"[Erreur] Rafraîchissement du jeton Netatmo impossible : {err}")
        return 1

    new_refresh_file = os.environ.get("NETATMO_NEW_REFRESH_FILE")
    if new_refresh != refresh_token and new_refresh_file:
        Path(new_refresh_file).write_text(new_refresh, encoding="utf-8")
        print("Nouveau refresh token reçu : il sera enregistré dans les secrets du dépôt.")

    try:
        raw = get_public_data(access_token, lat, lon)
    except Exception as err:  # noqa: BLE001
        print(f"[Erreur] getpublicdata a échoué : {err}")
        return 1

    payload = build_payload(raw, lat, lon, ref_id)
    if payload is None:
        print(f"Moins de {MIN_STATIONS} stations exploitables : data/netatmo.json conservé tel quel.")
        return 0

    OUT_PATH.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"OK : médiane {payload['temperature']['median']} °C sur {payload['stations']} stations.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
