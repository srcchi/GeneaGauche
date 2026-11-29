"""Étape 3h : Internationales trotskystes du dessin de WikiRouge absentes de nos données, à valider à la main.

Demande de l'utilisateur (28 novembre 2026). Source : « Arbre QI FR 2025.dot » de wikirouge.net (licence CC0,
robots.txt n'interdit pas /nowiki/), téléchargé une fois et gardé dans data/sortie/wikirouge_arbre_qi.dot.
C'est un dessin fait à la main, sans citation : chaque fait qui en sort est un candidat, jamais une preuve
automatique (même statut que les sites officiels).

Conventions du dessin (en tête du fichier) : boîtes grises arrondies = Internationales ; texte seul =
organisations et sections nationales ; couleur des flèches = courant (légende « Familles ») ; pointillés =
section placée sous son Internationale ; les points (shape=point) portent l'année d'une scission.

Pour chaque Internationale du dessin : son nom complet (glossaire des encadrés), son année, l'Internationale
dont elle est issue et les dirigeants écrits sur la flèche (en remontant les points de scission), son courant,
ses sections (dont les sections françaises reconnues dans nos données) et si elle est déjà dans nos données.

Produit : data/manuel/internationales_a_valider.csv (créé une fois, ensuite seules les nouvelles lignes sont
ajoutées). decision = oui : à ajouter (Claude l'ajoute aux fichiers manuels, avec la citation) ; non ; vide.
"""
import csv
import html
import os
import re
import unicodedata

import requests

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SORTIE = os.path.join(RACINE, "data", "sortie")
MANUEL = os.path.join(RACINE, "data", "manuel")
URL = "https://wikirouge.net/nowiki/arbres/Arbre%20QI%20FR%202025.dot"
CACHE = os.path.join(SORTIE, "wikirouge_arbre_qi.dot")
UA = "GeneaGauche/0.3 (https://github.com/srcchi/GeneaGauche) python-requests"
NEUTRES = {"#000000", "#555555", "#777777", "#999999"}   # flèches sans courant (tronc, sections grises)
# Même organisation sous un autre nom dans nos données (glossaire du dessin) : nœud du dessin -> notre identifiant
EQUIVALENCES = {"SUQI": "Q2634710", "CI_QI": "Q2634710",      # « 2003 : le SU est renommé en Comité international »
                "FT_QI": "Q2455815", "CRP_QI": "Q2455815",    # « CRP-QI : Courant Révolution Permanente (ex FT-QI, 2025) »
                "LCI": "Q3240310",                            # « LCI : Ligue Communiste Internationale (spart.) »
                "EIT": "Q3055019",                            # « EIT : Entente internationale des travailleurs et des peuples »
                "LIT_QI": "Q599328", "LIT_QI_2010": "Q599328"}  # « LIT-QI : Ligue internationale des travailleurs »


def dot():
    if not os.path.exists(CACHE):          # une seule requête, jamais rechargé
        r = requests.get(URL, headers={"User-Agent": UA}, timeout=40)
        r.raise_for_status()
        r.encoding = "utf-8"
        with open(CACHE, "w", encoding="utf-8") as f:
            f.write(r.text)
    with open(CACHE, encoding="utf-8") as f:
        return f.read()


def valeur(attrs, cle):
    """Valeur d'un attribut DOT : <...> (HTML, imbriqué), "..." ou mot."""
    m = re.search(rf"(?<![\w]){cle}\s*=\s*", attrs)
    if not m:
        return None
    i = m.end()
    if attrs[i] == "<":
        prof, j = 0, i
        while j < len(attrs):
            prof += {"<": 1, ">": -1}.get(attrs[j], 0)
            j += 1
            if prof == 0:
                return attrs[i + 1:j - 1]
    if attrs[i] == '"':
        return attrs[i + 1:attrs.index('"', i + 1)]
    return re.match(r"[^,\]\s]+", attrs[i:]).group(0)


def texte(h):
    h = re.sub(r"(?i)<br\s*[^>]*>", " ", h or "")
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", h))).strip()


def norm(s):
    s = unicodedata.normalize("NFD", (s or "").lower()).encode("ascii", "ignore").decode()
    # « SU-QI » et « QI-SU » : même clé ; « CI-QI » (2003) et « CIQI » (1953) : clés différentes
    return "-".join(sorted(re.findall(r"[a-z0-9]+", s)))


def lire(t):
    noeuds, aretes, mode, defaut = {}, [], None, ""
    for ligne in t.splitlines():
        s = ligne.split("//")[0] if "<" not in ligne.split("//")[0][-3:] else ligne
        if re.match(r"\s*node\s*\[", s):
            mode = "inter" if 'style="rounded,filled"' in s else ("note" if "group=notes" in s else "org")
            continue
        if re.match(r"\s*edge\s*\[", s):       # nouvelles valeurs par défaut des flèches (sections en pointillés)
            defaut = re.match(r"\s*edge\s*\[(.*)\]", s).group(1)
            continue
        if re.match(r"\s*subgraph", s):
            mode = "axe"
            continue
        if "->" in s:
            m = re.match(r"\s*(.+?)\s*(?:\[(.*)\])?\s*;", s)
            if not m:
                continue
            ids = [x.strip() for x in m.group(1).split("->")]
            attrs = (m.group(2) or "") + ", " + defaut      # les attributs propres passent avant les défauts
            if valeur(attrs, "style") == "invis":
                continue
            for a, b in zip(ids, ids[1:]):
                aretes.append(dict(a=a, b=b, attrs=attrs, ligne=ligne.strip()))
            continue
        m = re.match(r"\s*(\w+)\s*\[(.*)\]\s*;", s)
        if m and m.group(1) not in ("node", "edge", "graph"):
            attrs = m.group(2)
            brut = valeur(attrs, "label") or ""
            noeuds[m.group(1)] = dict(id=m.group(1), attrs=attrs, ligne=ligne.strip(), label=texte(brut),
                                      # « Riposte<BR/>Révolution », « PTS<BR/>CCR/RP » : une organisation par ligne
                                      parties=[x for p in re.split(r"(?i)<BR[^>]*>", brut) for x in texte(p).split("/") if x],
                                      genre="point" if valeur(attrs, "shape") == "point" else mode,
                                      annee=texte(valeur(attrs, "xlabel")))
    return noeuds, aretes


def annees_des_rangs(t):
    """Année approchée de chaque nœud aligné sur l'axe du dessin ({ rank=same; t12; IS; … }) : l'axe est une
    suite de jalons dont un sur trois porte une décennie (t12 = « 1960 ») ; les autres sont interpolés."""
    axe = t[t.find("subgraph axe_temps"):]
    axe = axe[:axe.find("}")]
    jalons = re.findall(r"^\s*(\w+)\s*\[([^\]]*)\]", axe, re.M)
    ordre = [j for j, _ in jalons if j not in ("node",)]
    connus = {i: int(m.group(1)) for i, (j, a) in enumerate(jalons) if j != "node"
              for m in [re.search(r'label="(\d{4})"', a)] if m}
    connus = {ordre.index(jalons[i][0]): v for i, v in connus.items()}
    cles = sorted(connus)
    pente = (connus[cles[-1]] - connus[cles[0]]) / (cles[-1] - cles[0])

    def annee(i):
        avant = max((k for k in cles if k <= i), default=None)
        apres = min((k for k in cles if k >= i), default=None)
        if avant is None:
            return round(connus[apres] - (apres - i) * pente)
        if apres is None:
            return round(connus[avant] + (i - avant) * pente)
        if avant == apres:
            return connus[avant]
        return round(connus[avant] + (i - avant) * (connus[apres] - connus[avant]) / (apres - avant))
    res = {}
    for groupe in re.findall(r"\{\s*rank=same;([^}]*)\}", t):
        ids = [x.strip() for x in groupe.split(";") if x.strip()]
        jalon = next((x for x in ids if x in ordre), None)
        if jalon:
            for x in ids:
                res.setdefault(x, annee(ordre.index(jalon)))
    return res


def main():
    t = dot()
    noeuds, aretes = lire(t)
    # Légende : couleur -> courant ; glossaire : sigle -> nom complet (encadrés « note »)
    legende = {c.lower(): texte(n) for c, n in re.findall(r'BGCOLOR="(#\w{6})"[^>]*></TD><TD[^>]*>(.*?)</TD>', t)}
    glossaire = {}
    for n in noeuds.values():
        if n["genre"] == "note":
            for morceau in re.split(r"(?i)<BR[^>]*>", valeur(n["attrs"], "label") or ""):
                m = re.match(r"\s*(?:\d{4}\s*:\s*)?([\w\-() ]{2,20}?)\s*:\s*(.+)", texte(morceau))
                if m and m.group(2)[:1].isupper():      # « CIQI : les SEP… » n'est pas un nom
                    glossaire.setdefault(m.group(1).strip(), (m.group(2).strip(), texte(morceau)))
    entrants = {}
    sortants = {}
    for e in aretes:
        entrants.setdefault(e["b"], []).append(e)
        sortants.setdefault(e["a"], []).append(e)
    inter = {q for q, n in noeuds.items() if n["genre"] == "inter" and q != "QI_annee"}

    def remonter(q):
        """Internationale d'origine, années et noms écrits sur le chemin (à travers les points)."""
        annees, noms, lignes, vus, courant = [], [], [], set(), None
        front = list(entrants.get(q, []))
        while front:
            e = front.pop(0)
            if (e["a"], e["b"]) in vus:
                continue
            vus.add((e["a"], e["b"]))
            lignes.append(e["ligne"])
            col = (valeur(e["attrs"], "color") or "").lower()
            if courant is None and col and col not in NEUTRES:
                courant = col
            for cle in ("label", "headlabel", "taillabel"):
                lab = texte(valeur(e["attrs"], cle))
                annees += re.findall(r"\b(1[89]\d\d|20\d\d)\b", lab)
                noms += [x for x in re.split(r"[,\s]+(?=[A-ZÉ])|,\s*", re.sub(r"\b\d{4}\b", "", lab)) if x.strip()]
            a = e["a"]
            if a in inter:
                return a, annees, noms, lignes, courant
            if noeuds.get(a, {}).get("genre") == "point" and noeuds[a]["annee"]:
                annees += re.findall(r"\d{4}", noeuds[a]["annee"])
            if noeuds.get(a, {}).get("genre") in ("point", None) or a.startswith(("p_", "milieu", "scission", "reunif",
                                                                                   "fusion")):
                front += entrants.get(a, [])
        return None, annees, noms, lignes, courant

    def sections(q):
        """Sections sous l'Internationale : pointillés sortants vers du texte (à travers les points)."""
        res, front, vus = [], list(sortants.get(q, [])), set()
        while front:
            e = front.pop(0)
            if e["b"] in vus or e["b"] in inter:
                continue
            vus.add(e["b"])
            n = noeuds.get(e["b"])
            if valeur(e["attrs"], "style") != "dashed":
                continue
            if n is None or n["genre"] == "point":
                front += sortants.get(e["b"], [])
            elif n["genre"] == "org" or n["label"]:
                res.append(n)
        return res

    # Nos données : Internationales (sigle, nom) et organisations françaises (sigles)
    with open(os.path.join(SORTIE, "internationales.csv"), encoding="utf-8") as f:
        nos_inter = list(csv.DictReader(f))
    cles_inter = {}
    for x in nos_inter:
        if x["color_key"] not in ("trotskyste", "communiste"):   # « IS » de Cliff n'est pas l'Internationale socialiste
            continue
        for v in (x["sigle"], x["name"]):
            if v:
                cles_inter.setdefault(norm(v), x["id"])
    with open(os.path.join(SORTIE, "etiquettes.csv"), encoding="utf-8") as f:
        sigles_fr = {}
        for x in csv.DictReader(f):
            for v in (x["etiquette"], re.sub(r" \(\d{4}\)$", "", x["etiquette"])):
                sigles_fr.setdefault(norm(v), []).append(x["id"])

    lignes, origine = [], {}
    for q in sorted(inter, key=lambda q: t.find(f"\n    {q} ")):
        n = noeuds[q]
        sigle = n["label"]
        nom, ligne_glossaire = glossaire.get(sigle, ("", ""))
        parent, annees, noms, chemin, courant = remonter(q)
        origine[q] = (parent, annees, noms, chemin)
        annee = re.findall(r"\d{4}", n["annee"]) or annees
        secs = sections(q)
        francaises = [f"{p} ({' | '.join(dict.fromkeys(sigles_fr[norm(p)]))})" for s in secs for p in s["parties"]
                      if norm(p) in sigles_fr]
        secs = [s["label"] for s in secs]
        deja = EQUIVALENCES.get(q) or cles_inter.get(norm(sigle)) or (cles_inter.get(norm(nom)) if nom else None) or ""
        noms = [x for x in noms if not re.fullmatch(r"\W*|Réunification", x)]
        suggestion = ("déjà dans nos données" if deja else
                      "oui : section française sur le dessin" if francaises else
                      "non : aucune section française sur le dessin (hors du périmètre)")
        citation = " ; ".join(dict.fromkeys([n["ligne"]] + chemin[:2] + ([ligne_glossaire] if ligne_glossaire else [])))
        lignes.append([q, sigle, nom, annee[0] if annee else "", noeuds[parent]["label"] if parent else "",
                       ", ".join(dict.fromkeys(noms)), legende.get(courant, "") if courant else "",
                       ", ".join(secs), ", ".join(francaises), deja, suggestion, citation[:1500], URL, "", ""])

    chemin_csv = os.path.join(MANUEL, "internationales_a_valider.csv")
    entetes = ["id_dessin", "sigle", "nom", "annee", "issue_de", "dirigeants", "courant", "sections",
               "sections_francaises", "deja_present", "suggestion", "citation", "source", "decision", "note"]
    existants = set()
    if os.path.exists(chemin_csv):
        with open(chemin_csv, encoding="utf-8") as f:
            existants = {x["id_dessin"] for x in csv.DictReader(f)}
    nouvelles = [l for l in lignes if l[0] not in existants]
    neuf = not os.path.exists(chemin_csv)
    with open(chemin_csv, "a", encoding="utf-8", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        if neuf:
            w.writerow(entetes)
        w.writerows(nouvelles)
    # Courants (couleur des flèches, légende « Familles ») : pour les Internationales reconnues et pour les
    # organisations françaises du dessin. Sortie régénérée à chaque fois, lue par export.py (couleur par courant).
    with open(os.path.join(SORTIE, "etiquettes.csv"), encoding="utf-8") as f:
        etiquette = {x["id"]: x["etiquette"] for x in csv.DictReader(f)}

    def couleur_de(q):
        for e in entrants.get(q, []) + sortants.get(q, []):
            col = (valeur(e["attrs"], "color") or "").lower()
            if col in legende:
                return col, e["ligne"]
        return None, ""

    courants, vus = [], set()
    par_inter = {}
    for l in lignes:            # Internationales : le courant le plus fréquent parmi leurs nœuds (CIQI : Healy)
        if l[9] and l[6]:
            par_inter.setdefault(l[9], []).append((l[6], l[0], l[11]))
    for i, vals in par_inter.items():
        nom_c = max(set(v[0] for v in vals), key=lambda c: sum(v[0] == c for v in vals))
        col = next(c for c, n in legende.items() if n == nom_c)
        courants.append([i, "internationale", nom_c, col, next(v[1] for v in vals if v[0] == nom_c),
                         next(v[2] for v in vals if v[0] == nom_c)[:600]])
    for q, n in noeuds.items():
        if q in inter or n["genre"] not in ("org", None) or not n.get("parties"):
            continue
        col, ligne_e = couleur_de(q)
        if not col:
            continue
        annee_noeud = re.search(r"_(\d{4})$", q)
        for p in n["parties"]:
            cands = list(dict.fromkeys(sigles_fr.get(norm(p), [])))
            if len(cands) > 1 and annee_noeud:           # « PT_2023 » : le PT de 2023
                cands = [c for c in cands if etiquette.get(c, "").endswith(f"({annee_noeud.group(1)})")] or cands
            if len(cands) > 1:                           # « GR » : l'étiquette sans année d'homonymie
                cands = [c for c in cands if etiquette.get(c, "") == p] or cands
            if len(cands) != 1 or cands[0] in vus:
                continue                                 # ambigu (PCI de 1944 ou lambertiste) : laissé de côté
            vus.add(cands[0])
            courants.append([cands[0], "organisation", legende[col], col, q, f"{n['ligne']} ; {ligne_e}"[:600]])
    with open(os.path.join(SORTIE, "wikirouge_courants.csv"), "w", encoding="utf-8", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["id", "type", "courant", "couleur", "noeud_dessin", "citation"])
        w.writerows(courants)
    print(f"courants : {sum(c[1] == 'internationale' for c in courants)} Internationales, "
          f"{sum(c[1] == 'organisation' for c in courants)} organisations -> data/sortie/wikirouge_courants.csv")

    # Dirigeants écrits sur les flèches entre Internationales (« Lambert » en 1972, « Grant, Woods » en 1992) :
    # pour les paires dont les deux bouts sont dans nos données. Affichage seulement, attribué à WikiRouge.
    deja_de = {l[0]: l[9] for l in lignes if l[9]}
    with open(os.path.join(SORTIE, "wikirouge_dirigeants.csv"), "w", encoding="utf-8", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["parente", "fille", "annee", "dirigeants", "citation"])
        n_dir = 0
        for q, (parent, annees, noms, chemin) in origine.items():
            noms = [x.strip() for x in noms if x.strip() and not re.fullmatch(r"\W*|Réunification|FB", x.strip())]
            if parent in deja_de and q in deja_de and noms and deja_de[parent] != deja_de[q]:
                w.writerow([deja_de[parent], deja_de[q], annees[0] if annees else "", ", ".join(dict.fromkeys(noms)),
                            " ; ".join(chemin[:2])[:600]])
                n_dir += 1
    print(f"dirigeants : {n_dir} filiations entre Internationales -> data/sortie/wikirouge_dirigeants.csv")

    # Arbre des Internationales (scénario de l'application, affichage seulement, attribué à WikiRouge) :
    # chaque Internationale du dessin avec son année, son Internationale d'origine, les dirigeants de la flèche,
    # son courant, ses sections françaises reconnues ; et les encadrés d'histoire, avec leur année.
    annee_rang = annees_des_rangs(t)
    arbre = dict(source=URL, internationales=[], notes=[])
    for l in lignes:
        q = l[0]
        parent, annees, noms, chemin = origine[q]
        explicite = re.findall(r"\d{4}", noeuds[q]["annee"]) or annees or re.findall(r"_(\d{4})$", q)
        annee = explicite[0] if explicite else annee_rang.get(q)
        _, _, _, _, col = remonter(q)
        col = col or couleur_de(q)[0]
        arbre["internationales"].append(dict(
            id=q, sigle=l[1], nom=l[2], annee=int(annee) if annee else None, approx=not explicite,
            parent=parent, dirigeants=[x.strip() for x in noms if x.strip() and not re.fullmatch(r"\W*|Réunification|FB", x.strip())],
            courant=legende.get(col, "") if col else "", couleur=col if col in legende else None,
            sections_fr=list(dict.fromkeys(i for s in sections(q) for p in s["parties"] for i in sigles_fr.get(norm(p), [])
                                           if len(set(sigles_fr[norm(p)])) == 1)),
            equivalent=l[9], citation=l[11][:600]))
    for q, n in noeuds.items():
        if n["genre"] == "note" and annee_rang.get(q):
            # une ligne par repère (les <BR/> du dessin), pas un seul bloc
            lignes_note = [texte(x) for x in re.split(r"(?i)<BR[^>]*>", valeur(n["attrs"], "label") or "")]
            arbre["notes"].append(dict(annee=annee_rang[q], texte="\n".join(x for x in lignes_note if x)))
    arbre["notes"].sort(key=lambda x: x["annee"])
    import json
    with open(os.path.join(SORTIE, "wikirouge_arbre.json"), "w", encoding="utf-8") as f:
        json.dump(arbre, f, ensure_ascii=False, indent=1)
    print(f"arbre : {len(arbre['internationales'])} Internationales ({sum(1 for x in arbre['internationales'] if x['approx'])} "
          f"datées par leur rang seulement), {len(arbre['notes'])} encadrés -> data/sortie/wikirouge_arbre.json")

    absentes = [l for l in lignes if not l[9]]
    print(f"{len(lignes)} Internationales sur le dessin : {len(lignes) - len(absentes)} déjà dans nos données, "
          f"{len(absentes)} absentes, dont {sum(1 for l in absentes if l[8])} avec une section française reconnue ; "
          f"{len(nouvelles)} nouvelles lignes dans data/manuel/internationales_a_valider.csv")


if __name__ == "__main__":
    main()
