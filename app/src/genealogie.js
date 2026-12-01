// Généalogie d'une organisation et sa mise en page sur une frise datée.
// Fonctions pures (sans React ni DOM) : testées par `npm test` (genealogie.test.js).

// Liens de lignée : ceux qui font l'arbre. Les autres (passage de militants, composante, filiation
// idéologique, lien indirect) sont « secondaires » : affichés seulement si on le demande.
export const LIGNEE = new Set(["renommage", "refondation", "fusion", "scission", "absorption"]);
// Jamais dessinés (demande de l'utilisateur, 24 novembre 2026 : simplifier l'affichage) : les passages de
// militants et l'entrisme ; l'entrisme a son propre scénario (#entrisme)
export const JAMAIS = new Set(["passage", "entrisme"]);

export const BARRE_H = 18;
export const RANG_H = 40; // une ligne pour le titre au-dessus si la barre est trop courte, puis la barre
const MARGE_G = 24;
const MARGE_H = 40; // place pour l'axe des années
const PAD = 5;
const ECART = 14; // entre deux barres d'une même rangée (couloir d'arrivée des flèches)

function ajouter(m, k, v) {
  if (!m.has(k)) m.set(k, []);
  m.get(k).push(v);
}

export function indexer(donnees) {
  const orgs = new Map(donnees.organisations.map((o) => [o.id, o]));
  const entrants = new Map();
  const sortants = new Map();
  for (const l of donnees.liens) {
    if (!orgs.has(l.a) || !orgs.has(l.b) || l.a === l.b) continue;
    ajouter(sortants, l.a, l);
    ajouter(entrants, l.b, l);
  }
  return { orgs, entrants, sortants, aujourdhui: donnees.aujourdhui, styles: donnees.styles_liens };
}

// Parcours dans le temps : en remontant, on ne suit que des événements antérieurs (ou de la même année) à celui
// par lequel on est arrivé ; en descendant, que des événements postérieurs. Sinon GU, absorbé par le PCF en
// 2015, devenait un ancêtre du PSU (1960) et des Écologistes. `sens` : -1 ancêtres, +1 descendants.
const MARGE_AN = 1;

// Liens qui montrent leur voisin sans transmettre son histoire (demande de l'utilisateur, 1er décembre 2026) :
// les absorptions (le PUP absorbé par la SFIO faisait du PS un descendant du PCF). Les composantes, elles,
// transmettent : on veut voir de quelle généalogie LFI procède (PS, PG, puis LFI).
const SANS_SUITE = new Set(["absorption"]);

function parcourir(depart, voisins, bout, garder, profondeur, sens, complet, depuis) {
  const gen = new Map();
  const borne = new Map([[depart, depuis ?? (sens < 0 ? Infinity : -Infinity)]]);
  let front = [depart];
  for (let g = 1; front.length && g <= profondeur; g++) {
    const suivant = new Set();
    for (const q of front) {
      const b = borne.get(q);
      for (const l of voisins.get(q) || []) {
        const r = l[bout];
        if (!garder(l) || r === depart) continue;
        const t = l.t ?? b;
        if (sens < 0 ? t > b + MARGE_AN : t < b - MARGE_AN) continue;
        if (!complet && SANS_SUITE.has(l.rel)) {     // montré ; la suite seulement s'il est atteint autrement
          if (!gen.has(r)) gen.set(r, g);
          continue;
        }
        // une borne plus large (un chemin plus récent en remontant) peut ouvrir d'autres liens : on repasse
        const nouvelle = sens < 0 ? Math.min(b, t) : Math.max(b, t);
        const ancienne = borne.get(r);
        if (ancienne !== undefined && (sens < 0 ? nouvelle <= ancienne : nouvelle >= ancienne)) continue;
        borne.set(r, nouvelle);
        if (!gen.has(r)) gen.set(r, g);
        suivant.add(r);
      }
    }
    front = [...suivant];
  }
  return gen;
}

/** Ancêtres (liens entrants, de proche en proche) et descendants (liens sortants) de `id`. */
// `complet` : suivre aussi au-delà des absorptions (comparaison de deux organisations)
export function genealogie(index, id, { secondaires = false, profondeur = Infinity, relations = LIGNEE,
  complet = false } = {}) {
  // « seulement » : branche montrée dans la frise de certaines organisations, pas dans celles de leurs ancêtres
  // les membres de l'organisation choisie sont toujours montrés, avec leur histoire (demande de l'utilisateur)
  const membre = (l) => l.rel === "composante" && l.b === id && relations === LIGNEE && !complet;
  const garder = (l) => !JAMAIS.has(l.rel) && (secondaires || relations.has(l.rel) || membre(l))
    && (!l.seulement || l.seulement.includes(id));
  const ancetres = parcourir(id, index.entrants, "a", garder, profondeur, -1, complet);
  const descendants = parcourir(id, index.sortants, "b", garder, profondeur, +1, complet);
  const ids = new Set([id, ...ancetres.keys(), ...descendants.keys()]);
  const liens = [];
  for (const q of ids) {
    for (const l of index.sortants.get(q) || []) {
      if (ids.has(l.b) && garder(l)) liens.push(l);
    }
  }
  return { id, ids, liens, ancetres, descendants };
}

// Couloirs d'une grande frise (demande de l'utilisateur, 1er décembre 2026) : un par branche directe (chaque
// membre de LFI avec son histoire), un pour ce que plusieurs branches partagent, un pour l'organisation choisie.
const GRANDE = 15;     // en dessous, la frise se lit sans couloirs
const BRANCHE = 3;     // une branche plus petite reste dans le couloir de l'organisation choisie

export function couloirs(index, gen) {
  if (gen.ids.size <= GRANDE) return null;
  const retenus = new Set(gen.liens);
  const cote = (sens) => {
    const [proche, loin, voisins] = sens < 0 ? ["a", "b", index.entrants] : ["b", "a", index.sortants];
    const membres = sens < 0 ? gen.ancetres : gen.descendants;
    const branches = new Map();      // voisin direct -> sa branche
    for (const l of gen.liens) {
      const q = l[proche];
      if (l[loin] !== gen.id || !membres.has(q)) continue;
      const suite = SANS_SUITE.has(l.rel) ? new Map() : parcourir(q, voisins, proche,
        (x) => retenus.has(x) && x[proche] !== gen.id, Infinity, sens, false, l.t);
      const b = branches.get(q) || new Set([q]);
      for (const x of suite.keys()) b.add(x);
      branches.set(q, b);
    }
    const grandes = [...branches].filter(([, b]) => b.size >= BRANCHE)
      .sort(([a], [b]) => index.orgs.get(a).debut - index.orgs.get(b).debut);
    if (grandes.length < 2) return { propres: [], communs: new Set() };
    const propres = grandes.map(([q]) => ({ q, ids: new Set() }));
    const communs = new Set();
    for (const x of membres.keys()) {
      const chez = grandes.map(([, b], i) => (b.has(x) ? i : -1)).filter((i) => i >= 0);
      if (chez.length === 1) propres[chez[0]].ids.add(x);
      else if (chez.length > 1) communs.add(x);
    }
    // un couloir presque vide (le PSC seul, dont le reste est partagé) rejoint le couloir commun
    for (const c of propres) if (c.ids.size < BRANCHE) for (const x of c.ids) communs.add(x);
    return { propres: propres.filter((c) => c.ids.size >= BRANCHE), communs };
  };
  const avant = cote(-1);
  const apres = cote(+1);
  if (!avant.propres.length && !apres.propres.length) return null;
  const pris = new Set();
  const prendre = (ids) => new Set([...ids].filter((q) => q !== gen.id && !pris.has(q) && pris.add(q)));
  const sigle = (q) => index.orgs.get(q).sigle;
  const liste = [
    { titre: "Origines communes à plusieurs branches", ids: prendre(avant.communs) },
    ...avant.propres.map((c) => ({ titre: `${sigle(c.q)} et ses origines`, ids: prendre(c.ids) })),
  ];
  const suites = [
    ...apres.propres.map((c) => ({ titre: `${sigle(c.q)} et sa suite`, ids: prendre(c.ids) })),
    { titre: "Suites communes à plusieurs branches", ids: prendre(apres.communs) },
  ];
  const reste = new Set([gen.id, ...[...gen.ids].filter((q) => q !== gen.id && !pris.has(q)
    && !suites.some((c) => c.ids.has(q)))]);
  const tous = [...liste, { titre: sigle(gen.id), ids: reste }, ...suites];
  // Un renommage entre descendants reste dans un couloir, celui du successeur : la SFIO touche le PS
  const renommages = gen.liens.filter((l) => l.rel === "renommage" && l.a !== gen.id
    && gen.descendants.has(l.a) && gen.descendants.has(l.b));
  for (let k = 0; k < renommages.length; k++) {      // les chaînes de noms se suivent de proche en proche
    for (const l of renommages) {
      const de = tous.find((c) => c.ids.has(l.a));
      const vers = tous.find((c) => c.ids.has(l.b));
      if (de !== vers) { de.ids.delete(l.a); vers.ids.add(l.a); }
    }
  }
  return tous.filter((c) => c.ids.size);
}

// Renvois (règle de l'utilisateur, 1er décembre 2026) : un lien entre deux couloirs est tracé s'il ne traverse
// aucune autre case ; sinon il devient une étiquette à chaque bout (« → LFI » sous la source, « PCF → » devant
// la cible), le trait n'étant dessiné qu'au survol.

// Le tracé passe-t-il sur une autre case que ses deux bouts (barre, fin ouverte, nom écrit au-dessus) ?
function traverse(pts, boites, a, b) {
  for (const x of boites) {
    if (x === a || x === b) continue;
    const rects = [[x.x0, x.yc - BARRE_H / 2, x.x1 + (x.o.actif ? 24 : 0), x.yc + BARRE_H / 2]];
    if (!x.dedans) rects.push([x.x0, x.yc - BARRE_H / 2 - 14, x.droite, x.yc - BARRE_H / 2]);
    for (let i = 1; i < pts.length; i++) {
      const [[u, v], [w, z]] = [pts[i - 1], pts[i]];
      if (rects.some(([g, h, d, bas]) => Math.min(u, w) < d - 1 && Math.max(u, w) > g + 1
          && Math.min(v, z) < bas - 1 && Math.max(v, z) > h + 1)) return true;
    }
  }
  return false;
}
const listeCourte = (noms, max) => {
  const u = [...new Set(noms)];
  return u.length > max ? `${u.slice(0, max).join(", ")} +${u.length - max}` : u.join(", ");
};

const permutations = (a) => (a.length < 2 ? [a]
  : a.flatMap((x, i) => permutations([...a.slice(0, i), ...a.slice(i + 1)]).map((p) => [x, ...p])));

// Liens que l'ordre des couloirs cherche d'abord à raccourcir (et donc à dégager) : les adhésions à
// l'organisation choisie, et ceux qui la relient directement à la plus grosse autre branche (PCF → PSU)
function dessines(groupes, liens, id) {
  const autres = groupes.filter((g) => g.ids && !g.ids.has(id));
  const pivot = autres.reduce((m, g) => (!m || g.ids.size > m.ids.size ? g : m), null);
  return new Set(liens.filter((l) => (l.rel === "composante" && l.b === id)
    || (l.a === id && pivot?.ids.has(l.b)) || (l.b === id && pivot?.ids.has(l.a))));
}

// Un couloir retourné de haut en bas (sa rangée de titre reste en haut)
const retourner = (bloc) => ({ ...bloc,
  rangDe: new Map([...bloc.rangDe].map(([q, r]) => [q, (bloc.titre ? 1 : 0) + bloc.hauteur - 1 - r])) });

// Ordre et sens des couloirs : ceux qui rapprochent le plus les organisations liées (les traits dessinés entre
// couloirs pèsent bien plus que les renvois)
function ordonnerCouloirs(blocs, liens, traces) {
  if (blocs.length < 2 || blocs.length > 7) return blocs;
  const cout = (ordre) => {
    const rang = new Map();
    let base = 0;
    for (const bloc of ordre) {
      for (const [q, r] of bloc.rangDe) rang.set(q, base + r);
      base += bloc.hauteur;
    }
    return liens.reduce((n, l) => n + Math.abs(rang.get(l.a) - rang.get(l.b)) * (traces.has(l) ? 8 : 1), 0);
  };
  let meilleur = null;
  for (const ordre of permutations(blocs)) {
    let o = ordre;
    let c = cout(o);
    for (let i = 0; i < o.length; i++) {       // chaque couloir, à l'endroit ou retourné
      const essai = o.map((b, j) => (j === i ? retourner(b) : b));
      const ce = cout(essai);
      if (ce < c) { o = essai; c = ce; }
    }
    if (!meilleur || c < meilleur[0]) meilleur = [c, o];
  }
  return meilleur[1];
}

// Une rangée : intervalles [x0, droite, id] ; deux barres gardent ECART entre elles (couloir des flèches),
// sauf la suite d'un renommage, collée à son prédécesseur (sauf = son id)
function intervalleLibre(rang, x0, droite, sauf = null) {
  return !(rang || []).some(([a, b, q]) => q !== sauf && x0 < b + ECART && droite > a - ECART);
}

/**
 * Mise en page : x = date (pxParAn), une rangée par barre, les lignées gardées ensemble.
 * `mesurer(texte)` donne la largeur d'un texte en px (canvas dans le navigateur).
 */
export function placer(index, gen, { pxParAn = 10, mesurer = (s) => s.length * 7, parBranches = false } = {}) {
  const fin = (o) => (o.fin != null ? o.fin : index.aujourdhui);
  const noeuds = [...gen.ids].map((q) => index.orgs.get(q));
  const tMin = Math.floor(Math.min(...noeuds.map((o) => o.debut))) - 1;
  const tMax = Math.ceil(Math.max(...noeuds.map(fin))) + 1;
  // Avec les couloirs : quels liens deviennent des renvois, et la place que prend l'étiquette devant la cible
  const groupes = (parBranches && couloirs(index, gen)) || [{ ids: gen.ids }];
  const couloirDe = new Map(groupes.flatMap((g, i) => [...g.ids].map((q) => [q, i])));
  const traces = dessines(groupes, gen.liens, gen.id);
  // place réservée devant la cible de tout lien entre couloirs : on ne sait qu'après le placement s'il passe
  const renvoye = (l) => couloirDe.get(l.a) !== couloirDe.get(l.b);
  const arrivees = new Map();      // cible -> liens renvoyés qui y arrivent
  for (const l of gen.liens) if (renvoye(l)) ajouter(arrivees, l.b, l);
  const texteArrivee = new Map([...arrivees].map(([q, ls]) =>
    [q, `${listeCourte(ls.map((l) => index.orgs.get(l.a).sigle), 2)} →`]));
  const place = (q) => (texteArrivee.has(q) ? mesurer(texteArrivee.get(q)) + 6 : 0);
  // marge de gauche élargie si une étiquette dépasse le bord
  const marge = MARGE_G + Math.max(0, ...noeuds.map((o) => place(o.id) + 4 - MARGE_G - (o.debut - tMin) * pxParAn));
  const X = (t) => marge + (t - tMin) * pxParAn;

  const boites = new Map();
  for (const o of noeuds) {
    const x0 = X(o.debut);
    const x1 = Math.max(X(fin(o)), x0 + 4);
    const dates = `${o.approx ? "vers " : ""}${o.an_debut}–${o.actif ? "" : o.an_fin || "?"}`;
    const wSigle = mesurer(o.sigle) + 2 * PAD;
    const wTout = wSigle + mesurer(dates) + 6;
    // Le nom dans la barre en priorité (sigle et dates, sinon le sigle seul) ; au-dessus en dernier recours
    const dedans = wSigle <= x1 - x0;
    const avecDates = wTout <= x1 - x0;
    const droite = dedans ? x1 : Math.max(x1, x0 + wSigle);
    boites.set(o.id, { o, x0, x1, dates, dedans, avecDates, droite, gauche: x0 - place(o.id) });
  }

  // Ordre de placement : depuis les racines, en profondeur ; la suite d'un renommage d'abord
  const entrantsDe = new Map();
  const sortantsDe = new Map();
  for (const l of gen.liens) {
    ajouter(entrantsDe, l.b, l);
    ajouter(sortantsDe, l.a, l);
  }
  const ordreLiens = (a, b) => (a.rel === "renommage" ? 0 : 1) - (b.rel === "renommage" ? 0 : 1) || (a.t ?? 0) - (b.t ?? 0);
  const racines = noeuds.filter((o) => !entrantsDe.has(o.id)).sort((a, b) => a.debut - b.debut);
  const ordre = [];
  const parent = new Map();
  const vus = new Set();
  const visiter = (q) => {
    if (vus.has(q)) return;
    vus.add(q);
    ordre.push(q);
    for (const l of [...(sortantsDe.get(q) || [])].sort(ordreLiens)) {
      if (!vus.has(l.b) && !parent.has(l.b)) parent.set(l.b, l);
      visiter(l.b);
    }
  };
  racines.forEach((o) => visiter(o.id));
  noeuds.sort((a, b) => a.debut - b.debut).forEach((o) => visiter(o.id));

  // Rangées : près de la rangée du parent ; même rangée pour la suite d'un renommage qui le prolonge.
  // Avec les couloirs, chacun a ses propres rangées, sous une rangée de titre.
  const occuper_ = (rangs, r, b) => {
    if (!rangs.has(r)) rangs.set(r, []);
    rangs.get(r).push([b.gauche, b.droite, b.o.id]);
  };
  const blocs = [];
  for (const groupe of groupes) {
    const rangs = new Map();
    const rangDe = new Map();
    const occuper = (r, b) => occuper_(rangs, r, b);
    for (const q of ordre.filter((x) => groupe.ids.has(x))) {
      const b = boites.get(q);
      const p = parent.get(q);
      let r = null;
      // Sans prédécesseur mais rejoignant une organisation déjà placée (VPÉ, EE ou LND vers les Verts et leur
      // suite) : juste sous elle, et non dans la première rangée libre tout en haut
      const cible = !p && (sortantsDe.get(q) || []).find((l) => rangDe.has(l.b));
      if (p && rangDe.has(p.a)) {
        const rp = rangDe.get(p.a);
        const bp = boites.get(p.a);
        if (p.rel === "renommage" && Math.abs(b.x0 - bp.x1) < 3 && bp.droite <= b.x0 + 0.5
            && intervalleLibre(rangs.get(rp), b.gauche, b.droite, p.a)) {
          r = rp; // continuation : la barre prolonge celle de son prédécesseur
          b.suiteDe = p.a;
        } else {
          for (let k = 1; r === null && k < 400; k++) {
            for (const c of [rp + k, rp - k]) {
              if (r === null && intervalleLibre(rangs.get(c), b.gauche, b.droite)) r = c;
            }
          }
        }
      } else if (cible) {
        const rc = rangDe.get(cible.b);
        for (let c = rc + 1; r === null; c++) if (intervalleLibre(rangs.get(c), b.gauche, b.droite)) r = c;
      } else {
        for (let c = 0; r === null; c++) if (intervalleLibre(rangs.get(c), b.gauche, b.droite)) r = c;
      }
      rangDe.set(q, r);
      occuper(r, b);
    }
    const rMin = Math.min(...rangDe.values());
    const titre = groupe.titre ? 1 : 0;
    for (const [q, r] of rangDe) rangDe.set(q, titre + r - rMin);
    blocs.push({ ...groupe, rangDe, hauteur: Math.max(...rangDe.values()) + 1 });
  }
  const bandesCouloirs = [];
  let base = 0;
  for (const bloc of ordonnerCouloirs(blocs, gen.liens, traces)) {
    for (const [q, r] of bloc.rangDe) {
      const b = boites.get(q);
      b.rang = base + r;
      b.yc = MARGE_H + b.rang * RANG_H + RANG_H - BARRE_H / 2 - 4;
    }
    if (bloc.titre) {
      bandesCouloirs.push({ titre: bloc.titre, y0: MARGE_H + base * RANG_H,
        y1: MARGE_H + (base + bloc.hauteur) * RANG_H, ids: bloc.ids });
    }
    base += bloc.hauteur;
  }

  // Liens : départ à la date de l'événement sur la barre source, arrivée au début de la cible
  // (flèche horizontale) ou sur son bord si l'événement tombe pendant sa vie (absorption)
  const traits = [];
  for (const l of gen.liens) {
    const A = boites.get(l.a);
    const B = boites.get(l.b);
    if (B.suiteDe === l.a && l.rel === "renommage") {
      traits.push({ l, continuation: true });
      continue;
    }
    const bas = B.yc > A.yc;
    const yA = A.yc + (bas ? BARRE_H / 2 : -BARRE_H / 2);
    const xEv = l.t != null ? X(l.t) : B.x0;
    const xs = Math.min(Math.max(xEv, A.x0 + 2), Math.max(A.x0 + 2, A.x1 - 2));
    let pts;
    let sens;
    if (A.rang === B.rang) {
      pts = [[A.x1, A.yc], [B.x0, B.yc]];
      sens = "droite";
    } else if (xs <= B.x0 - 6) {
      pts = [[xs, yA], [xs, B.yc], [B.x0, B.yc]];
      sens = "droite";
    } else {
      const xt = Math.min(Math.max(xs, B.x0 + 4), B.x1 - 2);
      const yB = B.yc + (bas ? -BARRE_H / 2 : BARRE_H / 2);
      pts = xt === xs ? [[xs, yA], [xs, yB]] : [[xs, yA], [xs, (yA + yB) / 2], [xt, (yA + yB) / 2], [xt, yB]];
      sens = bas ? "bas" : "haut";
    }
    let renvoi = false;
    if (renvoye(l)) {
      const toutes = [...boites.values()];
      renvoi = traverse(pts, toutes, A, B);
      // une adhésion n'a pas de date précise sur le trait : il peut descendre plus loin, là où la voie est libre
      if (renvoi && l.rel === "composante") {
        const yB = B.yc + (bas ? -BARRE_H / 2 : BARRE_H / 2);
        for (let x = Math.max(A.x0, B.x0) + 4; renvoi && x <= Math.min(A.x1, B.x1) - 3; x += 6) {
          const essai = [[x, yA], [x, yB]];
          if (!traverse(essai, toutes, A, B)) { pts = essai; renvoi = false; }
        }
      }
    }
    traits.push({ l, pts, fleche: fleche(pts[pts.length - 1], sens), renvoi });
  }

  // Étiquettes des renvois : devant la cible ; sous la source à la date de l'événement, regroupées si proches
  const renvois = [];
  for (const [q, tous] of arrivees) {
    const ls = tous.filter((l) => traits.some((t) => t.l === l && t.renvoi));
    if (!ls.length) continue;
    const B = boites.get(q);
    const texte = `${listeCourte(ls.map((l) => index.orgs.get(l.a).sigle), 2)} →`;
    renvois.push({ cle: `a-${q}`, liens: ls, x: B.x0 - mesurer(texte) - 4, y: B.yc + 4, w: mesurer(texte), texte });
  }
  const departs = new Map();
  for (const t of traits.filter((t) => t.renvoi)) ajouter(departs, t.l.a, t);
  for (const [q, ts] of departs) {
    const A = boites.get(q);
    const groupesProches = [];
    for (const t of ts.sort((u, v) => u.pts[0][0] - v.pts[0][0])) {
      const x = t.pts[0][0];
      const g = groupesProches[groupesProches.length - 1];
      if (g && x < g.x + g.w + 8) g.liens.push(t.l);
      else groupesProches.push({ x, liens: [t.l] });
      const dernier = groupesProches[groupesProches.length - 1];
      dernier.texte = `→ ${listeCourte(dernier.liens.map((l) => index.orgs.get(l.b).sigle), 2)}`;
      dernier.w = mesurer(dernier.texte);
    }
    groupesProches.forEach((g, i) => renvois.push({ cle: `d-${q}-${i}`, liens: g.liens, x: g.x - 3,
      y: A.yc + BARRE_H / 2 + 11, w: g.w, texte: g.texte, tige: [g.x, A.yc + BARRE_H / 2] }));
  }

  // Axe : une graduation tous les 10 ans (5 si l'échelle est large)
  const pas = pxParAn >= 14 ? 5 : pxParAn >= 4 ? 10 : 20;
  const graduations = [];
  for (let a = Math.ceil(tMin / pas) * pas; a <= tMax; a += pas) graduations.push({ an: a, x: X(a) });

  return {
    largeur: X(tMax) + MARGE_G + 60,
    renvois,
    hauteur: MARGE_H + base * RANG_H + 16,
    couloirs: bandesCouloirs,
    boites: [...boites.values()],
    traits,
    graduations,
    X,
  };
}

function fleche([x, y], sens) {
  const L = 8;
  const l = 4;
  if (sens === "droite") return [[x, y], [x - L, y - l], [x - L, y + l]];
  if (sens === "bas") return [[x, y], [x - l, y - L], [x + l, y - L]];
  return [[x, y], [x - l, y + L], [x + l, y + L]];
}

/** Recherche par sigle ou par nom, sans accents ni casse ; les correspondances en début de mot d'abord. */
export function chercher(organisations, texte, max = 12) {
  const norm = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const t = norm(texte.trim());
  if (!t) return [];
  const notes = [];
  for (const o of organisations) {
    const s = norm(o.sigle);
    const n = norm(o.nom);
    let note = null;
    if (s === t) note = 0;
    else if (s.startsWith(t)) note = 1;
    else if (n.startsWith(t)) note = 2;
    else if (n.split(/[\s'’-]+/).some((m) => m.startsWith(t))) note = 3;
    else if (n.includes(t) || s.includes(t)) note = 4;
    if (note !== null) notes.push([note + (o.dans_arbre ? 0 : 0.5), o]);
  }
  return notes.sort((a, b) => a[0] - b[0] || a[1].debut - b[1].debut).slice(0, max).map(([, o]) => o);
}

// Lignée « principale » : sans les absorptions (apport minoritaire). Avec elles, la lignée a des cycles :
// le PSC, issu du PCF, devient le PUP, absorbé par la SFIO en 1937 ; le PCF serait ancêtre de la SFIO.
const PRINCIPALE = new Set(["renommage", "refondation", "fusion", "scission"]);
// En dernier recours : passages de militants, composantes, entrisme validé (demande de l'utilisateur)
const TOUTES = new Set([...LIGNEE, "composante", "indirect"]);
export const MODES_COMPARAISON = {
  principale: "par la lignée (scissions, fusions, renommages)",
  absorption: "en comptant les absorptions",
  secondaires: "en comptant les composantes (membres d'une organisation)",
};

/**
 * Comparaison de deux organisations : leurs ancêtres communs les plus proches (aucun de leurs descendants
 * n'est lui-même commun) et les organisations sur les chemins qui en descendent jusqu'à `a` et `b`.
 * D'abord par la lignée principale ; avec les absorptions seulement si elle ne donne aucun ancêtre commun
 * (Les Écologistes et le PS : par le PSU, absorbé par Les Verts). Si l'une descend de l'autre, l'ancêtre
 * commun est l'autre elle-même.
 */
export function comparer(index, a, b, { secondaires = false } = {}) {
  for (const [mode, relations] of [["principale", PRINCIPALE], ["absorption", LIGNEE], ["secondaires", TOUTES]]) {
    const opt = { relations, complet: true };
    const ga = genealogie(index, a, opt);
    const gb = genealogie(index, b, opt);
    const lignesA = new Set([a, ...ga.ancetres.keys()]);
    const lignesB = new Set([b, ...gb.ancetres.keys()]);
    const communs = [...lignesA].filter((q) => lignesB.has(q));
    if (!communs.length) continue;
    const desc = new Map(communs.map((q) => [q, genealogie(index, q, opt).descendants]));
    // les plus proches ; en cas de cycle (l'un descend de l'autre et inversement), on ignore la paire
    const proches = communs.filter((c) => !communs.some((d) => d !== c && desc.get(c).has(d) && !desc.get(d).has(c)));
    const ids = new Set([a, b, ...proches]);
    for (const x of [...lignesA, ...lignesB]) {
      if (proches.some((p) => desc.get(p).has(x))) ids.add(x);
    }
    const garder = (l) => !JAMAIS.has(l.rel) && (secondaires || relations.has(l.rel));
    const liens = [];
    for (const q of ids) {
      for (const l of index.sortants.get(q) || []) if (ids.has(l.b) && garder(l)) liens.push(l);
    }
    return { id: a, ids, liens, ancetres: new Map(), descendants: new Map(), communs: proches, mode };
  }
  return null;
}

// ---------- Arbre des Internationales (scénario « #internationales ») ----------
// Le temps descend, comme l'arbre de la Quatrième Internationale de WikiRouge : chaque Internationale est une
// boîte à son année de fondation, suivie d'un trait de vie ; une filiation part du trait de la mère à l'année de
// la fille. Colonnes : parcours en profondeur depuis les racines, chaque fille dans la première colonne libre à
// droite de sa mère (les colonnes se réutilisent quand une lignée s'arrête).
export const INTER = { BOITE_L: 104, BOITE_H: 22, COL: 136, MARGE_G: 56, MARGE_H: 36, SECTIONS_H: 14 };
const PRINCIPALES = ["scission", "issue de", "filiation", "fusion", "renommage", "filiation (fusion refusée)"];

export function placerInternationales(arbre, { pxParAn = 8, aujourdhui = 2026 } = {}) {
  const noeuds = new Map(arbre.internationales.map((n) => [n.id, n]));
  const aretes = arbre.filiations.filter((f) => noeuds.has(f.a) && noeuds.has(f.b));
  const an0 = Math.min(...arbre.internationales.map((n) => n.debut)) - 2;
  const Y = (an) => INTER.MARGE_H + (an - an0) * pxParAn;
  // mère principale : la plus ancienne parmi les filiations de lignée
  const mere = new Map();
  for (const f of [...aretes].sort((x, y) => noeuds.get(x.a).debut - noeuds.get(y.a).debut)) {
    if (!mere.has(f.b) && PRINCIPALES.includes(f.rel) && noeuds.get(f.a).debut <= noeuds.get(f.b).debut) mere.set(f.b, f.a);
  }
  const filles = new Map();
  for (const [b, a] of mere) filles.set(a, [...(filles.get(a) || []), b]);
  // fin du trait : sa fin connue, sinon aujourd'hui (nos données) ou sa dernière filiation (dessin seulement)
  const fin = new Map();
  for (const n of noeuds.values()) {
    const sorties = aretes.filter((f) => f.a === n.id).map((f) => noeuds.get(f.b).debut);
    const propre = n.fin != null ? n.fin : n.fin_inconnue ? n.debut : aujourdhui;
    fin.set(n.id, Math.max(propre, ...sorties));
  }
  const occupees = []; // par colonne : intervalles [y0, y1] en px
  const libre = (c, y0, y1) => !(occupees[c] || []).some(([a, b]) => y0 < b && a < y1);
  const colonne = new Map();
  // Chaque lignée (une racine et ses descendantes) a son bloc de colonnes, côte à côte, comme les branches du
  // dessin de WikiRouge ; dans un bloc, la fille va dans la colonne libre la plus proche de sa mère (à droite
  // d'abord), jamais à gauche du bloc. Les Internationales sans filiation se rangent dans un dernier bloc.
  const placerNoeud = (id, mereCol, base) => {
    const n = noeuds.get(id);
    const y0 = Y(n.debut) - 6;
    const y1 = Math.max(Y(fin.get(id)), Y(n.debut) + INTER.BOITE_H) + INTER.BOITE_H + (n.sections.length ? INTER.SECTIONS_H : 0);
    let c = base;
    if (mereCol == null) {
      while (!libre(c, y0, y1)) c += 1;
    } else {
      for (let d = 1; ; d += 1) {
        if (libre(mereCol + d, y0, y1)) { c = mereCol + d; break; }
        if (mereCol - d >= base && libre(mereCol - d, y0, y1)) { c = mereCol - d; break; }
      }
    }
    (occupees[c] = occupees[c] || []).push([y0, y1]);
    colonne.set(id, c);
    for (const f of (filles.get(id) || []).sort((x, y) => noeuds.get(x).debut - noeuds.get(y).debut)) placerNoeud(f, c, base);
  };
  const racines = [...noeuds.values()].filter((n) => !mere.has(n.id)).sort((x, y) => x.debut - y.debut);
  let base = 0;
  const prochaine = () => Math.max(-1, ...colonne.values()) + 1;
  for (const r of racines.filter((x) => filles.has(x.id))) {
    placerNoeud(r.id, null, base);
    base = prochaine();
  }
  for (const r of racines.filter((x) => !filles.has(x.id))) placerNoeud(r.id, null, base);

  const X = (id) => INTER.MARGE_G + colonne.get(id) * INTER.COL;
  const boites = [...noeuds.values()].map((n) => ({
    n, x: X(n.id), y: Y(n.debut), yFin: Y(fin.get(n.id)) + INTER.BOITE_H / 2,
    trait: n.fin_inconnue ? (fin.get(n.id) > n.debut ? "pointille" : null) : "plein",
  }));
  const traits = aretes.map((f) => {
    const a = noeuds.get(f.a);
    const b = noeuds.get(f.b);
    const xa = X(a.id) + 10;                       // le trait de vie de la mère
    const yb = Y(b.debut) + INTER.BOITE_H / 2;     // le milieu de la boîte de la fille
    const xb = X(b.id) > xa ? X(b.id) : X(b.id) + INTER.BOITE_L;
    const pts = colonne.get(a.id) === colonne.get(b.id) ? [[xa, Y(a.debut) + INTER.BOITE_H], [xa, Y(b.debut)]]
      : [[xa, Math.max(yb, Y(a.debut) + INTER.BOITE_H)], [xb, yb]];
    return { f, pts, principale: mere.get(b.id) === a.id };
  });
  const decennies = [];
  for (let d = Math.ceil(an0 / 10) * 10; d <= aujourdhui; d += 10) decennies.push({ an: d, y: Y(d) });
  return {
    boites, traits, decennies, Y,
    largeur: INTER.MARGE_G + (Math.max(...colonne.values()) + 1) * INTER.COL + 20,
    hauteur: Y(aujourdhui) + 60,
  };
}

// ---------- Arbre complet : liens que le dessin n'a pas tracés ----------
// Règle de l'utilisateur (1er décembre 2026) : un message court contre chacune des deux barres, à la date de
// l'événement (« → PS » sous la source, « UGCS → » à la cible), et le trait au survol.
// `barres` : id -> { x, y, w, h } ; `obstacles` : [x1, y1, x2, y2] à ne pas couvrir ; X : date -> abscisse.
export function renvoisArbre(barres, obstacles, liens, { X, mesurer, sigle }) {
  const borner = (v, b) => Math.min(Math.max(v, b.x + 1), b.x + b.w - 1);
  const bouts = new Map();       // messages voisins sur la même barre : un seul (« PG, POI → »)
  const traces = new Map();
  for (const l of liens) {
    const A = barres.get(l.a);
    const B = barres.get(l.b);
    if (!A || !B) continue;
    const xs = borner(l.t != null ? X(l.t) : B.x, A);
    const bas = B.y > A.y;
    const yA = bas ? A.y + A.h : A.y;
    const yc = B.y + B.h / 2;
    const xt = borner(Math.max(xs, B.x + 4), B);
    traces.set(l, xs <= B.x - 6 ? [[xs, yA], [xs, yc], [B.x, yc]]
      : [[xs, yA], [xs, (yA + (bas ? B.y : B.y + B.h)) / 2], [xt, (yA + (bas ? B.y : B.y + B.h)) / 2],
        [xt, bas ? B.y : B.y + B.h]]);
    for (const [q, bout, x] of [[l.a, "depart", xs], [l.b, "arrivee", borner(l.t != null ? X(l.t) : B.x, B)]]) {
      const liste = bouts.get(`${q} ${bout}`) || [];
      const g = liste.find((m) => Math.abs(m.ancre - x) < 30);
      if (g) g.liens.push(l);
      else liste.push({ org: q, bout, ancre: x, liens: [l] });
      bouts.set(`${q} ${bout}`, liste);
    }
  }
  const pris = [...obstacles];
  const libre = ([x1, y1, x2, y2]) => !pris.some((p) => x1 < p[2] && p[0] < x2 && y1 < p[3] && p[1] < y2);
  const messages = [];
  for (const m of [...bouts.values()].flat()) {
    const b = barres.get(m.org);
    const noms = [...new Set(m.liens.map((l) => sigle(m.bout === "depart" ? l.b : l.a)))];
    const court = noms.length > 2 ? `${noms.slice(0, 2).join(", ")} +${noms.length - 2}` : noms.join(", ");
    let choix = null;
    // le nom entier si la place existe (sous la barre, puis au-dessus), sinon une simple flèche
    for (const texte of [m.bout === "depart" ? `→ ${court}` : `${court} →`, "→"]) {
      const w = mesurer(texte);
      for (const y of [b.y + b.h + 9, b.y - 3]) {
        for (const x of [m.ancre - 2, m.ancre - w + 2, m.ancre + 10, m.ancre - w - 10, b.x - w - 3]) {
          if (!choix && libre([x, y - 8, x + w, y + 1])) choix = { texte, x, y, w };
        }
      }
      if (choix) break;
    }
    // aucune place : la flèche reste sur le bas de la barre, à sa date
    choix = choix || { texte: "→", x: m.ancre - 4, y: b.y + b.h - 2, w: mesurer("→") };
    pris.push([choix.x, choix.y - 8, choix.x + choix.w, choix.y + 1]);
    messages.push({ ...m, ...choix });
  }
  return { messages, traces };
}
