"""
Extraction des infobox de Wikipédia FR pour compléter l'arbre des partis de gauche.

1. Liste les pages de catégories données (avec sous-catégories, jusqu'à PROFONDEUR)
2. Récupère le wikitext de chaque page (avec cache dans data/)
3. Lit l'infobox de parti (prédécesseur, successeur, scission, international, idéologie...)
4. Résout les redirections et récupère l'identifiant Wikidata de chaque page
5. Écrit data/wp_noeuds.csv et data/wp_aretes.csv, au même format que le script Wikidata,
   avec les mêmes identifiants (Q...) quand ils existent, pour pouvoir fusionner ensuite.

Dépendances : pip install requests mwparserfromhell
Usage : python infobox_wikipedia.py
        python infobox_wikipedia.py "Catégorie:Mon autre catégorie" ...   (remplace la liste par défaut)
        python infobox_wikipedia.py --refresh   (supprime les caches de data/ et refait tout)
"""

import csv
import json
import os
import re
import sys
import time
import unicodedata
from collections import Counter, defaultdict

import mwparserfromhell
import requests

API = "https://fr.wikipedia.org/w/api.php"
HEADERS = {"User-Agent": "arbre-gauche-fr/0.1 (https://github.com/srcchi/GeneaGauche) python-requests"}
RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))     # racine du dépôt
DATA = os.path.join(RACINE, "data")
PROFONDEUR = 2

# Noms de catégories écrits de mémoire : le script signale celles qui sont vides ou inexistantes.
CATEGORIES = [
    "Catégorie:Extrême gauche en France",
    "Catégorie:Parti politique communiste en France",
    "Catégorie:Trotskisme en France",
    "Catégorie:Organisation trotskiste",
    "Catégorie:Organisation maoïste",
    "Catégorie:Organisation anarchiste en France",
    "Catégorie:Parti politique socialiste en France",
]

# Préfixes de nom de modèle considérés comme une infobox de parti
INFOBOX_PREFIXES = ("infobox parti", "infobox organisation")

# Paramètres de l'infobox -> rôle. Clés normalisées (minuscules, sans accents, espaces simples).
# Les noms viennent de ma mémoire du modèle : la fin du script affiche les paramètres
# réellement rencontrés, pour que tu puisses corriger cette table.
CHAMPS = {
    "predecesseur": "pred", "precede par": "pred", "fusion de": "pred", "issu de": "pred",
    "precedent": "pred", "remplace": "pred",
    "successeur": "succ", "suivi par": "succ", "fusionne dans": "succ", "devenu": "succ",
    "suivant": "succ", "remplace par": "succ",
    "scission de": "scission_de",
    "scission": "scission_vers", "scissions": "scission_vers", "scission vers": "scission_vers",
    "scission dans": "scission_vers",
    "international": "international", "internationale": "international",
    "affiliation internationale": "international", "affi internationale": "international",
    "ideologie": "ideologie", "ideologies": "ideologie",
    "fondation": "fondation", "creation": "fondation",
    "date de fondation": "fondation", "date fondation": "fondation",
    "disparition": "disparition", "dissolution": "disparition",
    "positionnement": "positionnement",
    # Appartenance à une fédération européenne / nationale ou à une coalition
    "affi europeenne": "affiliation", "affiliation europeenne": "affiliation",
    "affi nationale": "affiliation", "affi francaise": "affiliation",
    "coalition": "affiliation", "affiliation": "affiliation",
    "coalition de": "membres",  # sur la page de la coalition : liste de ses membres
    # Fiche seulement (CHAMPS_FICHE) : le graphe n'utilise pas ces rôles
    "fondateur": "fondateur", "fondateurs": "fondateur",
    "chef": "dirigeant", "president": "dirigeant", "presidente": "dirigeant", "secretaire general": "dirigeant",
    "secretaire national": "dirigeant", "dirigeant": "dirigeant", "dirigeants": "dirigeant", "porte-parole": "dirigeant",
    "personnes cles": "dirigeant",
    "journal": "publication", "journaux": "publication", "publication": "publication", "publications": "publication",
    "organe de presse": "publication",
    "domaine": "domaine", "secteur": "domaine", "objectif": "domaine",
    "chefs principaux": "dirigeant", "partis": "partis",
}

# Fiche seulement : d'autres modèles d'infobox (faction armée, groupe parlementaire) ; le graphe garde
# INFOBOX_PREFIXES, l'arbre n'en dépend pas
PREFIXES_FICHE = INFOBOX_PREFIXES + ("infobox faction", "infobox groupe parlementaire")
# « {{Infobox Organisation2}} » sans paramètre affiche les données de Wikidata : pour ces pages, la fiche
# reprend ces propriétés (source Wikidata), pour les champs que l'article ne remplit pas
PROPS_FICHE = [("P1365", "pred"), ("P155", "pred"), ("P1366", "succ"), ("P156", "succ"), ("P807", "scission_de"),
               ("P463", "affiliation"), ("P749", "affiliation"), ("P1142", "ideologie"), ("P1387", "positionnement"),
               ("P112", "fondateur"), ("P488", "dirigeant"), ("P3975", "dirigeant"), ("P2813", "publication"),
               ("P167", "succ"), ("P31", "type")]
WIKIDATA = "https://www.wikidata.org/w/api.php"


def wikidata_fiches(qids):
    """Propriétés PROPS_FICHE des organisations et libellés de leurs valeurs ; un seul téléchargement, gardé
    dans data/sortie/cache_wikidata_fiches.json (jamais refait)."""
    chemin = os.path.join("sortie", "cache_wikidata_fiches.json")
    cache = cache_lire(chemin)
    cache.setdefault("_libelles", {})

    def charger(ids, props):
        for i in range(0, len(ids), 50):
            params = dict(action="wbgetentities", ids="|".join(ids[i:i + 50]), props=props, format="json",
                          languages="fr|mul|en")
            for essai in range(6):
                r = requests.get(WIKIDATA, params=params, headers=HEADERS, timeout=60)
                if r.status_code == 429:
                    time.sleep(min(int(r.headers.get("Retry-After", 5) or 5), 60))
                    continue
                r.raise_for_status()
                time.sleep(0.5)
                yield from r.json().get("entities", {}).items()
                break
    manque = sorted(q for q in qids if q not in cache)
    for q, e in charger(manque, "claims"):
        cache[q] = {}
        for prop, cs in e.get("claims", {}).items():   # toutes les valeurs « élément » : pas de second téléchargement
            for c in cs:
                v = c.get("mainsnak", {}).get("datavalue", {}).get("value")
                if isinstance(v, dict) and v.get("id"):
                    cache[q].setdefault(prop, []).append(v["id"])
    utiles = {p for p, _ in PROPS_FICHE}
    valeurs = sorted({v for q in qids for p, vs in cache.get(q, {}).items() if p in utiles for v in vs}
                     - set(cache["_libelles"]))
    for v, e in charger(valeurs, "labels"):
        lab = e.get("labels", {})
        cache["_libelles"][v] = (lab.get("fr") or lab.get("mul") or lab.get("en") or {}).get("value", v)
    cache_ecrire(chemin, cache)
    return cache

COURANTS = {
    "trotskyste": r"trotsk",
    "stalinien": r"stalinis",
    "léniniste": r"léninis",
    "maoïste": r"maoïs",
    "anarchiste": r"anarch|libertaire",
    "luxemburgiste": r"luxemburg|conseil",
    "social-démocrate": r"social-d[ée]mocr|socialis",
    "communiste": r"communis",
    "syndicaliste révolutionnaire": r"syndicalis",
}

PREFIXES_IGNORES = ("fichier:", "file:", "image:", "catégorie:", "category:")

# Sous-catégories à ne pas explorer (personnes, élections, presse...) : elles ne contiennent pas de partis
EXCLUS = re.compile(
    r"personnalit|militant|député|sénateur|maire|élu|conseiller|ministre|candidat|"
    r"dirigeant|membre|secrétaire|presse|journal|revue|élection|biographie",
    re.I,
)


def api(**params):
    params.update(action="query", format="json", formatversion=2)
    for essai in range(6):
        try:
            r = requests.get(API, params=params, headers=HEADERS, timeout=60)
        except requests.exceptions.Timeout:
            print(f"  délai dépassé, pause de {10 * (essai + 1)}s...")
            time.sleep(10 * (essai + 1))
            continue
        # 429 (trop de requêtes) et erreurs passagères du serveur (5xx) : on attend et on réessaie
        if r.status_code in (429, 500, 502, 503, 504):
            try:
                attente = int(r.headers.get("Retry-After", 5 * (essai + 1)))
            except ValueError:
                attente = 5 * (essai + 1)
            attente = min(attente, 60)
            print(f"  {r.status_code}, pause de {attente}s...")
            time.sleep(attente)
            continue
        r.raise_for_status()
        time.sleep(0.5)  # politesse envers l'API
        return r.json()
    raise RuntimeError("Wikipédia : trop d'erreurs consécutives, réessaie plus tard.")


def normaliser(nom):
    s = unicodedata.normalize("NFD", str(nom).strip().lower())
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    return re.sub(r"[\s_\-]+", " ", s).strip()


# ---------- Caches (data/cache_*.json) ----------

def cache_lire(nom):
    chemin = os.path.join(DATA, nom)
    if not os.path.exists(chemin):
        return {}
    with open(chemin, encoding="utf-8") as f:
        return json.load(f)


def cache_ecrire(nom, contenu):
    os.makedirs(DATA, exist_ok=True)
    with open(os.path.join(DATA, nom), "w", encoding="utf-8") as f:
        json.dump(contenu, f, ensure_ascii=False)


# ---------- 1. Catégories ----------

def membres_categorie(cat):
    """Renvoie (pages, sous-catégories) d'une catégorie."""
    pages, sous = [], []
    suite = {}
    while True:
        data = api(list="categorymembers", cmtitle=cat, cmlimit=500,
                   cmtype="page|subcat", **suite)
        for m in data["query"]["categorymembers"]:
            (sous if m["ns"] == 14 else pages).append(m["title"])
        if "continue" not in data:
            break
        suite = data["continue"]
    return pages, sous


def explorer(cat_racine):
    """Parcourt la catégorie et ses sous-catégories. Renvoie {titre de page: {catégories}}."""
    cache = cache_lire("cache_categories.json")
    cle = f"{cat_racine}|{PROFONDEUR}"
    if cle in cache:
        print("  (en cache)")
        return {t: set(cs) for t, cs in cache[cle].items()}
    trouvees = defaultdict(set)
    vues = set()
    a_voir = [(cat_racine, 0)]
    total_racine = 0
    while a_voir:
        cat, prof = a_voir.pop()
        if cat in vues:
            continue
        vues.add(cat)
        pages, sous = membres_categorie(cat)
        if cat == cat_racine:
            total_racine = len(pages) + len(sous)
        for p in pages:
            trouvees[p].add(cat)
        if prof < PROFONDEUR:
            a_voir.extend((s, prof + 1) for s in sous if not EXCLUS.search(s))
    if total_racine == 0:
        print(f"  ATTENTION : catégorie vide ou inexistante : {cat_racine}")
    else:
        cache[cle] = {t: sorted(cs) for t, cs in trouvees.items()}
        cache_ecrire("cache_categories.json", cache)
    return trouvees


# ---------- 2. Wikitext (avec cache) ----------

def charger_wikitext(titres, chemin=os.path.join(DATA, "cache_wikitext.json")):
    cache = {}
    if os.path.exists(chemin):
        with open(chemin, encoding="utf-8") as f:
            cache = json.load(f)
    manquants = [t for t in titres if t not in cache]
    for i in range(0, len(manquants), 20):
        lot = manquants[i:i + 20]
        print(f"  wikitext {i + len(lot)}/{len(manquants)}")
        data = api(prop="revisions|pageprops", rvprop="content", rvslots="main",
                   ppprop="wikibase_item", titles="|".join(lot))
        for p in data["query"]["pages"]:
            texte, qid = "", None
            if p.get("revisions"):
                texte = p["revisions"][0]["slots"]["main"]["content"]
            qid = p.get("pageprops", {}).get("wikibase_item")
            cache[p["title"]] = {"text": texte, "qid": qid}
        # écrit après chaque lot : une panne au lot suivant ne fait rien perdre de ce qui est déjà téléchargé
        with open(chemin, "w", encoding="utf-8") as f:
            json.dump(cache, f, ensure_ascii=False)
    return {t: cache[t] for t in titres if t in cache}


# ---------- 3. Infobox ----------

def liens(valeur):
    """Titres des liens internes d'une valeur de paramètre."""
    code = mwparserfromhell.parse(str(valeur))
    res = []
    for l in code.filter_wikilinks():
        t = str(l.title).split("#")[0].strip()
        if t and not t.lower().startswith(PREFIXES_IGNORES):
            res.append(t)
    return res


def annee(valeur):
    m = re.search(r"\b(1[89]\d\d|20\d\d)\b", str(valeur))
    return int(m.group(1)) if m else None


def lire_infobox(texte, compteur_modeles, compteur_params, prefixes=INFOBOX_PREFIXES, fiche=False):
    """fiche=True (fiche seulement, le graphe n'en dépend pas) : lit aussi les paires « option-1 = Président /
    valeur-1 = [[…]] », et ignore le secrétaire général d'un groupe parlementaire (fonction administrative)."""
    code = mwparserfromhell.parse(texte)
    for tpl in code.filter_templates(recursive=False):
        nom = str(tpl.name).strip().lower()
        if nom.startswith("infobox"):
            compteur_modeles[nom] += 1
        if nom.startswith(prefixes):
            champs = defaultdict(list)
            for p in tpl.params:
                cle = normaliser(p.name)
                compteur_params[(nom, cle)] += 1
                role = CHAMPS.get(cle)
                if fiche and role == "dirigeant" and cle == "secretaire general" and "groupe parlementaire" in nom:
                    continue
                if role and str(p.value).strip():
                    champs[role].append(p.value)
            if fiche:
                for p in tpl.params:
                    m = re.fullmatch(r"option[\s_-]*(\d+)", normaliser(p.name))
                    if m and tpl.has(f"valeur-{m.group(1)}"):
                        role = CHAMPS.get(normaliser(mwparserfromhell.parse(str(p.value)).strip_code()))
                        valeur = tpl.get(f"valeur-{m.group(1)}").value
                        if role and str(valeur).strip():
                            champs[role].append(valeur)
            return champs
    return None


# ---------- 4. Résolution des redirections et des identifiants Wikidata ----------

def resoudre(titres, nom="cache_resolution.json"):
    cache = cache_lire(nom)
    res = {t: tuple(cache[t]) for t in titres if t in cache}
    titres = sorted(set(t for t in titres if t not in cache))
    for i in range(0, len(titres), 50):
        lot = titres[i:i + 50]
        data = api(titles="|".join(lot), redirects=1, prop="pageprops",
                   ppprop="wikibase_item")["query"]
        norm = {n["from"]: n["to"] for n in data.get("normalized", [])}
        redir = {r["from"]: r["to"] for r in data.get("redirects", [])}
        pages = {p["title"]: p for p in data.get("pages", [])}
        for t in lot:
            t2 = redir.get(norm.get(t, t), norm.get(t, t))
            p = pages.get(t2, {})
            res[t] = (t2, p.get("pageprops", {}).get("wikibase_item"))
            cache[t] = list(res[t])
    cache_ecrire(nom, cache)
    return res


# ---------- 5. Assemblage ----------

def courants_de(texte):
    return [c for c, rx in COURANTS.items() if re.search(rx, texte, re.I)]




def pages_affichees():
    """Pages des organisations que l'application montre hors des catégories explorées : toutes celles de la
    sortie précédente de nettoyage.py (l'arbre complet et ce qu'elle rattache) et les voisines directes des
    organisations dessinées (demande de l'utilisateur, 29 novembre 2026 : sans cela leur fiche restait vide).
    Lit la sortie du passage précédent ; au premier passage, rien n'est ajouté."""
    sortie = os.path.join(DATA, "sortie")
    chemin = os.path.join(sortie, "organisations.csv")
    if not os.path.exists(chemin):
        return set()
    with open(chemin, encoding="utf-8") as f:
        orgs = {r["id"]: r for r in csv.DictReader(f)}
    ids = set(orgs)
    dessinees = {q for q, r in orgs.items() if r.get("garde") == "oui"}
    chemin_l = os.path.join(sortie, "liens.csv")
    if os.path.exists(chemin_l):
        with open(chemin_l, encoding="utf-8") as f:
            for r in csv.DictReader(f):
                if r["source"] in dessinees or r["cible"] in dessinees:   # un degré autour de l'arbre
                    ids |= {r["source"], r["cible"]}
    # identifiant -> titre de l'article fr (« fr:Titre », ou Q… par les caches de résolution et d'enrichissement)
    titre_de = {qid: t for t, (_, qid) in cache_lire("cache_resolution.json").items() if qid}
    chemin_e = os.path.join(sortie, "cache_enrichissement.json")
    if os.path.exists(chemin_e):
        with open(chemin_e, encoding="utf-8") as f:
            for q, e in json.load(f).get("entites", {}).items():
                if e.get("liens", {}).get("fr"):
                    titre_de[q] = e["liens"]["fr"]
    return {(q[3:] if q.startswith("fr:") else titre_de[q]): q for q in ids if q.startswith("fr:") or q in titre_de}


# Champs de l'infobox montrés dans la fiche d'une organisation affichée (libellé français)
CHAMPS_FICHE = [("pred", "prédécesseur"), ("succ", "successeur"), ("scission_de", "scission de"),
                ("scission_vers", "scissions"), ("international", "Internationale"), ("affiliation", "affiliation"),
                ("membres", "membres"), ("ideologie", "idéologie"), ("positionnement", "positionnement"),
                ("fondateur", "fondé par"), ("dirigeant", "direction"), ("publication", "publication"),
                ("domaine", "domaine"), ("partis", "partis membres"), ("type", "type")]


def ecrire_fiches(fiches):
    """data/sortie/infobox_fiches.json : pour chaque organisation montrée par l'application, les champs de
    l'infobox de son article, lus pour sa fiche seulement (choix de l'utilisateur, 29 novembre 2026 : l'arbre
    complet, ses liens et son périmètre n'en dépendent pas). Chaque valeur garde le texte du champ (citation)
    et les articles liés, résolus en identifiants quand c'est possible."""
    cibles = {c for _, champs, _ in fiches.values() for role, _ in CHAMPS_FICHE for v in champs.get(role, []) for c in liens(v)}
    # même règle : les résolutions de la fiche ont leur cache (data/cache_resolution.json sert au nettoyage)
    deja = cache_lire("cache_resolution.json")
    resolues = {c: tuple(deja[c]) for c in cibles if c in deja}
    resolues.update(resoudre(cibles - set(resolues), os.path.join("sortie", "cache_resolution_fiches.json")))
    par_wikidata = sorted(q for _, (q, _, wd) in fiches.items() if wd and q.startswith("Q"))
    wd = wikidata_fiches(par_wikidata) if par_wikidata else {"_libelles": {}}
    sortie = {}
    for titre, (q, champs, organisation2) in fiches.items():
        valeurs = []
        for role, libelle in CHAMPS_FICHE:
            for v in champs.get(role, []):
                # une valeur par ligne (<br />, listes) : séparées par des virgules, pas collées
                brut = re.sub(r"(?i)<br\s*/?>|\n\s*[*#]?", ", ", str(v))
                texte = re.sub(r"\s+", " ", mwparserfromhell.parse(brut).strip_code())
                texte = re.sub(r"(?:\s*,\s*)+", ", ", texte).strip(" ,")
                if not texte:
                    continue
                cibles_v = []
                for c in liens(v):
                    t2, qid = resolues.get(c, (c, None))
                    cibles_v.append(dict(titre=t2, id=qid or f"fr:{t2}"))
                valeurs.append(dict(champ=libelle, texte=texte, cibles=cibles_v, brut=str(v).strip()[:300],
                                    source="article"))
        if organisation2 and q in wd:
            remplis = {v["champ"] for v in valeurs}
            libelle_de = dict(CHAMPS_FICHE)
            for prop, role in PROPS_FICHE:
                libelle = libelle_de[role]
                if libelle in remplis:
                    continue             # l'article remplit déjà ce champ : il l'emporte sur Wikidata
                for v in wd[q].get(prop, []):
                    nom = wd["_libelles"].get(v, v)
                    if not any(x["champ"] == libelle and x["texte"] == nom for x in valeurs):
                        valeurs.append(dict(champ=libelle, texte=nom, cibles=[dict(titre=nom, id=v)],
                                            brut=f"Wikidata : {q} {prop} {v}", source="wikidata"))
        if valeurs:
            sortie[q] = dict(titre=titre, valeurs=valeurs)
    with open(os.path.join(DATA, "sortie", "infobox_fiches.json"), "w", encoding="utf-8") as f:
        json.dump(sortie, f, ensure_ascii=False, indent=1)
    print(f"fiches : infobox de {len(sortie)} organisations montrées -> data/sortie/infobox_fiches.json")


def main():
    os.makedirs(DATA, exist_ok=True)
    if "--refresh" in sys.argv[1:]:
        for nom in ("cache_wikitext.json", "cache_categories.json", "cache_resolution.json"):
            chemin = os.path.join(DATA, nom)
            if os.path.exists(chemin):
                os.remove(chemin)
        print("Caches supprimés, tout sera refait.")
    cats = [a for a in sys.argv[1:] if not a.startswith("--")] or CATEGORIES

    print("Exploration des catégories...")
    pages = defaultdict(set)
    for c in cats:
        print(f" {c}")
        for titre, cs in explorer(c).items():
            pages[titre] |= cs
    affichees = pages_affichees()
    autour = set(affichees) - set(pages)
    print(f"{len(pages)} pages candidates ; {len(autour)} autres pages lues pour la fiche seulement "
          f"(organisations montrées par l'application, hors des catégories).")

    print("Récupération du wikitext...")
    textes = charger_wikitext(sorted(pages))
    # pages lues pour la fiche seulement : leur propre cache. data/cache_wikitext.json sert de preuve au
    # nettoyage ; y ajouter ces textes changerait l'arbre (choix de l'utilisateur : la fiche seulement)
    textes.update(charger_wikitext(sorted(autour), os.path.join(DATA, "sortie", "cache_infobox_fiches.json")))

    modeles, params = Counter(), Counter()
    infos, sans_infobox = {}, 0
    fiches = {}
    for titre, d in textes.items():
        champs = lire_infobox(d["text"], modeles, params)
        if titre in affichees:
            champs_fiche = lire_infobox(d["text"], Counter(), Counter(), PREFIXES_FICHE, fiche=True)
            organisation2 = bool(re.search(r"\{\{\s*Infobox Organisation2", d["text"], re.I))
            if champs_fiche is not None or organisation2:
                fiches[titre] = (affichees[titre], champs_fiche or {}, organisation2)
        if titre not in pages:
            continue                  # page lue pour la fiche seulement : n'entre pas dans le graphe
        if champs is None:
            sans_infobox += 1
        else:
            infos[titre] = (d["qid"], champs)
    print(f"{len(infos)} pages avec infobox de parti, {sans_infobox} sans.")

    # Cibles des liens à résoudre
    cibles = set()
    for _, champs in infos.values():
        for role in ("pred", "succ", "scission_de", "scission_vers", "international",
                     "affiliation", "membres"):
            for v in champs.get(role, []):
                cibles.update(liens(v))
    print(f"Résolution de {len(cibles)} cibles de liens...")
    resolues = resoudre(cibles)

    # Identifiants : Q... si connu, sinon "fr:Titre"
    ident = {}
    for titre, (qid, _) in infos.items():
        ident[titre] = qid or f"fr:{titre}"
    for titre_resolu, qid in resolues.values():
        ident.setdefault(titre_resolu, qid or f"fr:{titre_resolu}")

    noeuds, aretes, sans_lien = {}, set(), []

    def noeud(titre):
        i = ident[titre]
        if i not in noeuds:
            noeuds[i] = dict(label=titre, fondation="", dissolution="", courants="",
                             ideologies="", positionnement="", categories="")
        return i

    for titre, (qid, champs) in infos.items():
        n = noeud(titre)
        d = noeuds[n]
        d["fondation"] = next((annee(v) for v in champs.get("fondation", []) if annee(v)), "") or ""
        d["dissolution"] = next((annee(v) for v in champs.get("disparition", []) if annee(v)), "") or ""
        ideo = []
        for v in champs.get("ideologie", []):
            ideo += liens(v) or [mwparserfromhell.parse(str(v)).strip_code().strip()]
        d["ideologies"] = " | ".join(x for x in ideo if x)
        pos = []
        for v in champs.get("positionnement", []):
            pos += liens(v) or [mwparserfromhell.parse(str(v)).strip_code().strip()]
        d["positionnement"] = " | ".join(x for x in pos if x)
        cats = " | ".join(sorted(pages[titre]))
        d["categories"] = cats
        d["courants"] = " | ".join(courants_de(d["ideologies"] + " " + cats))

        for role, sens, type_arete in (
            ("pred", "inverse", "filiation"),
            ("succ", "direct", "filiation"),
            ("scission_de", "inverse", "scission"),
            ("scission_vers", "direct", "scission"),
            ("international", "direct", "appartenance"),
            ("affiliation", "direct", "appartenance"),
            ("membres", "inverse", "appartenance"),
        ):
            for v in champs.get(role, []):
                cs = liens(v)
                if not cs:
                    texte = mwparserfromhell.parse(str(v)).strip_code().strip()
                    if texte:
                        sans_lien.append((titre, role, texte))
                    continue
                for c in cs:
                    cible = resolues.get(c, (c, None))[0]
                    if cible not in ident:
                        ident[cible] = f"fr:{cible}"
                    m = noeud(cible)
                    anc, desc = (m, n) if sens == "inverse" else (n, m)
                    aretes.add((anc, desc, type_arete, f"wikipedia:{role}"))

    ecrire_fiches(fiches)

    with open(os.path.join(DATA, "wp_noeuds.csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["id", "label", "fondation", "dissolution", "courants",
                    "ideologies_wikipedia", "positionnement_wikipedia",
                    "categories_wikipedia"])
        for i, d in noeuds.items():
            w.writerow([i, d["label"], d["fondation"], d["dissolution"],
                        d["courants"], d["ideologies"], d["positionnement"],
                        d["categories"]])

    with open(os.path.join(DATA, "wp_aretes.csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["ancetre", "descendant", "type", "relation_wikipedia"])
        w.writerows(sorted(aretes))

    with open(os.path.join(DATA, "wp_valeurs_sans_lien.csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["page", "champ", "texte"])
        w.writerows(sans_lien)

    print(f"\n{len(noeuds)} nœuds, {len(aretes)} arêtes, "
          f"{len(sans_lien)} valeurs sans lien à revoir à la main.")
    print("Fichiers : data/wp_noeuds.csv, data/wp_aretes.csv, data/wp_valeurs_sans_lien.csv")

    print("\nModèles d'infobox rencontrés (pour ajuster INFOBOX_PREFIXES) :")
    for nom, n in modeles.most_common(10):
        print(f"  {n:4d}  {nom}")
    print("\nParamètres d'infobox de parti les plus fréquents (pour ajuster CHAMPS) :")
    bruit = re.compile(r"(option|valeur) \d+$|logo|couleurs|site web|siege|adherents")
    for (modele, cle), n in params.most_common(200):
        if bruit.match(cle):
            continue
        marque = "" if cle in CHAMPS else "   <- non utilisé"
        print(f"  {n:4d}  {modele} : {cle}{marque}")


if __name__ == "__main__":
    main()