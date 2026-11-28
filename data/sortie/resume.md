# Phase 1 : résumé du nettoyage

## Nœuds
| | Nombre |
|---|---|
| Wikidata (noeuds.csv) | 1025 |
| Wikipédia (wp_noeuds.csv) | 524 |
| Après fusion par identifiant (+ corrections) | 1383 |
| **Graphe : organisations de gauche françaises datées** (organisations.csv) | **405** |
| Graphe, sans date de fondation (sans_date.csv) | 42 |
| Internationales et fédérations européennes gardées (internationales.csv) | 48 |
| Exclues (perimetre_exclu.csv) | 816 |
| dont étrangères en voie externe | 9 |

Raisons d'exclusion : ni positionnement de gauche ni courant reconnu (384), hors de France (181), pas une organisation politique (institution, organisme intergouvernemental, groupe parlementaire) (41), Internationale sans membre dans le graphe (29), porte politique : entité territoriale administrative, région historique, zone géographique, État historique (27), porte politique : organisation à but non lucratif, sans type politique (25), pas une organisation politique (journal, librairie, think tank...) (24), positionnement : extrême droite (12), porte politique : organisation intergouvernementale (11), idéologie hors périmètre : fascis (8), positionnement : centrisme (8), porte politique : entité territoriale administrative, zone géographique (7), positionnement : droite (7), porte politique : syndicat (6), positionnement : centre droit (6), porte politique : personne (4), positionnement : centrisme centre droit (4), idéologie hors périmètre : monarchi (3), idéologie hors périmètre : royalis (3), idéologie hors périmètre : anti-indépendantis (2), idéologie hors périmètre : social-national (2), positionnement : centre droit centrisme (2), positionnement : centre gauche centre droit centrisme (2), positionnement : droite centre droit (2), hors périmètre (centre) : centre gauche à centre (1), hors périmètre (centre) : centre gauche à centre (article de l'UDE) (1), idéologie hors périmètre : Algérie française (1), idéologie hors périmètre : Anti-indépendantis (1), idéologie hors périmètre : national-socialis (1), idéologie hors périmètre : orléanis (1), porte politique : base de données (1), porte politique : entité territoriale administrative, organisation intergouvernementale, zone géographique (1), porte politique : entité territoriale administrative, pays, zone géographique (1), porte politique : entité territoriale administrative, région historique, zone géographique (1), porte politique : organisation internationale, organisation à but non lucratif, sans type politique (1), porte politique : zone géographique (1), positionnement : centre gauche centre droit (1), positionnement : centrisme Centrisme politique en France | centre gauche | centre droit (1), positionnement : droite extrême droite extrême droite politique (1), positionnement : extrême droite anticommunisme national-conservatisme opposition à l'immigration euroscepticisme populisme de droite ultranationalisme (1).

Familles : socialistes (105), radicaux (10), écologistes (27), communistes (45), trotskystes (48), maoïstes (39), anarchistes et libertaires (40), à classer (90).

Périmètre discutable, gardé mais signalé (colonne perimetre_douteux), à trancher à la main :
- aucun courant reconnu (45) : 2022 ou jamais, Allons enfants, Association des écrivains et artistes révolutionnaires, Bloc révolutionnaire insurrectionnel et féministe, Camarades, Cap sur l'avenir, Catalan Workers' Left, Club des jacobins, Collectif Golem, Conseil pour le maintien des occupations, Coordination des sans-abris, Coordination nationale de la gauche républicaine, Dynamik unitaire Sud, Fièr-e-s et révolutionnaires, Front national ouvrier paysan, Front révolutionnaire national, Front universitaire antifasciste, Fédération pour une gauche alternative, Gauche révolutionnaire (1935-1938), Indulgents, Jeune Garde antifasciste, Juives et Juifs révolutionnaires, La France Républicaine et Solidaire, La Gauche moderne, Le Discord insoumis, Les Nouveaux Démocrates, Ligue de la Jeune République, Mouvement de la gauche progressiste, Mouvement du 11 mai, Mouvement jeune révolution, National Union of North African Muslims, Nouvel élan pour Mayotte, Nouvelle force de Guyane, Parti frontiste, Parti ouvrier et paysan, Parti ouvrier et paysan français, Rassemblement des gauches républicaines, Rassemblement démocratique océanien, Société des républicaines révolutionnaires, Union des clubs pour le renouveau de la gauche, Union des démocrates musulmans français, Union progressiste, Unir et Construire dans le Renouveau, À gauche en Guyane, Éducation Démocratie Dignité
- régionaliste sans courant de gauche reconnu : à vérifier (43) : A Cuncolta Naziunalista, Action régionaliste corse, Alliance nationaliste corse, Anaram Au Patac, Armée révolutionnaire bretonne, Breizh Europa, Core in Fronte, Corsica Libera, Corsica Nazione, Femu a Corsica, Forces démocratiques de Guyane, Front uni de libération kanak, Fédération des comités de coordination indépendantistes, Groupe régionaliste breton, Here ai’a, Mouvement Franche-Comté, Mouvement des jeunes bretons, Mouvement indépendantiste martiniquais, Mouvement normand, Nissa Rebela, Occitanie País Nòstre, Parti autonomiste breton, Parti d'action corse, Parti lorrain, Parti national breton, Parti national breton, Parti occitan, Parti régionaliste martiniquais, Parti travailliste, Partitu di a Nazione Corsa, Prouvènço Nacioun, Péyi-A, Rassemblement du peuple franc-comtois, Rassemblement démocratique martiniquais, Régions et peuples solidaires, Sabaudia-MRS, Strollad ar Vro, Union du peuple alsacien, Union du peuple corse, Union du peuple guyanais, Union pour un destin calédonien, Union régionaliste bretonne, conseil exécutif de Corse
- plusieurs pays dans Wikidata (10) : Batasuna, Endavant, Eusko Alkartasuna, Fédération anarchiste (francophone), Movement for Defence of the Land, Paolistes, Poble Lliure, Post-Soviet Left, Sortu, Union nationale espagnole
- radicaux : gauche ou centre ? (2) : Parti radical (France), Parti républicain, radical et radical-socialiste

## Arêtes
| Étape | Nombre |
|---|---|
| Wikidata (aretes.csv) | 579 |
| Wikipédia (wp_aretes.csv) | 520 |
| Boucles (une organisation vers elle-même) retirées | 0 |
| Après fusion par (ancêtre, descendant) | 981 |
| Corrections manuelles : ajouts / suppressions | 7 / 0 |
| Paires réciproques fusionnées (aretes_reciproques.csv) | 13 |
| Après fusion des réciproques | 1072, dont 714 de lignée |
| Hors périmètre : une extrémité exclue ou étrangère (liens_hors_perimetre.csv) | 659 |
| Anomalies R1 et lignée parti / Internationale (anomalies.csv) | 6 |
| Extrémité sans date, non dessinables (liens_date_manquante.csv) | 13 |
| Filiations redondantes retirées par réduction transitive (reduction_transitive.csv) | 2 |
| **Liens du graphe (liens.csv)** | **224** |
| Affiliations à une Internationale (affiliations.csv) | 79 |
| Appartenances à une organisation française : coalition, fédération (appartenances_nationales.csv) | 71 |

Liens par relation : scission (99), renommage (50), fusion (40), absorption (14), composante (8), passage (5), refondation (4), filiation_idéologique (3), indirect (1).
Les liens entre deux organisations fondées la même année (mois inconnus) sont dans anomalies.csv :
leur longueur sur l'axe du temps serait nulle (règle R1).

Causes probables des anomalies : type de relation erroné (3), date erronée ou trop imprécise (3).

Dates : 105 fondations et 41 dissolutions avec un mois (lu dans l'infobox, seulement s'il accompagne l'année retenue).
17 organisations ont une autre année de fondation dans une autre source (colonne fondation_autres_sources).

Affiliations : toutes en date_certainty = unknown (les sources ne donnent pas la période d'adhésion).
Période recopiée : durée de vie du parti, bornée par celle de l'Internationale.

Sigles (data/manuel/sigles.csv) : 571 organisations, dont 133 avec un sigle ; 0 ajoutées à cette exécution.

## Liens validés à la main
- Candidats de la phase 0 acceptés (decision = oui) : 0
  (dont 0 ignorés car leur sens est « à vérifier »).
- Liens manuels (data/manuel/aretes_manuelles.csv) : 41 ajoutés,
  1 ignorés (source, type ou extrémité manquant).

## Types (data/manuel/types.csv)
parti 425, coalition 34, satellite 38, internationale 77, fondatrice 22, étrangère 181.
5 types saisis à la main, 0 lignes ajoutées au fichier.
Coalitions et satellites ne sont jamais des boîtes ; un satellite rattaché à un parent apparaît
dans la colonne organisations_liees de ce parent.

## Organisations actives
132 organisations validées actives, 30 refusées.
- Actives retenues : 83.

## Élagage strict (R5)
- **Gardées : 128 organisations** (actives ayant un lien de lignée, et leurs ancêtres),
  dont 0 sans date.
- Élaguées (data/sortie/elagues.csv), par cause : etrangere 181, a_dater 132, hors_perimetre 70, isolee 59, satellite 38, coalition 34, famille_non_determinee 30, non_ancetre_d_une_active 24, arbre_sans_organisation_active 3, rejet_porte 1.
- **Actives élaguées faute de lien (15)**, à relier à la main puis relancer :
  Démocrates et progressistes, En commun, Fédération progressiste, Féministes révolutionnaires, Gauche révolutionnaire, Groupe libertaire Jules Durand, Mouvement pour la démocratie en Europe : Diem 25, NPA Jeunesses anticapitalistes, Nouveau communisme en France, Organisation des communistes de France, Post-Soviet Left, Rassemblement organisé des communistes - marxistes-léninistes, Révolution écologique pour le vivant, Union des centristes et des écologistes, groupe socialiste à l'Assemblée nationale.

## Affiliations
- 34 affiliations sans dates connues : data/sortie/affiliations_a_dater.csv ;
  à compléter dans data/manuel/affiliations_dates.csv (source obligatoire).
