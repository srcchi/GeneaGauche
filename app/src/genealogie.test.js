// Tests de la généalogie et de la mise en page, sur les vraies données (public/graphe.json).
// Lancer : npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { INTER, chercher, comparer, genealogie, indexer, couloirs, placer, placerInternationales, renvoisArbre } from "./genealogie.js";
import { COMPARAISONS, PARCOURS } from "./communs.js";

const donnees = JSON.parse(readFileSync(new URL("../public/graphe.json", import.meta.url), "utf-8"));
const index = indexer(donnees);
const id = (sigle) => donnees.organisations.find((o) => o.sigle === sigle)?.id;

test("la SFIO a la FTSF parmi ses ancêtres et le PS parmi ses descendants", () => {
  const g = genealogie(index, id("SFIO"));
  assert.ok(g.ancetres.has(id("FTSF")), "FTSF");
  assert.ok(g.descendants.has(id("PS")), "PS");
});

test("le PUP descend du PSC", () => {
  const g = genealogie(index, id("PUP"));
  assert.ok(g.ancetres.has(id("PSC (1923)")) || g.ancetres.has(id("PSC")));
});

test("la mise en page : aucune barre ne chevauche une autre sur sa rangée", () => {
  for (const sigle of ["SFIO", "PCF (1920)", "LCR (1974)", "PS", "Les Verts"]) {
    const q = id(sigle);
    if (!q) continue;
    const m = placer(index, genealogie(index, q, { secondaires: true }));
    const parRang = new Map();
    for (const b of m.boites) {
      if (!parRang.has(b.rang)) parRang.set(b.rang, []);
      parRang.get(b.rang).push(b);
    }
    for (const bs of parRang.values()) {
      bs.sort((a, b) => a.x0 - b.x0);
      for (let i = 1; i < bs.length; i++) {
        assert.ok(bs[i - 1].droite <= bs[i].x0 + 0.01, `${sigle} : ${bs[i - 1].o.sigle} chevauche ${bs[i].o.sigle}`);
      }
    }
  }
});

test("chaque trait part de sa source, va vers la droite ou verticalement, et finit sur sa cible", () => {
  const m = placer(index, genealogie(index, id("SFIO"), { secondaires: true }));
  for (const t of m.traits.filter((t) => !t.continuation)) {
    for (let i = 1; i < t.pts.length; i++) assert.ok(t.pts[i][0] >= t.pts[i - 1][0] - 1e-6, "x ne décroît pas");
    const fin = t.pts[t.pts.length - 1];
    const B = m.boites.find((b) => b.o.id === t.l.b);
    assert.ok(fin[0] >= B.x0 - 0.5 && fin[0] <= B.x1 + 0.5, `${t.l.a} -> ${t.l.b} : arrivée hors de la cible`);
  }
});

test("la recherche trouve par sigle et par nom, sans accents", () => {
  assert.equal(chercher(donnees.organisations, "lfi")[0]?.sigle, "LFI");
  assert.ok(chercher(donnees.organisations, "ecologistes").some((o) => o.sigle === "Les Écologistes"));
});

test("Les Écologistes : toute l'ascendance écologiste (Confédération écologiste, VPÉ, Les Nouveaux Démocrates)", () => {
  const g = genealogie(index, "Q613786");
  const noms = [...g.ancetres.keys()].map((q) => index.orgs.get(q).nom);
  for (const attendu of ["Les Verts", "Verts, Parti écologiste", "Les Verts – Confédération écologiste", "Les Nouveaux Démocrates", "Europe Écologie"]) {
    assert.ok(noms.includes(attendu), `${attendu} manque parmi : ${noms.join(", ")}`);
  }
});

test("ascendance dans le temps : GU (absorbé par le PCF en 2015) n'est pas un ancêtre des Écologistes", () => {
  const g = genealogie(index, "Q613786");
  assert.ok(!g.ancetres.has(id("GU")), "GU");
  assert.ok(g.ancetres.has(id("PSU (1960)")), "PSU");
});

test("descendance dans le temps : le PS descend de la SFIO, mais pas les organisations d'avant 1905", () => {
  const g = genealogie(index, id("SFIO"));
  assert.ok(g.descendants.has(id("PS")));
  assert.ok(!g.descendants.has(id("FTSF")));
});

test("comparer le PCF et le PSOP : la SFIO d'avant Tours est leur ancêtre commun le plus proche", () => {
  // issue n° 1 : à Tours, la majorité devient la SFIC, la minorité maintient la SFIO (scission)
  const c = comparer(index, id("PCF (1920)"), id("PSOP"));
  assert.deepEqual(c.communs.map((q) => index.orgs.get(q).sigle), ["SFIO (1905-1920)"]);
  assert.ok(c.ids.has(id("SFIO")) && c.ids.has(id("PSOP")) && c.ids.has(id("PCF (1920)")));
  assert.equal(c.mode, "principale");
});

test("comparer le PS et le PCF : le PCF est un ancêtre du PS (PSU 1960, UCRG 1966)", () => {
  const c = comparer(index, id("PS"), id("PCF (1920)"));
  assert.deepEqual(c.communs, [id("PCF (1920)")]);
  for (const s of ["PSU (1960)", "UCRG"]) assert.ok(c.ids.has(id(s)), s);
});

test("comparer la SFIO et le PS : l'un descend de l'autre", () => {
  const c = comparer(index, id("SFIO"), id("PS"));
  assert.deepEqual(c.communs, [id("SFIO")]);
});

test("ni passages de militants ni entrisme dans les frises, même avec les liens secondaires", () => {
  for (const q of [id("SFIO"), id("PS"), id("LCR (1974)")]) {
    const g = genealogie(index, q, { secondaires: true });
    assert.ok(!g.liens.some((l) => l.rel === "passage" || l.rel === "entrisme"), q);
  }
});

test("entrisme : Révolution dans le PCF (2001-2016), puis soutien à LFI", () => {
  const rev = donnees.organisations.find((o) => o.nom === "Révolution").id;
  const cas = donnees.entrismes.filter((e) => e.entriste === rev);
  assert.ok(cas.some((e) => e.hote === id("PCF (1920)") && e.nature === "entrisme" && e.debut === 2001 && e.fin === 2016));
  assert.ok(cas.some((e) => e.hote === id("LFI") && e.nature === "soutien"));
});

test("arbre des Internationales : boîtes sans chevauchement, chaque fille dans sa propre colonne, QI sous l'IC", () => {
  const m = placerInternationales(donnees.arbre_internationales);
  const parId = new Map(m.boites.map((b) => [b.n.id, b]));
  for (const a of m.boites) {
    for (const b of m.boites) {
      if (a === b || a.x !== b.x) continue;
      const fa = Math.max(a.yFin, a.y + INTER.BOITE_H);
      const fb = Math.max(b.yFin, b.y + INTER.BOITE_H);
      assert.ok(fa <= b.y || fb <= a.y, `${a.n.sigle} et ${b.n.sigle} se chevauchent`);
    }
  }
  for (const t of m.traits.filter((x) => x.principale)) {
    assert.notEqual(parId.get(t.f.b).x, parId.get(t.f.a).x, `${t.f.a} -> ${t.f.b} : la fille a sa propre colonne`);
  }
  assert.ok(parId.get("Q206682").y > parId.get("Q163931").y, "la QI (1938) est plus bas que l'IC (1919)");
  assert.ok(m.boites.some((b) => b.n.id.startsWith("wr:")), "les Internationales du dessin de WikiRouge");
});

test("données exportées : chaque mandat tient dans la vie de son organisation ; les cartes de l'accueil existent", () => {
  for (const o of donnees.organisations) {
    for (const m of o.mandats || []) {
      const ou = `${o.sigle} : ${m.nom} (${m.debut}–${m.fin ?? ""})`;
      assert.ok(m.fin == null || m.fin === "?" || m.debut == null || m.fin >= m.debut, `fin avant le début, ${ou}`);
      if (o.fin != null) {
        // un parti disparu n'a ni dirigeant après sa fin, ni dirigeant « en fonction »
        assert.ok((m.debut ?? m.fin) <= o.fin, `mandat après la fin de l'organisation (${Math.floor(o.fin)}), ${ou}`);
        assert.ok(m.fin != null && m.fin <= Math.floor(o.fin), `mandat ouvert ou trop long, ${ou}`);
      }
    }
  }
  const sigles = new Set(donnees.organisations.map((o) => o.sigle));
  for (const p of PARCOURS) assert.ok(sigles.has(p.sigle), `parcours de l'accueil sans organisation : ${p.sigle}`);
  for (const [a, b] of COMPARAISONS) assert.ok(sigles.has(a) && sigles.has(b), `comparaison sans organisation : ${a} / ${b}`);
});

test("République souveraine : dans la frise de LFI et la sienne, pas dans celles des ancêtres de LFI", () => {
  const rs = "Q63978533";
  const lfi = "Q27978402";
  assert.ok(genealogie(index, lfi).descendants.has(rs));
  assert.ok(genealogie(index, rs).ancetres.has(lfi));
  const parents = [...genealogie(index, lfi, { secondaires: true }).ancetres.keys()]; // PG, POI, GES : composantes
  assert.ok(parents.length);
  for (const q of parents) assert.ok(!genealogie(index, q, { secondaires: true }).ids.has(rs), index.orgs.get(q).sigle);
  assert.equal(index.orgs.get(rs).dans_arbre, false);
});

test("République souveraine est citée dans les scissions de la fiche de LFI", () => {
  const f = index.orgs.get("Q27978402").faits.find((x) => x.r === "Scissions");
  assert.match(f.t, /\{\{org:Q63978533\}\} \(2019\)/);
});

test("frise des Écologistes : les organisations qui rejoignent les Verts sont placées dessous", () => {
  const m = placer(index, genealogie(index, "Q613786"), { pxParAn: 10 });
  const rang = (q) => m.boites.find((b) => b.o.id === q).rang;
  const verts = rang("Q743390");
  for (const q of ["Q60847228", "fr:Les Verts - Confédération écologiste", "Q557045", "Q104212739"]) {
    assert.ok(rang(q) > verts, `${q} sous les Verts`);
  }
});

test("une absorption ne transmet pas l'histoire : le PSU (1960) est montré aux Écologistes, pas ses ancêtres", () => {
  const g = genealogie(index, "Q613786");
  assert.ok(g.ancetres.has(id("PSU (1960)")));
  assert.ok(!g.ancetres.has(id("PCF (1920)")) && !g.ancetres.has(id("SFIO")));
});

test("LFI procède de ses membres et de leur histoire : PS, puis PG, puis LFI", () => {
  const g = genealogie(index, id("LFI"), { secondaires: true });
  for (const sigle of ["PG", "POI", "GES", "PS", "SFIO", "Ensemble !"]) assert.ok(g.ancetres.has(id(sigle)), sigle);
});

test("couloirs : LFI a une branche par membre, sans chevauchement entre couloirs", () => {
  const g = genealogie(index, id("LFI"), { secondaires: true });
  const liste = couloirs(index, g);
  const titres = liste.map((c) => c.titre);
  for (const s of ["PG", "POI", "GES"]) assert.ok(titres.includes(`${s} et ses origines`), titres.join(" | "));
  assert.equal(liste.reduce((n, c) => n + c.ids.size, 0), g.ids.size, "chaque organisation dans un seul couloir");
  const m = placer(index, g, { parBranches: true });
  for (const c of m.couloirs) {
    for (const b of m.boites) assert.equal(c.ids.has(b.o.id), b.yc > c.y0 && b.yc < c.y1, `${b.o.sigle} / ${c.titre}`);
  }
});

test("VLC : une scission du PCMLF en 1968, pas une absorption à la mort du PCMLF", () => {
  const l = donnees.liens.find((x) => x.a === "Q3366229" && x.b === "Q3561492");
  assert.equal(l.rel, "scission");
  assert.equal(Math.floor(l.t), 1968);
});

test("OCF : scission du PRCF, communiste, dans les frises du PRCF et du PCF", () => {
  const ocf = "fr:Organisation communiste de France";
  assert.equal(index.orgs.get(ocf).famille, "communistes");
  for (const s of ["PRCF", "PCF (1920)"]) assert.ok(genealogie(index, id(s)).descendants.has(ocf), s);
  assert.ok(genealogie(index, ocf).ancetres.has(id("PCF (1920)")));
});

test("couloirs : un lien entre couloirs est tracé s'il ne traverse aucune case, sinon c'est un renvoi", () => {
  for (const [sigle, secondaires] of [["LFI", true], ["PCF (1920)", false], ["SFIO", false]]) {
    const m = placer(index, genealogie(index, id(sigle), { secondaires }), { parBranches: true });
    const dans = (q) => m.couloirs.findIndex((c) => c.ids.has(q));
    for (const t of m.traits.filter((x) => !x.continuation)) {
      if (dans(t.l.a) === dans(t.l.b)) { assert.equal(t.renvoi, false); continue; }
      const sur = m.boites.some((x) => x.o.id !== t.l.a && x.o.id !== t.l.b && t.pts.some(([u, v], i) => {
        if (!i) return false;
        const [w, z] = t.pts[i - 1];
        return Math.min(u, w) < x.x1 - 1 && Math.max(u, w) > x.x0 + 1 && Math.min(v, z) < x.yc + 8
          && Math.max(v, z) > x.yc - 8;
      }));
      if (!t.renvoi) assert.ok(!sur, `${sigle} : ${t.l.a} -> ${t.l.b} traverse une case`);
    }
    assert.ok(m.renvois.every((r) => r.x >= 0), "étiquettes dans le dessin");
  }
});

test("couloirs du PCF : la SFIO touche le PS", () => {
  const m = placer(index, genealogie(index, id("PCF (1920)")), { parBranches: true });
  const b = (s) => m.boites.find((x) => x.o.id === id(s));
  assert.equal(b("SFIO").rang, b("PS").rang);
  assert.ok(Math.abs(b("SFIO").x1 - b("PS").x0) < 3);
});

test("un clic sur LFI montre ses membres ; la GES l'est de 2017 à 2024", () => {
  const lfi = id("LFI");
  const g = genealogie(index, lfi);
  for (const sigle of ["PG", "POI", "GES", "PS"]) assert.ok(g.ancetres.has(id(sigle)), sigle);
  assert.ok(index.orgs.get(lfi).faits.find((f) => f.r === "Membres").t.includes(`{{org:${id("GES")}}} (2017–2024)`));
});

test("arbre complet : chaque lien écrit seulement a un message à ses deux bouts et un trait", () => {
  const svg = readFileSync(new URL("../public/arbre.svg", import.meta.url), "utf-8");
  const val = (t, k) => t.match(new RegExp(` ${k}="([^"]*)"`))?.[1].replaceAll("&#x27;", "'");
  const paires = (motif) => (svg.match(motif) || []).filter((t) => val(t, "data-a") && val(t, "data-b"))
    .map((t) => `${val(t, "data-a")}>${val(t, "data-b")}`);
  const traces = new Set(paires(/<g class="(lien|continuation|marque-fusion)"[^>]*>/g));
  const ecrites = new Set(paires(/<text [^>]*class="renvoi"[^>]*>/g).filter((p) => !traces.has(p)));
  const barres = new Map((svg.match(/<rect class="barre"[^>]*>/g)).map((t) => [val(t, "data-id").replaceAll("&#x27;", "'"),
    { x: +val(t, "x"), y: +val(t, "y"), w: +val(t, "width"), h: +val(t, "height") }]));
  const liens = donnees.liens.filter((l) => ecrites.has(`${l.a}>${l.b}`));
  assert.equal(liens.length, ecrites.size, "chaque phrase correspond à un lien des données");
  const r = renvoisArbre(barres, [], liens, { X: (t) => 240 + (t - 1870) * 13, mesurer: (s) => s.length * 5,
    sigle: (q) => index.orgs.get(q).sigle });
  assert.equal(r.traces.size, liens.length);
  for (const l of liens) {
    for (const [q, bout] of [[l.a, "depart"], [l.b, "arrivee"]]) {
      assert.ok(r.messages.some((m) => m.org === q && m.bout === bout && m.liens.includes(l)), `${l.a} -> ${l.b}`);
    }
  }
});
