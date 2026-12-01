"""Construit jeux.json et chaine.json pour le dashboard « Veille jeux Twitch – JimmyNovaaa ».

Usage : python build.py jeux_precedent.json releve.json date
- jeux_precedent.json : le fichier jeux.json du relevé d'avant (donne genre, affinité, élan, actu, ta_moy
  et les chiffres du mois précédent). Mettre "-" au premier relevé.
- releve.json : {"jeux": {"<nom Twitch>": {"avg_viewers", "avg_channels", "rank"}},
                 "chaine": {réponse de /api/channels/summary/jimmynovaaa},
                 "curation": {"<nom>": {"genre", "famille", "affinite", "elan", "date_actu", "actu", "ta_moy"?, "origine"?}},
                 "historique": {"<nom>": {"heures", "streams", "joue_le"}}}
  "historique" = jeux streamés par JimmyNovaaa dans ses ~30 dernières VOD (refait à chaque relevé, pas reporté).
  "origine" = "repérage" (par défaut) ou "ma liste" (jeu ajouté par JimmyNovaaa).
  "curation" ne contient que les jeux ajoutés ou les champs modifiés ce mois-ci ; le reste vient du fichier précédent.
  Un jeu absent de "jeux" n'est pas repris.
"""
import json
import sys
from pathlib import Path

prev_path, releve_path, date = sys.argv[1], sys.argv[2], sys.argv[3]
releve = json.loads(Path(releve_path).read_text())
prev = {}
if prev_path != "-":
    for r in json.loads(Path(prev_path).read_text())["rows"]:
        prev[r["jeu"]] = r

hist = releve.get("historique", {})
rows = []
for jeu, s in releve["jeux"].items():
    p = prev.get(jeu, {})
    c = {k: p.get(k) for k in ("genre", "famille", "affinite", "elan", "date_actu", "actu", "ta_moy", "origine")}
    c.update(releve.get("curation", {}).get(jeu, {}))
    if c["genre"] is None or c["affinite"] is None or c["famille"] is None:
        raise SystemExit("Curation manquante pour " + jeu)
    rows.append({
        "jeu": jeu,
        "genre": c["genre"],
        "famille": c["famille"],
        "spectateurs_moy": s["avg_viewers"],
        "chaines_moy": s["avg_channels"],
        "rang_twitch": s["rank"],
        "spectateurs_mois_prec": p.get("spectateurs_moy"),
        "chaines_mois_prec": p.get("chaines_moy"),
        "affinite": c["affinite"],
        "elan": c["elan"] or 0,
        "date_actu": c["date_actu"],
        "actu": c["actu"] or "",
        "ta_moy": c["ta_moy"],
        "origine": c["origine"] or "repérage",
        "mes_heures_recentes": hist.get(jeu, {}).get("heures"),
        "mes_streams_recents": hist.get(jeu, {}).get("streams"),
        "joue_le": hist.get(jeu, {}).get("joue_le"),
        "releve": date,
    })

code = Path(__file__).read_text()
meta = [
    {"label": "build.py", "value": code, "type": "code", "lang": "python"},
    {"label": "Statistiques Twitch", "value": "API publique TwitchTracker, /api/games/summary/<nom> : moyennes sur 30 jours glissants, toutes langues"},
    {"label": "Champs éditoriaux", "value": "affinite = proximité avec la communauté de JimmyNovaaa (1 à 5) ; elan = 2 sortie/1.0/gros contenu dans le mois, 1 dans les deux mois, 0 sinon ; famille = Gestion / colonie, Simulation / tycoon, Sandbox / survie, Roguelite, Cozy / vie ou Autres ; date_actu = date de la sortie ou de la dernière grosse actu ; ta_moy = moyenne de JimmyNovaaa sur ce jeu (TwitchTracker) ; mes_heures_recentes, mes_streams_recents, joue_le = jeu streamé dans les ~30 dernières VOD de la chaîne. Posés par Claude."},
    {"label": "Relevé", "value": date},
]
Path("jeux.json").write_text(json.dumps({"rows": rows, "meta": meta}, ensure_ascii=False, indent=1))

ch = releve["chaine"]
Path("chaine.json").write_text(json.dumps({"rows": [{
    "chaine": "JimmyNovaaa",
    "spectateurs_moy_30j": ch["avg_viewers"],
    "pic_30j": ch["max_viewers"],
    "heures_30j": round(ch["minutes_streamed"] / 60, 1),
    "followers_30j": ch["followers"],
    "followers_total": ch["followers_total"],
    "releve": date,
}], "meta": [
    {"label": "Source", "value": "API publique TwitchTracker, /api/channels/summary/jimmynovaaa (30 derniers jours)"},
    {"label": "Relevé", "value": date},
]}, ensure_ascii=False, indent=1))
print(len(rows), "jeux")
