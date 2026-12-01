"""Export du graphe complet pour l'application (app/) : app/public/graphe.json.

Toutes les organisations datées de data/sortie/organisations.csv, y compris celles qui ne sont pas
dessinées dans l'arbre principal (« hors de l'arbre principal », petits partis compris), les liens
sourcés de liens.csv, les Internationales et leurs membres, et la fiche rédigée de chaque organisation.
Les fiches sont construites par le même code que l'arbre (rendu.construire_fiches) : mêmes rubriques,
mêmes citations, mêmes liens vers les articles.

Aucune donnée n'est inventée ici : le script ne fait que réorganiser ce que produit la chaîne.
"""
import csv
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rendu as R  # noqa: E402

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SORTIE = os.path.join(RACINE, "app", "public", "graphe.json")


def an(t):
    return None if t is None else round(t, 3)


# Hors de l'arbre principal, on garde les organisations écartées pour une raison de lisibilité (isolées,
# sans descendance active, fin à dater) ; pas celles que la chaîne a jugées hors du sujet ou incertaines.
# Groupes parlementaires : à l'intérieur du parlement, hors du sujet (décision de l'utilisateur, 29 novembre 2026)
CAUSES_EXCLUES = {"hors_perimetre", "famille_non_determinee", "rejet_porte", "groupe_parlementaire"}


def retenue(o, causes, douteux):
    if o.get("dans_arbre"):
        return True
    return (causes.get(o["id"]) not in CAUSES_EXCLUES and not douteux.get(o["id"])
            and o["famille"] in R.FAMILLES and o["famille"] != R.VOIE_SANS_GEN)


def arbre_internationales(inter, filiations, orgs, sortie):
    """Scénario « Arbre des Internationales » : nos Internationales datées et leurs filiations citées, plus la
    branche de la Quatrième Internationale du dessin de WikiRouge (CC0, affichage seulement, attribué) : ses
    Internationales absentes de nos données et les flèches que nous n'avons pas. Nos dates l'emportent."""
    noeuds = {}
    for i in inter:
        if not str(i["debut"] or "").isdigit():
            continue
        noeuds[i["id"]] = dict(id=i["id"], sigle=i["sigle"] or i["nom"], nom=i["nom"], debut=int(i["debut"]), approx=False,
                               fin=int(i["fin"]) if str(i["fin"] or "").isdigit() else None,
                               fin_inconnue=False, couleur=i["couleur_courant"] or i["couleur"], courant=i["courant"],
                               sections=[m["id"] for m in i["membres"] if m["id"] in orgs],
                               nous=True, wikirouge=False, page=i["id"])
    toutes = {i["id"] for i in inter}
    sigles_nous = {n["sigle"] for n in noeuds.values()}
    aretes = [dict(a=f["a"], b=f["b"], t=f["t"], rel=f["rel"], dirigeants=f["dirigeants"], source=f["source"],
                   url=f["url"], citation=f["citation"]) for f in filiations if f["a"] in noeuds and f["b"] in noeuds]
    chemin = os.path.join(sortie, "wikirouge_arbre.json")
    notes, url_wr = [], None
    if os.path.exists(chemin):
        with open(chemin, encoding="utf-8") as f:
            wr = json.load(f)
        url_wr = wr["source"]
        # nœud du dessin -> notre identifiant, sinon « wr:SIGLE » (CIO, CIO_1992, CIO_2019 : une seule Internationale)
        cle = {x["id"]: (x["equivalent"] if x["equivalent"] in noeuds else f"wr:{x['sigle']}") for x in wr["internationales"]}
        for x in sorted(wr["internationales"], key=lambda x: x["annee"] or 9999):
            k = cle[x["id"]]
            n = noeuds.get(k)
            if n is None:
                # « IS » du dessin (Cliff) n'est pas l'Internationale socialiste : le courant les distingue
                sigle = x["sigle"] if x["sigle"] not in sigles_nous else f"{x['sigle']} ({x['courant'].split(' (')[0]})"
                n = noeuds[k] = dict(id=k, sigle=sigle, nom=x["nom"] or sigle, debut=x["annee"], approx=x["approx"],
                                     fin=None, fin_inconnue=True, couleur=x["couleur"] or "#8a8790", courant=x["courant"],
                                     sections=[], nous=False, wikirouge=True, citation=x["citation"],
                                     page=x["equivalent"] if x["equivalent"] in toutes else None)
            n["wikirouge"] = True
            n["sections"] += [s for s in x["sections_fr"] if s in orgs and s not in n["sections"]]
            p = cle.get(x["parent"])
            if p and p != k and p in noeuds and not any({a["a"], a["b"]} == {p, k} for a in aretes):
                aretes.append(dict(a=p, b=k, t=n["debut"] if n["nous"] else x["annee"], rel="issue de", dirigeants=x["dirigeants"], source="WikiRouge",
                                   url=url_wr, citation=x["citation"]))
        notes = [n for n in wr["notes"] if n["texte"] and not n["texte"].startswith("Familles")]
    noeuds = {k: n for k, n in noeuds.items() if n["debut"]}
    aretes = [a for a in aretes if a["a"] in noeuds and a["b"] in noeuds]
    return dict(internationales=list(noeuds.values()), filiations=aretes, notes=notes, source_wikirouge=url_wr)


def branches_app(organisations, liens, ecartees):
    """Organisations ajoutées à l'application seulement (data/manuel/branches_app.csv) : ni dans le nettoyage ni
    dans l'arbre complet. Deux cas : hors périmètre, montrée dans la frise de sa mère et la sienne (famille vide) ;
    de la famille de sa mère (famille = « mère »), suivie comme les autres dans toute la généalogie. Une citation de
    Wikipédia doit se trouver mot pour mot dans le texte en cache ; une page web (adresse en source) est relue à la
    main, la note disant quand."""
    chemin = os.path.join(RACINE, "data", "manuel", "branches_app.csv")
    if not os.path.exists(chemin):
        return
    with open(os.path.join(RACINE, "data", "cache_wikitext.json"), encoding="utf-8") as f:
        textes = {f"fr:{t}": d["text"] for t, d in json.load(f).items()}
    connus = {o["id"] for o in organisations}
    with open(chemin, encoding="utf-8") as f:
        for r in csv.DictReader(f):
            q, parent = r["id"], r["parent"]
            if q in connus or parent not in connus:     # entrée dans le périmètre depuis, ou mère disparue
                print(f"branches_app.csv : ligne ignorée ({r['label']})")
                continue
            web = r["source"].startswith("https://")
            if not web and r["citation"] not in textes.get(r["source"], ""):
                sys.exit(f"branches_app.csv : citation introuvable dans {r['source']} ({r['label']})")
            annee, mois = (int(x) for x in r["debut"].split("-"))
            t = an(annee + (mois - 1) / 12)
            texte, url = (r["source"].split("/")[2], r["source"]) if web else R.lien_source(r["source"])
            mere = next(o for o in organisations if o["id"] == parent)
            de_la_mere = r.get("famille") == "mère"
            approx = r.get("approx") == "oui"
            faits, sources = [], []
            if de_la_mere:
                sources.append(dict(citation=R.lisible(r["citation"]), texte=texte, url=url))
                faits.append(dict(r="Origine", t=f"{r['relation']} de {{{{org:{parent}}}}} ({annee}) [1]", n=1))
            if r["positionnement"]:
                texte_p, url_p = R.lien_source(r["source_positionnement"])
                sources.append(dict(citation=r["positionnement"], texte=texte_p, url=url_p))
                faits.append(dict(r="Positionnement", t=f"Contesté : {r['positionnement']} [{len(sources)}]", n=1))
            famille = {c: mere[c] for c in ("famille", "couleur", "famille_adj", "courant", "couleur_courant")} \
                if de_la_mere else dict(famille="a_classer", couleur="#999999", famille_adj="", courant=None,
                                        couleur_courant=None)
            organisations.append(dict(
                id=q, nom=r["label"], sigle=r["sigle"], debut=t, fin=None, an_debut=annee, an_fin=None, actif=True,
                fin_inconnue=False, approx=approx, dans_arbre=False, sans_genealogie=False,
                famille_indeterminee=not de_la_mere, noms=[],
                periode=f"{'vers ' if approx else ''}{annee} – aujourd'hui", faits=faits, sources=sources,
                fondateurs=[], mandats=[], **famille))
            lien = dict(a=parent, b=q, rel=r["relation"], t=t, nom=R.STYLE_LIEN[r["relation"]]["nom"],
                        preuve="explicite", citation=R.lisible(r["citation"]), source=texte, url=url, dirigeants=[])
            if not de_la_mere:
                lien["seulement"] = [parent, q]      # frises où le lien est suivi
            liens.append(lien)
            ecartees.pop(q, None)
            if r["relation"] == "scission":    # aussi dans la fiche de l'organisation mère, avec la même citation
                mere["sources"].append(dict(citation=R.lisible(r["citation"]), texte=texte, url=url))
                ligne, note = f"{{{{org:{q}}}}} ({annee})", f"[{len(mere['sources'])}]"
                fait = next((x for x in mere["faits"] if x["r"] == "Scissions"), None)
                if fait:
                    noms, notes = fait["t"].rsplit(" ", 1)
                    # à sa place dans le temps, la note avec son nom
                    paires = list(zip(noms.split(", "), re.findall(r"\[\d+\]", notes), strict=True)) + [(ligne, note)]
                    paires.sort(key=lambda p: re.findall(r"\((\d{4})", p[0])[-1:])
                    fait.update(t=f"{', '.join(n for n, _ in paires)} {''.join(m for _, m in paires)}", n=len(paires))
                else:
                    mere["faits"].append(dict(r="Scissions", t=f"{ligne} {note}", n=1))


def fins_adhesions(organisations, liens):
    """Fin d'une adhésion (data/manuel/fins_adhesions.csv) : « (2017) » devient « (2017–2024) » dans les fiches
    du membre et de l'organisation, et le lien porte sa fin."""
    chemin = os.path.join(RACINE, "data", "manuel", "fins_adhesions.csv")
    if not os.path.exists(chemin):
        return
    par_id = {o["id"]: o for o in organisations}
    with open(chemin, encoding="utf-8") as f:
        for r in csv.DictReader(f):
            lien = next((l for l in liens if l["rel"] == "composante" and l["a"] == r["membre"]
                         and l["b"] == r["organisation"]), None)
            if not lien:
                sys.exit(f"fins_adhesions.csv : adhésion introuvable ({r['membre']} -> {r['organisation']})")
            lien["fin"] = int(r["fin"])
            n = 0
            for qui, rubrique, autre in ((r["organisation"], "Membres", r["membre"]),
                                         (r["membre"], "Membre de", r["organisation"])):
                for fait in par_id[qui]["faits"]:
                    motif = rf"(\{{\{{org:{re.escape(autre)}\}}\}}) \((?:depuis )?(\d{{4}})\)"
                    if fait["r"] == rubrique:
                        fait["t"], k = re.subn(motif, rf"\1 (\2–{r['fin']})", fait["t"])
                        n += k
            if n != 2:
                sys.exit(f"fins_adhesions.csv : {n} mention(s) datée(s) au lieu de 2 ({r['membre']})")


def main():
    orgs, liens, inter, T_AUJ = R.charger(tous=True)
    sortie = os.path.join(RACINE, "data", "sortie")
    with open(os.path.join(sortie, "elagues.csv"), encoding="utf-8") as f:
        causes = {r["id"]: r["cause"] for r in csv.DictReader(f)}
    with open(os.path.join(sortie, "organisations.csv"), encoding="utf-8") as f:
        douteux = {r["id"]: r["perimetre_douteux"].strip() for r in csv.DictReader(f)}
    ecartees = {q: o["etiquette"] or o["label"] for q, o in orgs.items() if not retenue(o, causes, douteux)}
    # Ascendance complète (demande de l'utilisateur, 23 novembre 2026 : Les Nouveaux Démocrates, absorbés
    # par Les Écologistes) : une organisation de famille indéterminée ou au périmètre douteux revient si
    # un lien de lignée cité la relie à une organisation retenue (POP -> PUP, UCRG -> PS, Gauche
    # révolutionnaire -> PSOP) ; jamais celles hors périmètre ni refusées à la porte. Une seule passe :
    # pas de proche en proche à travers des organisations incertaines.
    lignee = {"renommage", "refondation", "fusion", "scission", "absorption"}
    retenues = set(orgs) - set(ecartees)
    rattachees = {x for l in liens if l["rel"] in lignee
                  for x, y in ((l["a"], l["b"]), (l["b"], l["a"]))
                  if x in ecartees and y in retenues and causes.get(x) not in {"hors_perimetre", "rejet_porte"}}
    for q in rattachees:
        del ecartees[q]
        orgs[q]["famille_indeterminee"] = orgs[q]["famille"] not in R.FAMILLES
    orgs = {q: o for q, o in orgs.items() if q not in ecartees}
    liens = [l for l in liens if l["a"] in orgs and l["b"] in orgs]
    familles = {k: dict(nom=t, couleur=c) for k, (t, c) in R.FAMILLES.items() if k != R.VOIE_SANS_GEN}
    # Courant (trotskysme) d'après le dessin de WikiRouge (scripts/wikirouge.py) : celui de l'organisation sur le
    # dessin, sinon celui de l'Internationale dont elle est membre (adhésion la plus récente). Couleur d'affichage
    # seulement, attribuée à sa source dans la légende de l'application.
    courants = {}
    chemin_c = os.path.join(sortie, "wikirouge_courants.csv")
    if os.path.exists(chemin_c):
        with open(chemin_c, encoding="utf-8") as f:
            courants = {r["id"]: (r["courant"], r["couleur"]) for r in csv.DictReader(f)}

    def courant_de(q, o):
        if q in courants:
            return courants[q]
        for a in sorted(o["affil"], key=lambda a: a.get("start") or "0", reverse=True):
            if a["international_id"] in courants:
                return courants[a["international_id"]]
        return (None, None)
    sortie_orgs = []
    for q, o in sorted(orgs.items(), key=lambda kv: (kv[1]["t0"], kv[1]["label"])):
        fiche = o.get("fiche") or {}
        sortie_orgs.append(dict(
            id=q, nom=R.lisible(o["label"]), sigle=o["etiquette"] or o["label"], famille=o["famille"],
            couleur=o["couleur"], debut=an(o["t0"]), fin=an(o["t1"]), an_debut=int(o["an0"]),
            an_fin=o["fin_txt"] or None, actif=o["statut"].startswith("actif"),
            fin_inconnue=o["statut"] == "fin inconnue", approx=bool(o.get("approx")),
            dans_arbre=bool(o.get("dans_arbre")), sans_genealogie=bool(o.get("sans_gen")),
            famille_indeterminee=bool(o.get("famille_indeterminee")),
            courant=courant_de(q, o)[0], couleur_courant=courant_de(q, o)[1],
            noms=[dict(an=int(t), nom=n) for t, n, _c, _s in o.get("noms", [])],
            famille_adj=fiche.get("famille", ""), periode=fiche.get("periode", ""),
            faits=fiche.get("faits", []), sources=fiche.get("sources", [])))
    # Élément Wikidata découpé en périodes (rendu.COUPES) : ses fondateurs et ses mandats d'avant la coupure vont
    # au nœud d'avant (ses affiliations et ses médias y sont déjà passés dans rendu.charger)
    org_de = {o["id"]: o for o in sortie_orgs}
    coupes = [(a, b) for a, b, _ in R.COUPES if a in org_de and b in org_de]
    # Fondateurs (scripts/dirigeants.py : Wikidata P112 et phrases validées des articles), dans la fiche et
    # sur les scissions, fusions et refondations dont l'organisation est issue (demande de l'utilisateur,
    # 28 novembre 2026 : les dirigeants sur les scissions)
    fondateurs = {}
    chemin_f = os.path.join(sortie, "fondateurs.csv")
    if os.path.exists(chemin_f):
        with open(chemin_f, encoding="utf-8") as f:
            for r in csv.DictReader(f):
                deja = fondateurs.setdefault(r["id"], [])
                if r["personne"] not in [x["nom"] for x in deja]:
                    texte, url = ("Wikidata", f"https://www.wikidata.org/wiki/{r['id']}") if r["source"] == "wikidata" \
                        else R.lien_source(r["source"])
                    deja.append(dict(nom=r["personne"], citation=R.lisible(r["citation"]), source=texte, url=url))
    for a, b in coupes:     # période découpée : les fondateurs ont fondé la première (Jaurès, Guesde : SFIO de 1905)
        if b in fondateurs and a not in fondateurs:
            fondateurs[a] = fondateurs.pop(b)
    for o in sortie_orgs:
        fs = fondateurs.get(o["id"], [])
        o["fondateurs"] = [x["nom"] for x in fs]
        if fs:
            noms = [x["nom"] for x in fs]
            liste = noms[0] if len(noms) == 1 else ", ".join(noms[:-1]) + " et " + noms[-1]
            notes = []
            for x in fs:
                src = dict(citation=x["citation"], texte=x["source"], url=x["url"])
                if src not in o["sources"]:
                    o["sources"].append(src)
                notes.append(f"[{o['sources'].index(src) + 1}]")
            o["faits"].insert(0, dict(r="Fondateurs", t=f"{liste} {''.join(dict.fromkeys(notes))}", n=len(noms)))
    # Dirigeants datés (scripts/dirigeants.py : Wikidata et listes validées des articles) : le curseur de
    # l'application dit qui dirige à la date survolée. Une fin manquante = début du mandat suivant de même rôle ;
    # « ? » = date inconnue de la source, jamais devinée (le curseur ne montre alors que l'année attestée).
    mandats = {}
    chemin_m = os.path.join(sortie, "dirigeants_dates.csv")
    if os.path.exists(chemin_m):
        with open(chemin_m, encoding="utf-8") as f:
            # les listes des articles d'abord : leur intitulé (« premier secrétaire ») vaut mieux que P488 « président »
            for r in sorted(csv.DictReader(f), key=lambda r: r["source"] == "wikidata"):
                # titre de section trop vague (« Dirigeants ») : l'intitulé est souvent dans la ligne elle-même
                r["role"] = r["role"].replace("Secrétaires-généraux", "Secrétaires généraux")
                role = r["role"].lower() if re.search(r"secrétaire|président|porte-parole", r["role"], re.I) \
                    else r["citation"].lower()
                role = next((n for m, n in [("premier secrétaire", "premier secrétaire"),
                                            ("secrétaire général", "secrétaire général"),
                                            ("secrétaires généraux", "secrétaire général"),
                                            ("secrétaire", "secrétaire national"), ("porte-parole", "porte-parole"),
                                            ("président", "président")] if m in role), "direction")
                deja = mandats.setdefault(r["id"], [])
                debut = int(r["debut"]) if r["debut"].isdigit() else None      # « ? » : début inconnu
                double = next((m for m in deja if m["nom"] == r["personne"] and m["debut"] == debut), None)
                if double and r["fin"].isdigit() and isinstance(double["fin"], int) and int(r["fin"]) > double["fin"]:
                    double["fin"] = int(r["fin"])   # intérim (1981-1981) et mandat (1981-1983) : le plus long
                if not double:
                    texte, url = ("Wikidata", f"https://www.wikidata.org/wiki/{r['id']}") if r["source"] == "wikidata" \
                        else R.lien_source(r["source"])
                    deja.append(dict(nom=r["personne"], role=role, debut=debut,
                                     fin=int(r["fin"]) if r["fin"].isdigit() else r["fin"] or None,
                                     source=texte, url=url))
    # Période découpée : les mandats finis avant le début du nœud passent au nœud d'avant
    for a, b in coupes:
        debut_b = org_de[b]["an_debut"]
        avant = [m for m in mandats.get(b, []) if isinstance(m["fin"], int) and m["debut"] is not None and m["fin"] <= debut_b
                 and m["debut"] < debut_b]
        if avant and a not in mandats:
            mandats[a] = avant
            mandats[b] = [m for m in mandats[b] if m not in avant]
    for o in sortie_orgs:
        # Mandats dans la vie de l'organisation : le PRRRS (1901-1972) partage l'article du Parti radical et
        # recevait ses présidents jusqu'en 2024 ; un parti disparu n'a plus de dirigeant « en fonction »
        fin_org = int(o["fin"]) if o["fin"] is not None else None       # o["fin"] : année (nombre)
        repere = lambda m: m["debut"] if m["debut"] is not None else m["fin"]     # début inconnu : sa fin
        ms = sorted((m for m in mandats.get(o["id"], []) if fin_org is None or repere(m) <= fin_org), key=repere)
        for avant, m in zip(ms, ms[1:]):
            if m["role"] == "direction" and avant["url"] == m["url"]:
                m["role"] = avant["role"]    # cellule « rowspan » : l'intitulé vaut pour les rangées suivantes
        for m in ms:
            if m["fin"] == "en cours":
                m["fin"] = None
            elif m["fin"] is None:
                m["fin"] = next((n["debut"] for n in ms if n["role"] == m["role"] and n["debut"] is not None
                                 and n["debut"] > m["debut"]), None)
            if fin_org is not None and (m["fin"] is None or (m["fin"] != "?" and m["fin"] > fin_org)):
                m["fin"] = fin_org
        o["mandats"] = ms
    # Infobox de l'article des organisations hors de l'arbre complet (scripts/infobox.py, data/sortie/
    # infobox_fiches.json) : affichée dans leur fiche seulement, sans rien changer à l'arbre (choix de
    # l'utilisateur, 29 novembre 2026). Les organisations de l'arbre ont déjà ces faits dans leurs rubriques.
    chemin_ib = os.path.join(sortie, "infobox_fiches.json")
    fiches_ib = json.load(open(chemin_ib, encoding="utf-8")) if os.path.exists(chemin_ib) else {}
    ids_app = {o["id"] for o in sortie_orgs}
    for o in sortie_orgs:
        ib = fiches_ib.get(o["id"])
        if o["dans_arbre"] or not ib:
            continue
        champs = {}
        for v in ib["valeurs"]:
            cibles = [c["id"] for c in v["cibles"] if c["id"] in ids_app and c["id"] != o["id"]]
            champs.setdefault(v["champ"], []).append(dict(texte=v["texte"], ids=cibles,
                                                          wikidata=v.get("source") == "wikidata"))
        sources = []
        if any(v.get("source", "article") == "article" for v in ib["valeurs"]):
            texte, url = R.lien_source(f"fr:{ib['titre']}")
            sources.append(dict(texte=texte, url=url))
        if any(v.get("source") == "wikidata" for v in ib["valeurs"]):
            # « {{Infobox Organisation2}} » sans paramètre : l'infobox de l'article affiche ces données
            sources.append(dict(texte="Wikidata, affichée par l'infobox de l'article",
                                url=f"https://www.wikidata.org/wiki/{o['id']}"))
        o["infobox"] = dict(champs=[dict(champ=k, valeurs=vs) for k, vs in champs.items()], sources=sources)
    debut_de = {o["id"]: o["debut"] for o in sortie_orgs}
    sortie_liens = []
    for l in liens:
        texte, url = R.lien_source(l.get("source_cit", ""))
        sortie_liens.append(dict(
            a=l["a"], b=l["b"], rel=l["rel"], t=an(l["t"]), nom=R.STYLE_LIEN.get(l["rel"], {}).get("nom", l["rel"]),
            preuve=l["preuve"], citation=R.lisible(l["citation"]), source=texte, url=url,
            # qui mène la scission : les fondateurs de l'organisation qui en naît, fondée l'année de l'événement ;
            # pas les fusions (les fondateurs de L'Après n'ont pas mené l'entrée de GDS ou d'Ensemble !)
            dirigeants=[x["nom"] for x in fondateurs.get(l["b"], [])]
            if l["rel"] in ("scission", "refondation") and l["t"] is not None
            and abs((debut_de.get(l["b"]) or 0) - l["t"]) <= 1 else []))
    branches_app(sortie_orgs, sortie_liens, ecartees)
    fins_adhesions(sortie_orgs, sortie_liens)
    sortie_inter = []
    for i, d in sorted(inter.items(), key=lambda kv: (kv[1]["debut"] or "9999", kv[1]["nom"])):
        membres = []
        for q, o in orgs.items():
            for a in o["affil"]:
                if a["international_id"] == i:
                    membres.append(dict(id=q, debut=a.get("start") or None,
                                        fin=None if a.get("end") in ("", "toujours membre") else a.get("end"),
                                        dates_connues=a.get("date_certainty") == "known"))
        sortie_inter.append(dict(id=i, nom=d["nom"], sigle=re.sub(r"\s*\(\d{4}\)$", "", d["sigle"] or ""),
                                 courant=courants.get(i, (None, None))[0], couleur_courant=courants.get(i, (None, None))[1],
                                 debut=d["debut"] or None, fin=d["fin"] or None, couleur=d["couleur"],
                                 predecesseurs=d["pred"], membres=membres))
    # Filiations entre Internationales, avec leur citation (scénario « Internationale » de l'application) :
    # prédécesseurs et scissions (internationales.csv), filles (internationales_filles.csv)
    filiations_inter, vues = [], set()
    dirigeants_inter = {}            # dessin de WikiRouge (scripts/wikirouge.py) : affichage seulement, attribué
    chemin_d = os.path.join(sortie, "wikirouge_dirigeants.csv")
    if os.path.exists(chemin_d):
        with open(chemin_d, encoding="utf-8") as f:
            dirigeants_inter = {(r["parente"], r["fille"]): [x.strip() for x in r["dirigeants"].split(",") if x.strip()]
                                for r in csv.DictReader(f)}

    def filiation(a, b, rel, citation, source):
        if a in inter and b in inter and (a, b) not in vues and a != b:
            vues.add((a, b))
            texte, url = R.lien_source(source)
            filiations_inter.append(dict(a=a, b=b, rel=rel or "filiation", dirigeants=dirigeants_inter.get((a, b), []),
                                         t=an(R.t_de(inter[b]["debut"])) if
                                         str(inter[b]["debut"]).isdigit() else None,
                                         citation=R.lisible(citation or ""), source=texte, url=url))
    with open(os.path.join(sortie, "internationales.csv"), encoding="utf-8") as f:
        for r in csv.DictReader(f):
            for p in filter(None, r["predecessor_id"].split(" | ")):
                filiation(p, r["id"], r["succession_type"], r["succession_citation"], r["succession_source"])
            for p in filter(None, r.get("scissions_de", "").split(" | ")):
                filiation(p, r["id"], "scission", r["succession_citation"], r["succession_source"])
    with open(os.path.join(sortie, "internationales_filles.csv"), encoding="utf-8") as f:
        for r in csv.DictReader(f):
            filiation(r["parente"], r["fille"], r["relation"], r["citation"], r["source"])
    # Entrisme validé à la main (data/manuel/entrisme.csv, scripts/entrisme.py, decision = oui). Pas de trait dans
    # la frise (demande de l'utilisateur, 24 novembre 2026 : passages de militants et entrisme retirés pour
    # simplifier) : une liste à part pour le scénario « Entrisme », et une phrase dans la fiche des deux organisations
    par_id = {o["id"]: o for o in sortie_orgs}
    chemin_e = os.path.join(RACINE, "data", "manuel", "entrisme.csv")
    entrismes = []
    if os.path.exists(chemin_e):
        with open(chemin_e, encoding="utf-8") as f:
            for r in csv.DictReader(f):
                e, h = r["entriste_id"], r["hote_id"]
                if r.get("decision", "").strip().lower() != "oui" or e not in par_id or h not in par_id:
                    continue
                src = r["source"].strip()
                texte, url = (re.sub(r"^https?://(www\.)?([^/]+).*$", r"\2", src), src) if src.startswith("http") \
                    else R.lien_source(src)
                debut = int(r["annee"]) if r.get("annee", "").strip().isdigit() else None
                fin = int(r["fin"]) if r.get("fin", "").strip().isdigit() else None
                nature = (r.get("nature") or "entrisme").strip()
                # phrase coupée au milieu d'un lien ou d'un modèle (« e]] organise », « m:20000}} ») : on retire
                # le morceau tronqué, à l'affichage seulement (data/manuel garde la citation entière)
                citation = re.sub(r"^[^\s\[\]{}]*(?:\]\]|\}\})\s*", "… ", r["citation"])
                citation = R.lisible(re.sub(r"\s*(?:\[\[|\{\{)[^\]}]*$", " …", citation))   # et à la fin (« menée par [[ »)
                entrismes.append(dict(entriste=e, hote=h, debut=debut, fin=fin, nature=nature, citation=citation,
                                      source=texte, url=url))
                per = (f" de {debut} à {fin}" if debut and fin else f" depuis {debut}" if debut and nature == "soutien"
                       else f" ({debut})" if debut else "")
                if nature == "soutien":
                    faits = ((e, "Soutient", f"{{{{org:{h}}}}}{per}, sans y entrer"),
                             (h, "Soutenue par", f"{{{{org:{e}}}}}{per}"))
                else:
                    faits = ((e, "Entrisme dans", f"{{{{org:{h}}}}}{per}"), (h, "Entrisme de", f"{{{{org:{e}}}}}{per}"))
                for q, rubrique, texte_f in faits:
                    o = par_id[q]
                    o["sources"].append(dict(citation=citation, texte=texte, url=url))
                    o["faits"].append(dict(r=rubrique, t=f"{texte_f} [{len(o['sources'])}]", n=1))
    styles = {k: dict(nom=v["nom"], couleur=v["couleur"], tirets=v.get("dash") or None, epaisseur=v["w"])
              for k, v in R.STYLE_LIEN.items()}
    arbre_inter = arbre_internationales(sortie_inter, filiations_inter, {o["id"] for o in sortie_orgs}, sortie)
    donnees = dict(
        genere_le=R.datetime.date.today().isoformat(), aujourdhui=round(T_AUJ, 3),
        licence="Citations de Wikipédia (CC BY-SA 4.0, chaque citation renvoie à son article) et Wikidata (CC0)",
        familles=familles, styles_liens=styles,
        organisations=sortie_orgs, liens=sortie_liens, internationales=sortie_inter, entrismes=entrismes,
        filiations_inter=filiations_inter, arbre_internationales=arbre_inter,
        # citées dans une fiche mais hors du périmètre de l'application : leur sigle seulement
        autres_noms=ecartees)
    os.makedirs(os.path.dirname(SORTIE), exist_ok=True)
    with open(SORTIE, "w", encoding="utf-8") as f:
        json.dump(donnees, f, ensure_ascii=False, separators=(",", ":"))
    n_arbre = sum(o["dans_arbre"] for o in sortie_orgs)
    print(f"{len(ecartees)} écartées (hors périmètre, famille indéterminée, périmètre douteux) ; "
          f"{len(rattachees)} rattachées par un lien de lignée : "
          + ", ".join(sorted(orgs[q]["etiquette"] or orgs[q]["label"] for q in rattachees)))
    print(f"{len(sortie_orgs)} organisations ({n_arbre} dans l'arbre principal, {len(sortie_orgs) - n_arbre} hors), "
          f"{len(sortie_liens)} liens, {len(entrismes)} entrismes ou soutiens validés, {len(sortie_inter)} Internationales -> {os.path.relpath(SORTIE, RACINE)} "
          f"({os.path.getsize(SORTIE) // 1024} Ko)")


if __name__ == "__main__":
    main()
