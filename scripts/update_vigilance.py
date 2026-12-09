#!/usr/bin/env python3
"""Récupère la carte de vigilance Météo-France en cours et écrit data/vigilance.json.

Source : API « Données Publiques Vigilance » du portail portail-api.meteofrance.fr (gratuite, inscription).
Variables d'environnement (secrets du dépôt), l'une ou l'autre :
  METEOFRANCE_APP_ID   « Application ID » du portail (identifiants encodés en base64), pour un jeton OAuth2
  METEOFRANCE_API_KEY  clé d'API du portail (en-tête apikey)
Sans secret, l'étape est ignorée.
"""

import base64
import json
import os
import sys
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

TOKEN_URL = "https://portail-api.meteofrance.fr/token"
VIGI_URL = "https://public-api.meteofrance.fr/public/DPVigilance/v1/cartevigilance/encours"
OUT_PATH = Path(__file__).resolve().parent.parent / "data" / "vigilance.json"

PHENOMENA = {
    1: "Vent violent",
    2: "Pluie-inondation",
    3: "Orages",
    4: "Crues",
    5: "Neige-verglas",
    6: "Canicule",
    7: "Grand froid",
    8: "Avalanches",
    9: "Vagues-submersion",
}


def get_headers() -> dict | None:
    api_key = os.environ.get("METEOFRANCE_API_KEY", "").strip()
    if api_key:
        return {"apikey": api_key, "Accept": "application/json"}

    app_id = os.environ.get("METEOFRANCE_APP_ID", "").strip()
    if not app_id:
        return None
    # On accepte aussi « client_id:client_secret » en clair
    if ":" in app_id:
        app_id = base64.b64encode(app_id.encode()).decode()
    req = urllib.request.Request(
        TOKEN_URL,
        data=urllib.parse.urlencode({"grant_type": "client_credentials"}).encode(),
        headers={"Authorization": f"Basic {app_id}", "Content-Type": "application/x-www-form-urlencoded"},
    )
    with urllib.request.urlopen(req, timeout=20) as resp:
        token = json.load(resp)["access_token"]
    return {"Authorization": f"Bearer {token}", "Accept": "application/json"}


def build_payload(data: dict) -> dict:
    periods = []
    for period in data.get("product", {}).get("periods", []):
        depts = {}
        for dom in period.get("timelaps", {}).get("domain_ids", []):
            dom_id = str(dom.get("domain_id", ""))
            # On garde les départements (2 ou 3 caractères), pas les zones côtières
            if not dom_id or len(dom_id) > 3:
                continue
            phenomena = [
                {
                    "id": int(p.get("phenomenon_id", 0)),
                    "label": PHENOMENA.get(int(p.get("phenomenon_id", 0)), "Autre"),
                    "color": int(p.get("phenomenon_max_color_id", 1)),
                }
                for p in dom.get("phenomenon_items", [])
                if int(p.get("phenomenon_max_color_id", 1)) > 1
            ]
            depts[dom_id] = {"color": int(dom.get("max_color_id", 1)), "phenomena": phenomena}
        text = period.get("text_items", {}).get("text", [])
        periods.append(
            {
                "echeance": period.get("echeance", ""),
                "begin": period.get("begin_validity_time", ""),
                "end": period.get("end_validity_time", ""),
                "text": " ".join(text) if isinstance(text, list) else str(text or ""),
                "depts": depts,
            }
        )
    return {
        "updated_at": datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z"),
        "source": "Météo-France (vigilance)",
        "periods": periods,
    }


def main() -> int:
    try:
        headers = get_headers()
    except Exception as err:  # noqa: BLE001
        print(f"[Erreur] Jeton Météo-France impossible à obtenir : {err}")
        return 1
    if headers is None:
        print("Météo-France non configuré (secret absent) : étape ignorée.")
        return 0
    try:
        req = urllib.request.Request(VIGI_URL, headers=headers)
        with urllib.request.urlopen(req, timeout=30) as resp:
            data = json.load(resp)
    except Exception as err:  # noqa: BLE001
        print(f"[Erreur] Vigilance Météo-France injoignable : {err}")
        return 1

    out = build_payload(data)
    if not out["periods"]:
        print("Réponse sans période de vigilance : fichier conservé tel quel.")
        return 0
    OUT_PATH.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"OK : vigilance enregistrée ({len(out['periods'])} échéances).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
