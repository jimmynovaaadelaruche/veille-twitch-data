"""Collecte des données publiques pour le dashboard « Veille jeux Twitch – JimmyNovaaa ».

Lancé par GitHub Actions (.github/workflows/collecte.yml).

  python collecte.py mensuel   -> data/mensuel.json  (stats Twitch des jeux suivis et des
                                  meilleures ventes Steam par tag, stats de la chaîne)
  python collecte.py sorties   -> data/sorties.json  (sorties Steam attendues, format du dashboard)

Sources : API publique TwitchTracker (/api/games/summary, /api/channels/summary) et
recherche du magasin Steam. Aucune page de TwitchTracker ni de SullyGnome n'est lue.
"""
import datetime as dt
import html
import json
import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

UA = "veille-twitch-data/1.0 (GitHub Actions; contact via github.com/jimmynovaaadelaruche)"
DATA = Path("data")
DATA.mkdir(exist_ok=True)

# Tags Steam suivis, avec leur code famille pour les sorties
TAGS = {
    "colonie": (220585, "G"), "city-builder": (4328, "G"), "construction de base": (7332, "G"),
    "gestion": (12472, "S"), "automatisation": (255534, "S"), "simulation": (599, "S"),
    "survie": (1662, "X"), "sandbox": (3810, "X"), "roguelite": (3959, "R"),
    "cozy": (97376, "C"), "ferme": (87918, "C"),
}
ADULTE = {"12095", "6650", "9130", "24904"}


def get(url, essais=4, pause_429=15):
    for i in range(essais):
        req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                return r.status, r.read().decode("utf-8", "replace")
        except urllib.error.HTTPError as e:
            if e.code == 429 and i < essais - 1:
                time.sleep(pause_429 * (i + 1))
                continue
            return e.code, ""
        except Exception:
            if i < essais - 1:
                time.sleep(5)
                continue
            return 0, ""
    return 0, ""


def steam_recherche(tag, filtre, start, count):
    q = urllib.parse.urlencode({"query": "", "start": start, "count": count, "tags": tag, "filter": filtre,
                                "infinite": 1, "json": 1, "cc": "fr", "l": "french"})
    code, txt = get("https://store.steampowered.com/search/results/?" + q)
    if code != 200:
        return []
    h = json.loads(txt).get("results_html", "")
    lignes = []
    for bloc in re.findall(r'<a [^>]*class="search_result_row[^"]*"[^>]*>.*?</a>', h, re.S):
        appid = re.search(r'data-ds-appid="(\d+)', bloc)
        titre = re.search(r'<span class="title">(.*?)</span>', bloc, re.S)
        sortie = re.search(r'search_released[^>]*>(.*?)</div>', bloc, re.S)
        tags = re.search(r'data-ds-tagids="\[([^\]]*)\]', bloc)
        if not appid or not titre:
            continue
        lignes.append({
            "appid": appid.group(1),
            "titre": html.unescape(titre.group(1)).strip(),
            "sortie": html.unescape(re.sub("<[^>]+>", "", sortie.group(1))).strip() if sortie else "",
            "tagids": tags.group(1).split(",") if tags else [],
            "rang": start + len(lignes) + 1,
        })
    time.sleep(0.8)
    return lignes


def twitch_jeu(nom):
    code, txt = get("https://twitchtracker.com/api/games/summary/" + urllib.parse.quote(nom, safe=""))
    time.sleep(4.5)
    if code != 200:
        return {"erreur": code}
    try:
        d = json.loads(txt)
    except ValueError:
        return {"erreur": "json"}
    if not d:
        return None  # nom de catégorie introuvable
    return {k: d.get(k) for k in ("avg_viewers", "avg_channels", "rank")}


def mensuel():
    suivis = [l.strip() for l in Path("jeux.txt").read_text(encoding="utf-8").splitlines()
              if l.strip() and not l.startswith("#")]
    ventes = {}
    for nom, (tag, _) in TAGS.items():
        ventes[nom] = [{k: r[k] for k in ("appid", "titre", "sortie", "rang")}
                       for r in steam_recherche(tag, "topsellers", 0, 40)]
    candidats = sorted({r["titre"] for l in ventes.values() for r in l} - set(suivis))
    twitch = {}
    for nom in suivis + candidats:
        twitch[nom] = twitch_jeu(nom)
    code, txt = get("https://twitchtracker.com/api/channels/summary/jimmynovaaa")
    chaine = json.loads(txt) if code == 200 and txt else {"erreur": code}
    sortie = {
        "date": dt.date.today().isoformat(),
        "chaine": chaine,
        "suivis": {n: twitch[n] for n in suivis},
        "candidats": {n: twitch[n] for n in candidats},
        "steam_meilleures_ventes": ventes,
    }
    Path(DATA / "mensuel.json").write_text(json.dumps(sortie, ensure_ascii=False, indent=1), encoding="utf-8")
    ok = sum(1 for v in twitch.values() if v and "erreur" not in v)
    err = sum(1 for v in twitch.values() if v and "erreur" in v)
    print(f"{len(suivis)} suivis, {len(candidats)} candidats, {ok} trouvés, {err} erreurs")
    if err > len(twitch) / 2:
        sys.exit("Trop d'erreurs TwitchTracker : relevé non fiable")


MOIS = {"janv": 1, "févr": 2, "fevr": 2, "mars": 3, "avr": 4, "mai": 5, "juin": 6, "juil": 7,
        "août": 8, "aout": 8, "sept": 9, "oct": 10, "nov": 11, "déc": 12, "dec": 12}


def date_fr(s):
    m = re.match(r"(\d{1,2}) ([a-zéû]+)\.? (\d{4})$", s.strip().lower())
    if not m:
        return None
    tok = m.group(2)
    mois = MOIS.get(tok) or MOIS.get(tok[:4]) or MOIS.get(tok[:3])
    try:
        return dt.date(int(m.group(3)), mois, int(m.group(1)))
    except (TypeError, ValueError):
        return None


def sorties():
    F = {"G": "Gestion / colonie", "S": "Simulation / tycoon", "X": "Sandbox / survie", "R": "Roguelite", "C": "Cozy / vie", "A": "Autres"}
    AFF = {"G": 5, "S": 4, "X": 4, "R": 3, "C": 3, "A": 2}
    LAB = {3: "Très attendu", 2: "Attendu", 1: "Repéré"}
    auj = dt.date.today()
    jeux = {}
    for nom, (tag, code) in TAGS.items():
        for filtre in ("popularwishlist", "popularcomingsoon"):
            for start in (0, 50):
                for r in steam_recherche(tag, filtre, start, 50):
                    d = date_fr(r["sortie"])
                    if not d or not (auj - dt.timedelta(days=4) <= d <= auj + dt.timedelta(days=122)):
                        continue
                    t = r["titre"]
                    if re.search(r"[぀-ヿ㐀-鿿가-힯]", t) or re.search(r"\b(demo|démo|soundtrack|support pack)\b", t, re.I):
                        continue
                    if ADULTE & set(r["tagids"]):
                        continue
                    j = jeux.setdefault(r["appid"], {"titre": t, "date": d, "codes": set(), "wl": None, "cs": None})
                    j["codes"].add(code if nom != "simulation" else "S0")
                    cle = "wl" if filtre == "popularwishlist" else "cs"
                    j[cle] = min(x for x in (j[cle], r["rang"]) if x is not None)
    rows = []
    for appid, j in jeux.items():
        wl, cs = j["wl"], j["cs"]
        if wl is not None and wl <= 10: att = 3
        elif wl is not None and wl <= 40: att = 2
        elif wl is not None and wl <= 100: att = 1
        elif cs is not None and cs <= 5 and len(j["codes"]) >= 2: att = 1
        else: continue
        c = j["codes"]
        f = "G" if "G" in c else "R" if "R" in c else "C" if "C" in c else "S" if "S" in c else "X" if "X" in c else "S"
        n = j["titre"]
        rows.append({"date": j["date"].isoformat(), "jeu": n, "appid": appid, "url": "https://store.steampowered.com/app/" + appid,
                     "famille": F[f], "attente": att, "attente_label": LAB[att], "rang_wishlist": wl, "rang_bientot": cs,
                     "type_sortie": "Extension / DLC" if any(k in n for k in (" - ", "DLC", "Expansion")) else "Jeu",
                     "pertinence": round(att / 3 * 60 + AFF[f] / 5 * 40), "releve": auj.isoformat()})
    rows.sort(key=lambda r: (r["date"], -r["pertinence"]))
    Path(DATA / "sorties.json").write_text(json.dumps(rows, ensure_ascii=False, indent=0), encoding="utf-8")
    print(len(rows), "sorties")
    if not rows:
        sys.exit("Aucune sortie trouvée : la recherche Steam a sans doute changé")


def nom_twitch(n):
    n = re.sub(r"[™®©]", "", n).strip()
    return n


def tendances():
    """Vue large : ce qui se vend et se joue sur Steam en ce moment, avec l'audience Twitch."""
    jeux = {}
    def ajoute(appid, titre, source, rang):
        j = jeux.setdefault(str(appid), {"appid": str(appid), "titre": titre, "sources": {}})
        if titre and not j["titre"]:
            j["titre"] = titre
        j["sources"][source] = min(rang, j["sources"].get(source, 999))
    for start in (0, 50):
        for r in steam_recherche("", "topsellers", start, 50):
            ajoute(r["appid"], r["titre"], "ventes", r["rang"])
    for r in steam_recherche("", "popularnew", 0, 50):
        ajoute(r["appid"], r["titre"], "nouveautes", r["rang"])
    code, txt = get("https://api.steampowered.com/ISteamChartsService/GetMostPlayedGames/v1/")
    if code == 200:
        for i, r in enumerate(json.loads(txt).get("response", {}).get("ranks", [])[:100]):
            ajoute(r["appid"], "", "joues", r.get("rank", i + 1))
    print(len(jeux), "jeux Steam candidats")
    for appid, j in jeux.items():
        code, txt = get("https://store.steampowered.com/api/appdetails?appids=" + appid + "&l=french&cc=fr")
        time.sleep(1.6)
        try:
            d = json.loads(txt)[appid]["data"] if code == 200 else {}
        except (ValueError, KeyError, TypeError):
            d = {}
        j["titre"] = j["titre"] or d.get("name", "")
        j["type"] = d.get("type", "")
        j["genres"] = [g.get("description", "") for g in d.get("genres", [])]
        j["sortie"] = (d.get("release_date") or {}).get("date", "")
        j["gratuit"] = d.get("is_free", False)
    rows = []
    for appid, j in jeux.items():
        if not j["titre"] or j.get("type") not in ("game", ""):
            continue
        n = nom_twitch(j["titre"])
        s = twitch_jeu(n)
        if s is None and (" - " in n or ": " in n):
            n2 = re.split(r" - |: ", n)[0]
            s2 = twitch_jeu(n2)
            if s2:
                n, s = n2, s2
        if not s or "erreur" in s:
            continue
        src = j["sources"]
        noms = {"ventes": "ventes", "joues": "plus joués", "nouveautes": "nouveautés"}
        rows.append({"jeu": n, "appid": appid, "avg_viewers": s["avg_viewers"], "avg_channels": s["avg_channels"],
                     "rang_twitch": s["rank"], "gratuit": bool(j["gratuit"]), "sortie": j["sortie"],
                     "genres": ", ".join(g for g in j["genres"] if g not in ("Indépendant", "Free-to-play"))[:60],
                     "sources": ", ".join(f"{noms[k]} #{v}" for k, v in sorted(src.items(), key=lambda kv: kv[1])),
                     "rang_ventes": src.get("ventes"), "releve": dt.date.today().isoformat()})
    rows.sort(key=lambda r: -(r["avg_viewers"] or 0))
    out = {"rows": rows, "meta": [
        {"label": "Source", "value": "Steam (meilleures ventes, nouveautés populaires, jeux les plus joués) et API publique TwitchTracker (moyennes 30 jours), collecte GitHub Actions"},
        {"label": "Relevé", "value": dt.date.today().isoformat()}]}
    Path(DATA / "tendances.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    print(len(rows), "jeux avec stats Twitch")


def test():
    for nom in ("RimWorld", "Probably Stolen", "Blacksmith Master"):
        print(nom, twitch_jeu(nom))
    print("chaine", get("https://twitchtracker.com/api/channels/summary/jimmynovaaa"))


if __name__ == "__main__":
    mode = sys.argv[1] if len(sys.argv) > 1 else "sorties"
    if mode == "test":
        test()
    if mode in ("mensuel", "tout"):
        mensuel()
    if mode in ("sorties", "tout", "mensuel"):
        sorties()
    if mode in ("tendances", "tout", "mensuel"):
        tendances()
