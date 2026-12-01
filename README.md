# GeneaGauche

Arbre généa-phylo-génétique des organisations de gauche en France : filiations, scissions,
fusions, appartenance aux Internationales, et (à venir) passages de militants d'une
organisation à l'autre.

[![Généalogie des organisations de gauche en France](arbre.svg)](arbre.svg)

Cliquer sur l'image pour l'ouvrir en grand. Version interactive (zoom, recherche, parenté au
survol, repli des familles, clé des Internationales) : [`arbres/arbre.html`](arbres/arbre.html), à télécharger
et ouvrir dans un navigateur. Une version par famille, pour l'impression : [`arbres/`](arbres/).

## Site en ligne

Adresse : **https://srcchi.github.io/GeneaGauche/**

Le site (GitHub Pages) publie la page d'accueil `site/index.html` et les arbres de `arbres/`, tels qu'ils ont été
produits et committés : `.github/workflows/pages.yml` les assemble et les publie à chaque push qui touche `site/` ou
`arbres/`. Rien n'est recalculé en ligne : pour mettre le site à jour, relancer la chaîne, committer, pousser.
Dans l'arbre interactif, chaque organisation a une fiche rédigée (survol, clic pour l'épingler) : des phrases
construites seulement à partir des données sourcées (origine, descendance, noms successifs, Internationales, médias),
chaque phrase renvoyant par un numéro à la citation et à son article ; un nom d'organisation cité mène à sa barre.
Les retours passent par les *issues* GitHub, avec le formulaire `.github/ISSUE_TEMPLATE/erreur.yml`.
Licence des données : citations de Wikipédia sous CC BY-SA 4.0 (chaque citation renvoie à son article), Wikidata
sous CC0.

## Où trouver quoi

| Dossier | Contenu |
|---|---|
| [`arbres/`](arbres/) | tous les arbres : complet, par famille, version interactive, vue des Internationales |
| [`data/`](data/) | données : brutes (racine), `manuel/` (à remplir à la main), `sortie/` (tables produites), `ancien/` |
| [`scripts/`](scripts/) | la chaîne de traitement (Python) |

## Chaîne de traitement

Dépendances : `pip install -r requirements.txt` (requests et mwparserfromhell pour la collecte, cairosvg pour
l'affiche PDF, networkx facultatif). Les étapes 3 à 5 n'utilisent que Python et les caches (aucun réseau).
Polices de l'affiche (licence libre OFL, fichier OFL.txt à côté de chaque famille) : `fonts/` (Fraunces,
Barlow Condensed, IBM Plex Mono), téléchargées depuis le dépôt github.com/google/fonts.

| Étape | Script | Source | Produit |
|---|---|---|---|
| 1 | `scripts/arbre.py` | Wikidata (SPARQL) | `data/noeuds.csv`, `data/aretes.csv` |
| 2 | `scripts/infobox.py` | Infobox de Wikipédia FR (pages des catégories ; et, pour la fiche seulement, les pages des organisations que l'application montre et des voisines directes de l'arbre) | `data/wp_noeuds.csv`, `data/wp_aretes.csv`, `data/wp_valeurs_sans_lien.csv` (catégories seulement : l'arbre n'en dépend pas) ; `data/sortie/infobox_fiches.json` : champs de l'infobox des organisations montrées (prédécesseur, successeur, scissions, affiliations, idéologie, positionnement, fondateurs, direction, publication), affichés dans la fiche des organisations hors de l'arbre complet (pour une page « {{Infobox Organisation2}} » sans paramètre, qui affiche Wikidata : les propriétés de Wikidata, cache `data/sortie/cache_wikidata_fiches.json`) ; leurs textes ont leur propre cache (`data/sortie/cache_infobox_fiches.json`, `cache_resolution_fiches.json`), car `data/cache_wikitext.json` sert de preuve au nettoyage |
| 3 | `scripts/enrichissement.py` | Textes Wikipédia, pages liées, Wikidata | `data/manuel/actifs.csv`, `data/sortie/liens_candidats.csv`, `liste_recherche.csv` |
| 3b | `scripts/tableaux.py` | Tableaux des membres des Internationales (articles en et fr) | `data/sortie/affiliations_tableaux.csv` : années d'adhésion des organisations françaises, avec la ligne du tableau en citation |
| 3c | `scripts/medias.py` | Wikidata (organe, éditeur, propriétaire…), infobox (journaux, presse, organe…), pages liées aux organisations dessinées | `data/sortie/medias.csv` : journaux, revues, télévisions, émissions, médias en ligne, radios, avec leur preuve ; `data/manuel/medias.csv` : médias « proches » à décider (`decision = oui`) |
| 3e | `scripts/entrisme.py` | Textes en cache des organisations, articles « Entrisme », « Trotskisme en France », « Courant lambertiste » | `data/manuel/entrisme.csv` : candidats à l'entrisme (phrase citée, sens deviné ou à préciser), à valider (`decision = oui`) ; les lignes validées alimentent le scénario « Entrisme » de l'application et les fiches |
| 3f | `scripts/sites.py` (`--statut`) | Sites officiels (Wikidata P856), robots.txt respecté, 3 pages au plus par site, cache local non publié | `data/manuel/sites_a_valider.csv` : année de fondation et dernière activité ; validées (`decision = oui`), une fondation comble un manque (sans remplacer une source indépendante), une activité récente rend l'organisation active, une activité ancienne donne une fin approchée |
| 3g | `scripts/fondations_texte.py` | Texte en cache des articles Wikipédia | `data/manuel/fondations_a_valider.csv` : année de fondation des organisations qui n'en ont pas, avec la phrase citée |
| 3h | `scripts/wikirouge.py` | Dessin « Arbre QI FR 2025.dot » de wikirouge.net (CC0, robots.txt respecté, téléchargé une fois : `data/sortie/wikirouge_arbre_qi.dot`) | `data/manuel/internationales_a_valider.csv` : Internationales du dessin, avec nom complet, année, origine, dirigeants, courant, sections (dont françaises) et présence dans nos données ; `data/sortie/wikirouge_courants.csv` : courant (trotskysme) des Internationales et organisations du dessin, pour les couleurs par courant de l'application ; `data/sortie/wikirouge_dirigeants.csv` : dirigeants écrits sur les flèches entre Internationales ; `data/sortie/wikirouge_arbre.json` : les Internationales du dessin (année, explicite ou lue sur l'axe, Internationale d'origine, dirigeants, courant, sections françaises) et ses encadrés d'histoire, pour le scénario « L'arbre des Internationales » (`#internationales`) de l'application, où ils complètent nos Internationales citées, en style distinct et attribués |
| 3i | `scripts/dirigeants.py` | Wikidata, propriété « fondateur » (P112), téléchargée une fois (`data/sortie/cache_fondateurs.json`) ; phrases « fondé par [[X]] » de l'introduction des articles en cache | `data/manuel/fondateurs_a_valider.csv` (phrases à valider, colonne `decision`) ; `data/sortie/fondateurs.csv` : fondateurs de 79 organisations. L'export les met dans la fiche (« Fondée par … ») et sur les scissions, fusions et refondations dont l'organisation naît l'année de l'événement (à un an près) ; l'application écrit les noms sur les scissions et refondations des vues Comparaison et Internationale quand la place le permet (pas sur la frise d'une organisation, trop chargée), et toujours dans le survol. Dirigeants datés : Wikidata (président P488, secrétaire général P3975, avec dates de début et de fin) et listes des articles (sections « Présidents », « Secrétaires généraux »…, articles dédiés « Premier secrétaire du Parti socialiste » et « Secrétaire national des Écologistes ») à valider dans `data/manuel/dirigeants_a_valider.csv` ; Une date que la source ne donne pas s'écrit « ? » (le curseur ne montre alors que l'année attestée). `data/sortie/dirigeants_dates.csv`. Dans l'application, un curseur sur la barre survolée dit qui dirige à cette date, et la fiche liste les dirigeants avec leur source |
| 4 | `scripts/nettoyage.py` | Sources + fichiers de `data/manuel/` + caches | `data/sortie/*.csv` (dont `elagues.csv`), `criteres.md`, `resume.md`, `data/manuel/types.csv` |
| 5 | `scripts/rendu.py` | Sortie de `nettoyage.py` | `arbre.svg` (racine), et dans `arbres/` : `arbre.svg`, `arbre.html`, `arbre_<famille>.svg`, `arbre_apercu.svg`, `vue_internationales.svg/.html` |
| 6 | `scripts/verifier.py` | Les SVG produits et les CSV | rapport complet (R1 à R8, croisements, étiquettes en double, citations introuvables…) ; échoue si un compteur n'est pas à zéro ; contrôle « groupes parlementaires » ; liste des changements de l'arbre depuis le dernier commit (organisations, liens, types), à confirmer avant de committer |
| 7 | `scripts/export.py` | Sortie de `nettoyage.py`, fiches de `rendu.py` | `app/public/graphe.json` : le graphe complet pour l'application (organisations hors de l'arbre principal comprises, liens cités, Internationales, fiches) |

`scripts/preuves.py` (utilisé par les étapes 3 à 6) : chaque lien, affiliation ou succession d'Internationales
s'appuie sur une citation mot pour mot du wikitexte en cache (règle R8), revérifiée par `verifier.py`.
Fichiers de contrôle dans `data/sortie/` : `liens_sans_preuve.csv`, `affiliations_sans_preuve.csv`,
`anomalies.csv`, `a_dater.csv`, `elagage_rejets.csv`, `elagues.csv`, `liste_recherche.csv`, `actifs_a_revoir.csv`.
`elagage_rejets.csv` est le journal exhaustif : une ligne par candidat des sources brutes (Wikidata,
Wikipédia, nœuds manuels) non dessiné (`id, label, actif, famille_si_connue, raison, lien_manquant, source`).
`couverture.csv` dit, pour chaque incontournable et pour Place publique, s'il a été collecté et pourquoi il
est dessiné ou non ; `branches_eteintes.csv` liste les incontournables dessinés sans descendance active.

```bash
python scripts/arbre.py && python scripts/infobox.py    # retéléchargement (rare)
python scripts/enrichissement.py                        # liens candidats à valider (réseau, mis en cache)
python scripts/tableaux.py                              # adhésions lues dans les tableaux des Internationales (réseau, mis en cache)
python scripts/medias.py                                # médias des organisations (réseau, mis en cache ; --sans-proches : sans la recherche des médias proches)
python scripts/proximites.py                            # 3d : proximités (courants internes, alliances) pour le placement
python scripts/entrisme.py                              # 3e : candidats d'entrisme (data/manuel/entrisme.csv)
python scripts/sites.py --statut                        # 3f : sites officiels (robots.txt respecté, cache local)
python scripts/fondations_texte.py                      # 3g : années de fondation lues dans le texte
python scripts/wikirouge.py                             # 3h : dessin de WikiRouge (courants, arbre des Internationales)
python scripts/dirigeants.py                            # 3i : fondateurs et dirigeants datés (après chaque validation)
python scripts/nettoyage.py && python scripts/rendu.py && python scripts/verifier.py
python scripts/arbre_affiche.py                          # affiche A0 portrait : arbres/affiche.svg et affiche.pdf (Windows : depuis l'environnement conda « stats » activé, qui fournit cairo et cairosvg)
python scripts/export.py                                # données de l'application : app/public/graphe.json
```

### Application (`app/`, React)

Arbre complet (`app/#arbre`, `app/#arbre/Q…`, bouton principal de l'accueil) : le dessin de `scripts/rendu.py`
(`app/public/arbre.svg`, même placement et même charte que l'affiche, validé par `verifier.py`), rendu
interactif par `app/src/Arbre.jsx` : zoom à la molette et aux boutons, déplacement en glissant, lignée surlignée
au survol, fiche dans le panneau de droite au clic, recherche qui choisit l'organisation sur place, filtre par
famille. Les phrases de renvoi du dessin (« issu de … ») y sont masquées : à leur place, un message court contre les
deux barres, à la date de l'événement (« → PS », « UGCS → »), et le trait au survol (`renvoisArbre`). Un clic dans le
vide rétablit tout. La page statique `arbres/arbre.html` reste publiée en secours (lien dans le panneau) ; elle et
l'affiche gardent les phrases.

Une organisation choisie (recherche par nom ou sigle) : sa généalogie sur une frise datée, ancêtres et
descendants de proche en proche, y compris les petites organisations absentes de l'arbre complet (bord en
tirets), et sa fiche rédigée avec ses sources. Adresse partageable : `app/#Q170972` (`+secondaires` pour les
adhésions et filiations). Les membres de l'organisation choisie sont toujours montrés, avec leur histoire. Hors de l'arbre principal, l'application garde les
organisations écartées pour la lisibilité (isolées, sans descendance active, fin à dater), pas celles jugées
hors périmètre, de famille indéterminée ou au périmètre douteux. Une organisation de famille indéterminée revient
quand un lien de lignée cité la relie à une organisation retenue (Les Nouveaux Démocrates, POP, UCRG), en gris.
La généalogie suit le temps : on ne remonte que par des événements antérieurs à celui par lequel on arrive.
Une absorption montre l'organisation voisine sans transmettre son histoire (sauf si elle est aussi
atteinte autrement) ; la comparaison de deux organisations, elle, suit tout.

Au-delà de 15 organisations, la frise est découpée en couloirs (`couloirs`) : un par branche directe, un pour ce que
plusieurs branches partagent, un pour l'organisation choisie. Un lien entre couloirs est tracé s'il ne traverse aucune
autre case ; sinon, un message à chaque bout et le trait au survol. Un renommage entre descendants reste dans un
couloir. Quitter une case pour le vide (ou y cliquer) efface le survol, dans les frises comme dans les scénarios.

Accueil de l'application : des parcours guidés (une organisation et ses réglages), la comparaison de deux
organisations (`app/#comparer/Q…/Q…` : leurs ancêtres communs les plus proches et les chemins qui y mènent,
d'abord par la lignée principale, puis en comptant les absorptions, puis les passages de militants, les
composantes et l'entrisme validé), et les organisations actives par famille. Les passages de militants et l'entrisme ne sont jamais dessinés dans
les frises : l'entrisme a son propre scénario (`app/#entrisme`), vers quels partis et à quels moments, à partir
des lignes validées de `data/manuel/entrisme.csv` (colonnes `annee`, `fin`, `nature` : entrisme ou soutien). Scénario « Internationale » (`app/#internationale/Q…`) : la frise des Internationales (filiations citées
de `internationales.csv` et `internationales_filles.csv`) et les sections françaises de celle choisie.

Node.js (portable, `%LOCALAPPDATA%\Programs\nodejs`) : `cd app`, `npm install` une fois, puis `npm run dev`
(serveur local), `npm test` (généalogie et mise en page, sur les vraies données) ou `npm run build`.
`npm run test:clics` (après `npm run build`) : tests de clics dans Chrome, piloté par puppeteer-core (aucun
navigateur téléchargé ; variable `CHROME` pour un autre chemin) : application, arbre interactif et page d'accueil. En ligne,
le workflow Pages construit l'application et la publie sous `https://srcchi.github.io/GeneaGauche/app/`.
Code de l'application (`app/src/`) : `App.jsx` (adresses et routage), un fichier par vue (`Accueil.jsx`, `Frise.jsx`,
`Fiche.jsx`, `Comparaison.jsx`, `Internationales.jsx`, `Entrisme.jsx`, `Recherche.jsx`), `communs.js` et `genealogie.js`
(généalogie et mises en page, testées par `npm test`) ; `tests/navigateur.mjs` lance Chrome pour les clics et les captures.

### Fichiers à remplir à la main (`data/manuel/`, jamais écrasés)

| Fichier | Rôle |
|---|---|
| `actifs.csv` | `valide = oui` / `non` : organisations qui existent aujourd'hui |
| `types.csv` | type de chaque organisation (parti, coalition, satellite…) |
| `aretes_manuelles.csv` | liens ajoutés à la main, source obligatoire ; type `composante` (membre de) ou `supprimer` (retire un lien automatique erroné) |
| `noeuds_manuels.csv` | dates, nom ou courants corrigés (ou organisation ajoutée), source et citation obligatoires |
| `origines.csv` | origines historiques dessinées même sans descendance active (ex. la Première Internationale), raison et source obligatoires |
| `affiliations_dates.csv` | dates d'adhésion aux Internationales, source obligatoire |
| `sigles.csv` | sigle et nom court affichés dans les étiquettes |

Et dans `data/sortie/liens_candidats.csv`, `decision = oui` sur les liens proposés à garder. Pour commencer : `data/sortie/liens_candidats_a_lire.csv`, un extrait court (confiance élevée, organisation dessinée, lien pas encore tracé) ; la colonne `ligne` donne la ligne à modifier dans le grand fichier.
L'arbre ne montre que les organisations en lignée directe d'une organisation active (règle R5),
sauf les origines historiques listées dans `data/manuel/origines.csv` et les incontournables
(`data/manuel/incontournables.csv`), dessinés au besoin en « branche éteinte » avec leurs seuls liens documentés.

`data/sortie/criteres.md` explique comment chaque organisation est rangée (graphe, étrangère,
Internationale, exclue) et dans quelle famille ; `data/sortie/resume.md` donne les chiffres.
`data/sortie/anomalies.csv` liste les liens non dessinés parce que leurs dates contredisent le sens
du temps, avec une cause probable : c'est la liste des corrections à faire.

**`data/manuel/sigles.csv`** : sigle et nom court affichés sur chaque barre. À compléter à la main ;
`nettoyage.py` y ajoute les nouvelles organisations sans jamais modifier les lignes existantes.

### Vider les caches

- `infobox.py --refresh`, `fusion.py --refresh` : vident leurs caches et retéléchargent tout.
  `scripts/fusion.py` reste dans la chaîne : `nettoyage.py` s'en sert. (L'ancienne version Graphviz,
  `scripts/ancien/arbre_orgs.py`, a été retirée ; elle reste dans l'historique git.)

## Caches

Les fichiers `data/cache_*.json` gardent les données brutes téléchargées. Les CSV sont
recalculés entièrement à chaque exécution à partir de ces caches : on peut modifier le code
d'analyse et relancer en quelques secondes, sans réseau.

## Corrections manuelles

Les CSV produits par les scripts sont **écrasés** à chaque exécution : ne pas les modifier à la main.
Les corrections vont dans deux fichiers, relus à chaque exécution de `nettoyage.py` (et de `fusion.py`) :

**`data/corrections_noeuds.csv`** : `id,action,label,fondation,dissolution,courants,journaux`

- `id` : identifiant Wikidata (`Q...`) ou identifiant libre (`fr:Mon organisation`) pour une
  organisation absente de Wikidata.
- `action` : `inclure`, `exclure`, `vivant` (existe encore) ou `disparu`.
- Les autres colonnes, si remplies, remplacent les données des sources.
  Plusieurs courants ou journaux se séparent par `|`.

**`data/corrections_aretes.csv`** : `ancetre,descendant,type,action`

- `type` : `filiation`, `scission`, `passage` (militants passés d'une organisation à l'autre,
  ex. entrisme) ou `appartenance` (membre d'une Internationale).
- `action` : vide pour ajouter le lien, `supprimer` pour retirer un lien erroné.

**`data/manuel/fins_adhesions.csv`** : année où un membre cesse de l'être (`membre,organisation,fin,source,note`), reportée
par `export.py` dans les deux fiches de l'application.

**`data/manuel/branches_app.csv`** : organisations hors périmètre montrées dans l'application, dans la frise de leur
organisation mère et dans la leur seulement (ex. République souveraine, scission de LFI), jamais dans l'arbre complet.
Lu par `export.py`, qui vérifie la citation du lien dans le texte en cache.
Avec `famille` = `mère`, l'organisation est de la famille de sa mère et suivie dans toute la généalogie (ex. l'OCF, issue
du PRCF) ; sa source peut être une page web, relue à la main (colonne `note`).

## Lecture de l'arbre

- Le temps va de gauche à droite, à l'échelle (13 px par an) ; une barre par organisation, de sa
  fondation à sa fin exactes. Une fin en dégradé : l'organisation existe toujours. Une barre
  récente trop courte pour son étiquette la porte après aujourd'hui (ex. NPA-A, L'Après).
- Composante (membre de, sans fusion) : trait gris foncé vertical entre les deux barres, un point
  à chaque bout (ex. PG et LFI). Les coalitions (Front de gauche, NUPES…) ne sont pas dessinées.
- Voies horizontales par famille : socialistes, radicaux, écologistes, communistes, trotskystes,
  maoïstes, anarchistes et libertaires, outre-mer, non classés, puis organisations étrangères
  et dates inconnues (hors échelle, hachurées).
- Couleur = courant (une teinte par famille, la clarté pour les sous-courants) ; un parti
  d'outre-mer est dans la voie outre-mer mais garde la couleur de son courant.
- Liens, toujours vers la droite : trait plein (renommage, filiation, fusion, avec une barre de
  réunion), tirets rouges avec une fourche au départ (scission), pointillés bleus (passage de
  militants). Un chevron sur une barre : renommage sur la même rangée. Un lien trop long (plus de
  40 ans ou de 2 voies) devient un renvoi écrit : « → NPA » d'un côté, « issu de : LCR » de l'autre.
- Exceptions voulues (`data/manuel/origines.csv`) : la Première Internationale (AIT) et sa branche
  anti-autoritaire, dessinées en bandeaux (le style des bandes d'affiliation), et trois Internationales
  dessinées en bandeau avant la naissance de leur section française, sur la rangée de celle-ci : la
  bande de la section prolonge le bandeau (IO 1889, puis SFIO 1905 à 1914 ; IC 1919, puis PC-SFIC
  1921 à 1943 ; AIT de 1922, puis CNT).
- Les autres Internationales ne sont pas des organisations de l'arbre : une bande fine sous la barre du
  parti membre (hachurée : dates exactes inconnues) et un badge avec le sigle. Des adhésions
  successives partagent une ligne (SFIO : IO, puis UPSAI, puis IOS, puis IS). Voir la clé sous la
  frise, puis l'index des sigles des organisations.
- Adhésions : citées par l'article de l'organisation, ou par le tableau des membres de
  l'Internationale (ex. en:Second International : POF, FTSF, CRC 1889 à 1902, POSR 1890 à 1902,
  PSF et PSdF 1902 à 1905) ; les années du tableau priment, sauf dates saisies à la main.
- Noms successifs d'une même organisation (champ « fondation » de l'infobox : « 1920 (SFIC),
  1921 (PC-SFIC), 1943 (PCF) ») : un trait blanc à chaque date et le nouveau nom dans la barre.
