"""Étape 3i : fondateurs des organisations (qui mène une scission, qui fonde un parti).

Demande de l'utilisateur (28 novembre 2026) : écrire les dirigeants sur les scissions, comme l'arbre de la
Quatrième Internationale de WikiRouge. Le fondateur de l'organisation issue d'une scission est celui qui la mène.

Deux sources :
- Wikidata, propriété « fondateur » (P112), téléchargée une fois et mise en cache
  (data/sortie/cache_fondateurs.json) ; acceptée comme les autres faits de Wikidata (preuve wikidata) ;
- le texte des articles Wikipédia en cache : « créé en 1881 par [[Édouard Vaillant]] », dans l'introduction et
  quand la phrase parle de l'organisation elle-même. Ces phrases ont des pièges (« le Parti de gauche créé par
  Marc Dolez » dans l'article du MARS) : elles vont dans data/manuel/fondateurs_a_valider.csv (decision).

Produit : data/sortie/fondateurs.csv (id, personne, personne_id, source, citation), lu par export.py.
"""
import csv
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import preuves  # noqa: E402

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SORTIE = os.path.join(RACINE, "data", "sortie")
MANUEL = os.path.join(RACINE, "data", "manuel")
CACHE = os.path.join(SORTIE, "cache_fondateurs.json")
RX = re.compile(r"(?:fond[ée]e?s?|cofond[ée]e?s?|cr[ée]{2}e?s?|lanc[ée]e?s?|constitu[ée]e?s?)\s+(?:(?:en|le|au|à|lors)\s+"
                r"[^,.;\n]{0,60}?\s+)?par\s+\[\[([^\]|#]+)(?:\|([^\]]+))?\]\]"
                r"(?:\s*(?:,|et)\s*\[\[([^\]|#]+)(?:\|([^\]]+))?\]\])?", re.I)
ROLES = {"P488": "président", "P3975": "secrétaire général"}
INTRO = 2500       # l'introduction de l'article : au-delà, la phrase parle souvent d'autre chose


def wikidata(ids):
    """P112 de chaque organisation et libellé de chaque fondateur (une requête par lot de 50, en cache)."""
    cache = json.load(open(CACHE, encoding="utf-8")) if os.path.exists(CACHE) else {}
    manque = [q for q in ids if q.startswith("Q") and q not in cache]
    if manque:
        import enrichissement as E
        for i in range(0, len(manque), 50):
            d = E.api("https://www.wikidata.org/w/api.php", action="wbgetentities", ids="|".join(manque[i:i + 50]),
                      props="claims")
            for q, e in d.get("entities", {}).items():
                cache[q] = [c["mainsnak"]["datavalue"]["value"]["id"] for c in e.get("claims", {}).get("P112", [])
                            if c["mainsnak"].get("datavalue")]
    # Dirigeants datés (curseur de l'application) : président (P488), secrétaire général (P3975),
    # avec leurs qualificatifs début (P580) et fin (P582) ; un second téléchargement, mis en cache lui aussi
    chefs = cache.setdefault("_chefs", {})
    manque = [q for q in ids if q.startswith("Q") and q not in chefs]
    if manque:
        import enrichissement as E
        for i in range(0, len(manque), 50):
            d = E.api("https://www.wikidata.org/w/api.php", action="wbgetentities", ids="|".join(manque[i:i + 50]),
                      props="claims")
            for q, e in d.get("entities", {}).items():
                chefs[q] = []
                for prop in ROLES:
                    for c in e.get("claims", {}).get(prop, []):
                        v = c["mainsnak"].get("datavalue")
                        if not v:
                            continue
                        quand = {k: (c.get("qualifiers", {}).get(k) or [{}])[0].get("datavalue", {}).get("value", {})
                                 .get("time", "")[1:5] for k in ("P580", "P582")}
                        chefs[q].append([prop, v["value"]["id"], quand["P580"], quand["P582"]])
        with open(CACHE, "w", encoding="utf-8") as f:
            json.dump(cache, f, ensure_ascii=False)
    # Les listes complètes sont plutôt sur les personnes : fonction occupée (P39) = un poste dont
    # « organisation dirigée » (P2389) est l'organisation (« Premier secrétaire du Parti socialiste »)
    if "_postes" not in cache:
        import porte
        valeurs = " ".join(f"wd:{q}" for q in ids if q.startswith("Q"))
        d = porte.sparql("SELECT ?org ?poste ?posteLabel ?p ?debut ?fin WHERE { VALUES ?org { %s } "
                          "?poste wdt:P2389 ?org . ?p p:P39 ?st . ?st ps:P39 ?poste . "
                          "OPTIONAL { ?st pq:P580 ?debut } OPTIONAL { ?st pq:P582 ?fin } "
                          "SERVICE wikibase:label { bd:serviceParam wikibase:language \"fr,en\". } }" % valeurs)
        cache["_postes"] = [[b["org"]["value"].rsplit("/", 1)[1], b["posteLabel"]["value"],
                             b["p"]["value"].rsplit("/", 1)[1], b.get("debut", {}).get("value", "")[:4],
                             b.get("fin", {}).get("value", "")[:4]] for b in d]   # porte.sparql rend les « bindings »
        with open(CACHE, "w", encoding="utf-8") as f:
            json.dump(cache, f, ensure_ascii=False)
    lab = cache.setdefault("_labels", {})
    pers = sorted(({p for q, v in cache.items() if not q.startswith("_") for p in v}
                   | {c[1] for v in chefs.values() for c in v} | {c[2] for c in cache["_postes"]}) - {p for p, l in lab.items() if l != p})
    if pers:
        import enrichissement as E
        for i in range(0, len(pers), 50):
            d = E.api("https://www.wikidata.org/w/api.php", action="wbgetentities", ids="|".join(pers[i:i + 50]),
                      props="labels", languages="fr|en|mul")
            for p, e in d.get("entities", {}).items():
                l = e.get("labels", {})
                lab[p] = (l.get("fr") or l.get("mul") or l.get("en") or {}).get("value", p)
    with open(CACHE, "w", encoding="utf-8") as f:
        json.dump(cache, f, ensure_ascii=False)
    return cache


# ---------- Dirigeants datés dans le texte des articles ----------
# Sections « Dirigeants », « Présidents », « Secrétaires généraux »… des articles en cache, et articles dédiés
# des grands partis (téléchargés une fois) : chaque ligne de liste ou de tableau qui donne un nom et une
# année devient un candidat de data/manuel/dirigeants_a_valider.csv.
ARTICLES_DEDIES = {"Premier secrétaire du Parti socialiste": ["Q170972"],
                   "Secrétaire national des Écologistes": ["Q613786"]}
TITRE_ROLE = re.compile(r"dirigeant|secrétaire|président|porte-parole|direction|leader", re.I)
# titres qui parlent d'autre chose que la direction de l'organisation (fonctions d'État, récits, membres)
PAS_ROLE = re.compile(r"élection|présidentielle|campagne|sondage|soutien|opposition|candidat|République|"
                      r"Assemblée nationale|Conseil constitutionnel|Cour des comptes|Province|instances européennes|"
                      r"Changement de direction|^Depuis \d|membres notables|Composition", re.I)
FICHIER = re.compile(r"\[\[(?:Fichier|File|Image):(?:[^\[\]]|\[\[[^\]]*\]\])*\]\]", re.I)
LIEN = re.compile(r"\[\[([^\]|#]+)(?:\|([^\]]+))?\]\]")
PAS_PERSONNE = re.compile(r"^(?:Congrès|Élection|Parti|Union|Fédération|Liste|Mouvement|Assemblée|Sénat|Conseil|"
                          r"Ligue|Comité|Front|Gouvernement|Ministre|Président|Secrétaire|Député|France|Paris|\d)", re.I)
AN = re.compile(r"\b(1[89]\d\d|20[0-4]\d)\b")


def lignes_de(section):
    """Unités d'une section : rangées de tableau (cellules courtes seulement : les notes citent d'autres noms),
    ou lignes de liste (* ou #) : les paragraphes racontent et citent des lieux, des métiers, d'autres gens."""
    section = re.sub(r"<ref[^>]*/>|<ref[^>]*>.*?</ref>", "", section, flags=re.S)
    section = re.sub(r"\{\{\s*[Dd]urée[^}]*\}\}", "", FICHIER.sub("", section))
    section = re.sub(r"\{\{\s*[Dd]ate\s*\|([^}]*)\}\}", lambda m: " ".join(m.group(1).split("|")), section)
    if "{|" in section:
        for rangee in re.split(r"\n\|-[^\n]*", section):
            cellules = [c.strip() for c in re.split(r"\n[|!]|\|\|", rangee) if c.strip()]
            # « align=center | '''[[A (homme politique)|A]]''' » : ôter l'attribut sans couper le lien
            yield " | ".join(re.sub(r"^(?:\s*[\w-]+\s*=\s*\"?[^|\[\"]*\"?)+\s*\|(?!\|)", "", c)
                             for c in cellules if len(c) < 160)
    else:
        yield from (l for l in section.split("\n") if l.lstrip().startswith(("*", "#")))


def candidats_dirigeants(orgs, corpus, textes_dedies):
    sources = []
    for q, o in orgs.items():
        titre = next((t for lang, t, x in corpus.textes.get(q, []) if lang == "fr"), "")
        txt = next((x for lang, t, x in corpus.textes.get(q, []) if lang == "fr"), "")
        titres = list(re.finditer(r"^(=+)\s*([^=\n]+?)\s*\1\s*$", txt, re.M))
        if any(q in ids for ids in ARTICLES_DEDIES.values()):
            continue                         # l'article dédié est plus complet et plus propre
        for i, m in enumerate(titres):
            if TITRE_ROLE.search(m.group(2)) and not PAS_ROLE.search(m.group(2)):
                # jusqu'au titre suivant, quel que soit son niveau : un titre parent ne reprend pas ses sous-parties
                fin = titres[i + 1].start() if i + 1 < len(titres) else len(txt)
                sources.append(([q], m.group(2), f"fr:{titre}", txt[m.end():fin]))
    for t, ids in ARTICLES_DEDIES.items():
        sources.append((ids, t, f"fr:{t}", textes_dedies.get(t, "")))
    sortie = []
    for ids, role, source, section in sources:
        for ligne in lignes_de(section):
            sans_ref = re.sub(r"<ref[^>]*/>|<ref.*?</ref>", "", ligne)
            personnes = [(p, x) for p, x in LIEN.findall(sans_ref) if not PAS_PERSONNE.match(p.strip())
                         and len(p.split()) >= 2]
            ans = AN.findall(LIEN.sub(lambda m: "" if m.group(1) in [p for p, _ in personnes] else m.group(0), sans_ref))
            if not personnes or not ans:
                continue
            debut = ans[0]
            en_cours = re.search(r"en fonction|en cours|depuis", sans_ref, re.I)
            fin = "en cours" if en_cours else ans[1] if len(ans) > 1 and ans[1] >= debut else ""
            # article dédié à plusieurs organisations successives : celle qui existe au début du mandat
            q = next((i for i in reversed(ids) if (orgs[i]["fondation"] or "0") <= debut), ids[0])
            p, x = personnes[0]
            sortie.append([q, orgs[q]["label"], re.sub(r"\[\[|\]\]|'''?", "", role), (x or p).strip(), p.strip(),
                           debut, fin, source, re.sub(r"\s+", " ", sans_ref).strip()[:400], "", ""])
    return sortie


def main():
    with open(os.path.join(SORTIE, "organisations.csv"), encoding="utf-8") as f:
        orgs = {r["id"]: r for r in csv.DictReader(f)}
    cache = wikidata(list(orgs))
    lab = cache["_labels"]
    sortie = []
    # dirigeants datés du texte : candidats à valider (ajout seulement)
    import enrichissement as E
    corpus_d = preuves.Corpus()
    cands = candidats_dirigeants(orgs, corpus_d, E.wikitextes("fr", list(ARTICLES_DEDIES)))
    chemin_d = os.path.join(MANUEL, "dirigeants_a_valider.csv")
    deja_d, valides_d = set(), []
    if os.path.exists(chemin_d):
        with open(chemin_d, encoding="utf-8") as f:
            for r in csv.DictReader(f):
                # le texte cité, pas la date : corriger une année à la main ne doit pas faire revenir la ligne
                deja_d.add((r["id"], r["page"], r["citation"]))
                if r["decision"].strip().lower() == "oui":
                    valides_d.append(r)
    nouveaux_d = [c for c in cands if (c[0], c[4], c[8]) not in deja_d]
    neuf = not os.path.exists(chemin_d)
    with open(chemin_d, "a", encoding="utf-8", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        if neuf:
            w.writerow(["id", "label", "role", "personne", "page", "debut", "fin", "source", "citation", "decision", "note"])
        w.writerows(nouveaux_d)
    print(f"dirigeants du texte : {len(nouveaux_d)} nouveaux candidats, {len(valides_d)} validés")

    # dirigeants datés : seulement ceux dont on connaît au moins le début (sinon pas de place sur la barre)
    with open(os.path.join(SORTIE, "dirigeants_dates.csv"), "w", encoding="utf-8", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["id", "personne", "personne_id", "role", "debut", "fin", "citation", "source"])
        n = 0
        for q, v in cache["_chefs"].items():
            for prop, p, debut, fin in v:
                if q in orgs and debut:
                    w.writerow([q, lab.get(p, p), p, ROLES[prop], debut, fin,
                                f"Wikidata : {orgs[q]['label']} -> {ROLES[prop]} ({prop}) -> {lab.get(p, p)}, "
                                f"{debut}–{fin}", "wikidata"])
                    n += 1
        for q, poste, p, debut, fin in cache["_postes"]:
            if q in orgs and debut:
                w.writerow([q, lab.get(p, p), p, poste, debut, fin,
                            f"Wikidata : {lab.get(p, p)} -> fonction occupée (P39) -> {poste}, {debut}–{fin}", "wikidata"])
                n += 1
        for r in valides_d:
            w.writerow([r["id"], r["personne"], "", r["role"], r["debut"], r["fin"], r["citation"], r["source"]])
            n += 1
    print(f"dirigeants datés : {n} mandats ({len(valides_d)} des articles, le reste de Wikidata ; "
          f"{sum(1 for q, v in cache['_chefs'].items() if q in orgs for c in v if not c[2])} mandats Wikidata sans date "
          f"de début écartés) -> data/sortie/dirigeants_dates.csv")
    for q, v in cache.items():
        if q in orgs:
            for p in v:
                sortie.append([q, lab.get(p, p), p, "wikidata", f"Wikidata : {orgs[q]['label']} -> fondateur (P112) -> {lab.get(p, p)}"])

    # Texte des articles : candidats à valider
    corpus = preuves.Corpus()
    candidats = []
    for q, o in orgs.items():
        txt = next((x for lang, t, x in corpus.textes.get(q, []) if lang == "fr"), "")
        titre = next((t for lang, t, x in corpus.textes.get(q, []) if lang == "fr"), "")
        mots = {o["label"].split(" (")[0].lower(), (o.get("nom_court") or "").lower()}
        for m in RX.finditer(txt[:INTRO]):
            phrase = preuves.phrase_autour(txt, m.start(), m.end())
            if phrase.lstrip().startswith(("|", "{{", "*")) or not any(w and w in phrase.lower() for w in mots | {"'''"}):
                continue                     # la phrase ne nomme pas l'organisation : elle parle d'une autre
            for page, texte in ((m.group(1), m.group(2)), (m.group(3), m.group(4))):
                if page:
                    candidats.append([q, o["label"], texte or page, page, f"fr:{titre}", phrase.strip(), "", ""])
    chemin = os.path.join(MANUEL, "fondateurs_a_valider.csv")
    existants, valides = set(), []
    if os.path.exists(chemin):
        with open(chemin, encoding="utf-8") as f:
            for r in csv.DictReader(f):
                existants.add((r["id"], r["page"]))
                if r["decision"].strip().lower() == "oui":
                    valides.append(r)
    nouvelles = [c for c in candidats if (c[0], c[3]) not in existants]
    neuf = not os.path.exists(chemin)
    with open(chemin, "a", encoding="utf-8", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        if neuf:
            w.writerow(["id", "label", "personne", "page", "source", "citation", "decision", "note"])
        w.writerows(nouvelles)
    deja = {(s[0], s[1]) for s in sortie}
    for r in valides:
        if (r["id"], r["personne"]) not in deja:
            sortie.append([r["id"], r["personne"], "", r["source"], r["citation"]])
    with open(os.path.join(SORTIE, "fondateurs.csv"), "w", encoding="utf-8", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["id", "personne", "personne_id", "source", "citation"])
        w.writerows(sortie)
    print(f"fondateurs : {len({s[0] for s in sortie})} organisations ({sum(s[3] == 'wikidata' for s in sortie)} fondateurs "
          f"de Wikidata, {len(valides)} validés dans le texte) ; {len(nouvelles)} nouveaux candidats dans "
          f"data/manuel/fondateurs_a_valider.csv")


if __name__ == "__main__":
    main()
