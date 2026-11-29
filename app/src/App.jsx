import React, { useEffect, useMemo, useRef, useState } from "react";
import { BARRE_H, INTER, MODES_COMPARAISON, chercher, comparer, genealogie, indexer, placer,
  placerInternationales } from "./genealogie.js";

const DEPOT = "https://github.com/srcchi/GeneaGauche";
const SIGNALER = `${DEPOT}/issues/new?template=erreur.yml`;
// Parcours guidés de l'accueil : une organisation (par son sigle) et les réglages de sa frise
const PARCOURS = [
  { sigle: "PS", titre: "La famille socialiste", texte: "Des premiers partis socialistes à la SFIO, puis au PS et à ses scissions." },
  { sigle: "PCF (1920)", titre: "Le communisme depuis Tours", texte: "La scission de 1920 et tout ce qui en descend." },
  { sigle: "Les Écologistes", titre: "L'écologie politique", texte: "Des fédérations des années 1970 aux Écologistes d'aujourd'hui." },
  { sigle: "LCR (1974)", titre: "Les trotskystes, de la LCR au NPA", texte: "La lignée de la Quatrième Internationale (Secrétariat unifié)." },
  { sigle: "OCI", titre: "Le courant lambertiste", texte: "De l'OCI au POI et au POID." },
  { sigle: "LFI", titre: "La France insoumise et ses composantes", texte: "Avec les liens secondaires : organisations membres et passages.", secondaires: true },
  { sigle: "MCFml", titre: "Les maoïstes", texte: "Le MCF(ml), le PCMLF et leurs héritiers." },
  { sigle: "FA", titre: "Les anarchistes et libertaires", texte: "La Fédération anarchiste et sa lignée." },
];
// Comparaisons proposées : deux organisations (par leur sigle)
const COMPARAISONS = [["LFI", "PS"], ["PCF (1920)", "PSOP"], ["Les Écologistes", "PS"], ["LO", "PS"], ["NPA (2009)", "LO"]];

// Adresses partageables : #Q170972 (et « +secondaires ») ; #comparer/Q…/Q…
function lireAdresse() {
  const h = decodeURIComponent(window.location.hash.replace(/^#/, ""));
  if (h === "entrisme") return { mode: "entrisme", secondaires: false };
  if (h === "internationales") return { mode: "internationales", secondaires: false };
  if (h.startsWith("internationale/")) return { mode: "internationale", id: h.slice(15), secondaires: false };
  if (h.startsWith("comparer/")) {
    const [, a, b] = h.split("/");
    return { mode: "comparer", a: a || null, b: b || null, secondaires: false };
  }
  const [id, opt] = h.split("+");
  return { mode: id ? "org" : "accueil", id: id || null, secondaires: opt === "secondaires" };
}
const adresseComparer = (a, b) => `comparer/${a || ""}/${b || ""}`;

let canvas;
function mesurer(texte, taille = 12, gras = true) {
  canvas = canvas || document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  ctx.font = `${gras ? "bold " : ""}${taille}px Arial, Helvetica, sans-serif`;
  return ctx.measureText(texte).width;
}

function texteSur(fond) {
  const c = fond.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);
  const lin = (x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
  const L = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return L > 0.4 ? "#1A1A1A" : "#FFFFFF";
}

export default function App() {
  const [donnees, setDonnees] = useState(null);
  const [erreur, setErreur] = useState(null);
  const [adresse, setAdresse] = useState(lireAdresse);
  const [pxParAn, setPxParAn] = useState(null); // null : ajustée à la largeur de la vue
  const [profondeur, setProfondeur] = useState(Infinity);
  const [couleurs, setCouleurs] = useState("famille"); // « courant » : courants du trotskysme (dessin de WikiRouge)

  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}graphe.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then(setDonnees)
      .catch((e) => setErreur(String(e)));
    const suivre = () => setAdresse(lireAdresse());
    window.addEventListener("hashchange", suivre);
    return () => window.removeEventListener("hashchange", suivre);
  }, []);

  const index = useMemo(() => (donnees ? indexer(donnees) : null), [donnees]);
  const aller = (id, secondaires = adresse.secondaires) => {
    window.location.hash = id ? `${id}${secondaires ? "+secondaires" : ""}` : "";
  };

  if (erreur) return <p className="message">Impossible de charger les données ({erreur}).</p>;
  if (!index) return <p className="message">Chargement…</p>;
  const choisie = adresse.id && index.orgs.get(adresse.id);

  return (
    <div className="appli">
      <header>
        <a className="titre" href="../index.html">Généalogie de la gauche française</a>
        <Recherche organisations={donnees.organisations} onChoisir={(o) => aller(o.id)} />
        <nav>
          <a href="../arbres/arbre.html">Arbre complet</a>
          <a href={SIGNALER} target="_blank" rel="noopener">Signaler une erreur</a>
        </nav>
      </header>
      {adresse.mode === "internationales" ? (
        <ArbreInternationales index={index} donnees={donnees} aller={aller} />
      ) : adresse.mode === "internationale" ? (
        <Internationale index={index} donnees={donnees} id={adresse.id} aller={aller} />
      ) : adresse.mode === "entrisme" ? (
        <Entrisme index={index} donnees={donnees} aller={aller} />
      ) : adresse.mode === "comparer" ? (
        <Comparaison index={index} donnees={donnees} a={adresse.a} b={adresse.b} aller={aller} />
      ) : choisie ? (
        <main>
          <section className="frise">
            <div className="reglages">
              <label>
                <input type="checkbox" checked={adresse.secondaires}
                  onChange={(e) => aller(choisie.id, e.target.checked)} />
                Liens secondaires (composantes, filiations)
              </label>
              <label>
                Générations
                <select value={String(profondeur)} onChange={(e) => setProfondeur(Number(e.target.value))}>
                  <option value="1">1</option>
                  <option value="2">2</option>
                  <option value="3">3</option>
                  <option value="Infinity">toutes</option>
                </select>
              </label>
              <label>
                Couleurs
                <select value={couleurs} onChange={(e) => setCouleurs(e.target.value)}>
                  <option value="famille">par famille</option>
                  <option value="courant">par courant (trotskysme)</option>
                </select>
              </label>
              <label>
                Échelle
                <input type="range" min="3" max="30" value={pxParAn || 10}
                  onChange={(e) => setPxParAn(Number(e.target.value))} />
                {pxParAn && <button className="ajuster" onClick={() => setPxParAn(null)}>Ajuster</button>}
              </label>
            </div>
            <Frise index={index} id={choisie.id} secondaires={adresse.secondaires} profondeur={profondeur}
              pxParAn={pxParAn} aller={aller} couleurs={couleurs} />
            <Legende styles={index.styles} />
          </section>
          <Fiche o={choisie} index={index} donnees={donnees} aller={aller} />
        </main>
      ) : (
        <Accueil index={index} donnees={donnees} aller={aller} inconnue={adresse.id} />
      )}
      <footer>
        Données : citations de <a href="https://fr.wikipedia.org/">Wikipédia</a> (licence{" "}
        <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.fr">CC BY-SA 4.0</a>, chaque citation renvoie à
        son article) et <a href="https://www.wikidata.org/">Wikidata</a> (CC0). Données du {donnees.genere_le}.{" "}
        <a href={DEPOT}>Méthode, code et données</a>.
      </footer>
    </div>
  );
}

// Scénario « Entrisme » : pour chaque organisation entriste, vers quels partis et à quels moments
// (data/manuel/entrisme.csv validé à la main, scripts/export.py). Un soutien sans entrisme (Révolution et La
// France insoumise depuis 2016) est dessiné avec un contour en tirets.
function Entrisme({ index, donnees, aller }) {
  const conteneur = useRef(null);
  const [largeur, setLargeur] = useState(1000);
  useEffect(() => {
    const c = conteneur.current;
    if (!c || typeof ResizeObserver === "undefined") return undefined;
    const obs = new ResizeObserver(() => setLargeur(c.clientWidth));
    obs.observe(c);
    return () => obs.disconnect();
  }, []);
  const cas = donnees.entrismes || [];
  const groupes = [];
  for (const e of cas) {
    let g = groupes.find((x) => x.id === e.entriste);
    if (!g) {
      g = { id: e.entriste, o: index.orgs.get(e.entriste), cas: [] };
      groupes.push(g);
    }
    g.cas.push(e);
  }
  groupes.sort((a, b) => a.o.debut - b.o.debut);
  const fin = (o) => (o.fin != null ? o.fin : index.aujourdhui);
  const t0 = Math.floor(Math.min(...groupes.map((g) => g.o.debut)) / 10) * 10;
  const t1 = Math.ceil(index.aujourdhui);
  const G = 170; // colonne des noms
  const X = (t) => G + ((t - t0) / (t1 - t0)) * (largeur - G - 30);
  const H_ORG = 14;
  const H_CAS = 22;
  let y = 34;
  const rangs = groupes.map((g) => {
    const dates = g.cas.filter((e) => e.debut != null);
    const sans = g.cas.filter((e) => e.debut == null);
    const r = { g, y, dates, sans };
    y += H_ORG + 8 + (dates.length + sans.length) * H_CAS + 18;
    return r;
  });
  const hauteur = y;
  const annees = [];
  for (let a = t0; a <= t1; a += 10) annees.push(a);
  const [survol, setSurvol] = useState(null);
  const verbe = (e) => (e.nature === "soutien" ? "soutien à" : "dans");
  const court = (q) => index.orgs.get(q).sigle.replace(/ \(\d{4}\)$/, ""); // « PCF (1920) (1930) » : une seule date
  const periode = (e) => (e.debut == null ? "date inconnue"
    : e.fin != null ? `${e.debut}–${e.fin}` : e.nature === "soutien" ? `depuis ${e.debut}` : `${e.debut}`);
  return (
    <main className="vue-entrisme">
      <section className="frise">
        <h1 className="titre-vue">L'entrisme</h1>
        <p className="resume">
          Des militants d'une organisation entrent, de façon concertée, dans une autre pour en infléchir l'orientation.
          Chaque ligne montre vers quel parti, à quel moment ; un contour en tirets marque un soutien sans entrisme.
          Survolez un segment pour sa citation, cliquez pour la fiche.
        </p>
        <div className="cadre-frise">
          <div className="defilement entrisme" ref={conteneur} onMouseLeave={() => setSurvol(null)}>
            <svg width={largeur} height={hauteur} role="img" aria-label="Entrisme, par organisation et dans le temps">
              {annees.map((a) => (
                <g key={a}>
                  <line x1={X(a)} x2={X(a)} y1={24} y2={hauteur} className="graduation" />
                  <text x={X(a)} y={16} className="annee">{a}</text>
                </g>
              ))}
              {rangs.map(({ g, y: yg, dates, sans }) => (
                <g key={g.id}>
                  <text x={8} y={yg + 11} className="nom-entriste" onClick={() => aller(g.id)}>{g.o.sigle}</text>
                  <rect x={X(g.o.debut)} y={yg} width={Math.max(3, X(fin(g.o)) - X(g.o.debut))} height={H_ORG} rx="3"
                    fill={g.o.couleur} className="org-entriste" onClick={() => aller(g.id)}>
                    <title>{`${g.o.nom} (${g.o.an_debut}–${g.o.actif ? "" : g.o.an_fin || "?"})`}</title>
                  </rect>
                  {dates.map((e, i) => {
                    const h = index.orgs.get(e.hote);
                    const xa = X(e.debut);
                    const xb = X(e.fin != null ? e.fin : e.nature === "soutien" ? index.aujourdhui : e.debut + 1);
                    const yc = yg + H_ORG + 8 + i * H_CAS;
                    const texte = `${verbe(e)} ${court(e.hote)} (${periode(e)})`;
                    // l'étiquette à droite du segment, ou à gauche s'il n'y a plus la place
                    const aGauche = Math.max(xa, xb) + 6 + texte.length * 6.6 > largeur - 4;
                    return (
                      <g key={i} className="cas-entrisme" onClick={() => aller(e.hote)}
                        onMouseMove={(ev) => {
                          const c = conteneur.current.getBoundingClientRect();
                          setSurvol({ e, x: ev.clientX - c.left, y: ev.clientY - c.top, w: c.width });
                        }}>
                        <line x1={xa} x2={xa} y1={yg + H_ORG} y2={yc + 7} stroke={g.o.couleur} strokeWidth="1.5" />
                        <rect x={xa} y={yc} width={Math.max(6, xb - xa)} height={14} rx="3" fill={h.couleur}
                          fillOpacity={e.nature === "soutien" ? 0.35 : 1} stroke={e.nature === "soutien" ? h.couleur : "none"}
                          strokeWidth="1.5" strokeDasharray={e.nature === "soutien" ? "4 2" : undefined} />
                        <text x={aGauche ? xa - 6 : Math.max(xa, xb) + 6} y={yc + 11} className="etiquette-cas"
                          textAnchor={aGauche ? "end" : "start"}>{texte}</text>
                      </g>
                    );
                  })}
                  {sans.map((e, i) => (
                    <text key={`s${i}`} x={X(g.o.debut)} y={yg + H_ORG + 8 + (dates.length + i) * H_CAS + 11}
                      className="etiquette-cas sans-date" onClick={() => aller(e.hote)}>
                      {`${verbe(e)} ${court(e.hote)} (date inconnue)`}
                      <title>{e.citation}</title>
                    </text>
                  ))}
                </g>
              ))}
            </svg>
          </div>
          {survol && (
            <div className="survol" style={{ left: Math.max(4, survol.x + 300 > survol.w ? survol.x - 300 : survol.x + 16), top: survol.y + 18 }}>
              <strong>
                {index.orgs.get(survol.e.entriste).sigle} {verbe(survol.e)} {index.orgs.get(survol.e.hote).sigle}
              </strong>
              <span className="survol-dates">{periode(survol.e)}</span>
              <q>{survol.e.citation}</q>
              <span className="survol-source">{survol.e.source}</span>
            </div>
          )}
        </div>
      </section>
      <aside className="fiche">
        <h1>Les cas documentés</h1>
        <ol className="sources">
          {rangs.flatMap(({ g }) => g.cas).map((e, i) => {
            const o = index.orgs.get(e.entriste);
            const h = index.orgs.get(e.hote);
            return (
              <li key={i}>
                <button className="lien-org" onClick={() => aller(o.id)} title={o.nom}>{o.sigle}</button>{" "}
                {verbe(e)}{" "}
                <button className="lien-org" onClick={() => aller(h.id)} title={h.nom}>{h.sigle}</button>{" "}
                ({periode(e)}) : <q>{e.citation}</q>{" "}
                {e.url ? <a href={e.url} target="_blank" rel="noopener">{e.source}</a> : <span>{e.source}</span>}
              </li>
            );
          })}
        </ol>
        <p className="signaler">
          Chaque cas a été validé à la main ; les sources le disent rarement de façon explicite. Un cas manque ou est
          faux ? <a href={SIGNALER} target="_blank" rel="noopener">Signalez-le</a>, avec sa source.
        </p>
      </aside>
    </main>
  );
}

// Scénario « Internationale » : la frise des Internationales (filiations citées) et, pour celle choisie, ses
// sections françaises. Les Internationales sont données à la frise comme des organisations, leurs filiations
// comme des liens : même mise en page que les généalogies de partis.
const STYLES_INTER = {
  filiation: { nom: "filiation", couleur: "#3D3D3D", epaisseur: 2 },
  "se réclame": { nom: "se réclame de", couleur: "#7F7F7F", tirets: "2 3", epaisseur: 1.4 },
};

function indexInternationales(donnees) {
  const datees = donnees.internationales.filter((i) => /^\d{4}$/.test(i.debut || ""));
  const organisations = datees.map((i) => ({
    id: i.id, nom: i.nom, sigle: i.sigle || i.nom, couleur: i.couleur, debut: Number(i.debut),
    courant: i.courant, couleur_courant: i.couleur_courant,
    fin: /^\d{4}$/.test(i.fin || "") ? Number(i.fin) : null, an_debut: Number(i.debut), an_fin: i.fin || null,
    actif: !i.fin, dans_arbre: true,
  }));
  return indexer({
    organisations, aujourdhui: donnees.aujourdhui,
    liens: (donnees.filiations_inter || []).map((l) => ({ ...l, nom: l.rel })),
    styles_liens: { ...donnees.styles_liens, ...STYLES_INTER },
  });
}

// Scénario « Arbre des Internationales » (#internationales), d'après l'arbre de la Quatrième Internationale de
// WikiRouge : le temps descend, couleurs des courants, dirigeants sur les scissions, sections françaises sous
// chaque Internationale, encadrés d'histoire. Nos données (citées) et le dessin (CC0, attribué) sont distingués.
function ArbreInternationales({ index, donnees, aller }) {
  const arbre = donnees.arbre_internationales;
  const m = useMemo(() => placerInternationales(arbre, { aujourdhui: Math.floor(donnees.aujourdhui) }),
    [arbre, donnees.aujourdhui]);
  const conteneur = useRef(null);
  const [survol, setSurvol] = useState(null);
  const montrer = (e, info) => {
    const c = conteneur.current.getBoundingClientRect();
    setSurvol({ ...info, x: e.clientX - c.left + conteneur.current.scrollLeft, y: e.clientY - c.top + conteneur.current.scrollTop,
      w: c.width + conteneur.current.scrollLeft });
  };
  const nomDe = (id) => arbre.internationales.find((n) => n.id === id)?.sigle || id;
  const courants = new Map();
  for (const n of arbre.internationales) if (n.courant) courants.set(n.courant, n.couleur);
  const ouvrir = (n) => { if (n.page) window.location.hash = `internationale/${n.page}`; };
  // deux « AIT » (1864 et 1922) : l'année les distingue
  const doublons = new Set(arbre.internationales.map((n) => n.sigle)
    .filter((s, i, t) => t.indexOf(s) !== i));
  const etiquette = (n) => {
    const s = doublons.has(n.sigle) ? `${n.sigle} (${n.debut})` : n.sigle;
    return s.length > 15 ? `${s.slice(0, 14)}…` : s;
  };
  return (
    <main>
      <section className="frise">
        <h1 className="titre-vue">L'arbre des Internationales</h1>
        <p className="resume">
          {arbre.internationales.length} Internationales, de l'Association internationale des travailleurs à
          aujourd'hui. Le temps descend ; chaque filiation part du trait de l'Internationale mère, à l'année où la
          fille apparaît. Cliquez sur une Internationale pour sa frise et ses sections françaises.
        </p>
        <div className="cadre-frise">
          <div className="defilement arbre-inter" ref={conteneur} onMouseLeave={() => setSurvol(null)}>
            <svg width={m.largeur} height={m.hauteur} role="img" aria-label="Arbre des Internationales" className="dessin">
              {m.decennies.map((d) => (
                <g key={d.an}>
                  <line x1={0} x2={m.largeur} y1={d.y} y2={d.y} className="graduation" />
                  <text x={6} y={d.y + 4} className="annee-axe">{d.an}</text>
                </g>
              ))}
              {m.boites.filter((b) => b.trait).map((b) => (
                <line key={`t-${b.n.id}`} x1={b.x + 10} x2={b.x + 10} y1={b.y + INTER.BOITE_H} y2={b.yFin}
                  stroke={b.n.couleur} strokeWidth="3" strokeDasharray={b.trait === "pointille" ? "3 4" : undefined}
                  opacity={b.trait === "pointille" ? 0.6 : 0.9} />
              ))}
              {m.traits.map((t, i) => {
                const [[x0, y0], [x1, y1]] = t.pts;
                const coul = arbre.internationales.find((n) => n.id === t.f.b).couleur;
                const wr = t.f.source === "WikiRouge";
                return (
                  <g key={i} className="lien" onMouseMove={(e) => montrer(e, { type: "filiation", f: t.f })}>
                    <path d={`M${x0},${y0} L${x1},${y1}`} stroke="transparent" strokeWidth="10" />
                    <path d={`M${x0},${y0} L${x1},${y1}`} stroke={coul} strokeWidth={t.principale ? 2.2 : 1.4}
                      strokeDasharray={t.principale ? undefined : "5 3"} opacity={wr ? 0.75 : 1} />
                    <circle cx={x0} cy={y0} r="3.5" fill="#fff" stroke={coul} strokeWidth="2" />
                    {t.f.t && <text x={x0 - 5} y={y0 - 5} className="annee-scission">{Math.floor(t.f.t)}</text>}
                    {t.f.dirigeants?.length > 0 && y0 === y1 && (
                      <text x={(x0 + x1) / 2} y={y0 - 5} className="etiquette-dirigeants" textAnchor="middle">
                        {nomsCourts(t.f.dirigeants)}
                      </text>
                    )}
                  </g>
                );
              })}
              {m.boites.map((b) => {
                const n = b.n;
                const encre = texteSur(n.couleur);
                return (
                  <g key={n.id} className={`boite-inter${n.page ? " cliquable" : ""}`}
                    onMouseMove={(e) => montrer(e, { type: "inter", n })} onClick={() => ouvrir(n)}
                    role={n.page ? "button" : undefined} tabIndex={n.page ? 0 : undefined} aria-label={n.nom}
                    onKeyDown={(e) => e.key === "Enter" && ouvrir(n)}>
                    <rect x={b.x} y={b.y} width={INTER.BOITE_L} height={INTER.BOITE_H} rx="11" fill={n.couleur}
                      stroke={n.nous ? "none" : "#333"} strokeDasharray={n.nous ? undefined : "3 2"} />
                    <text x={b.x + INTER.BOITE_L / 2} y={b.y + 15} className="sigle-inter" fill={encre} textAnchor="middle">
                      {etiquette(n)}
                    </text>
                    {n.sections.length > 0 && (
                      <text x={b.x + 18} y={b.y + INTER.BOITE_H + 12} className="sections-inter">
                        FR :{" "}
                        {sectionsCourtes(n.sections, index).map(({ s, texte }, i) => (
                          <tspan key={s} className="lien-section" onClick={(e) => { e.stopPropagation(); aller(s); }}>
                            {i ? ", " : ""}{texte}
                          </tspan>
                        ))}
                        {sectionsCourtes(n.sections, index).length === 0
                          ? `${n.sections.length} section${n.sections.length > 1 ? "s" : ""}`
                          : sectionsCourtes(n.sections, index).length < n.sections.length ? "…" : ""}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
            {survol && (
              <div className="survol" style={{ left: Math.max(4, survol.x + 300 > survol.w ? survol.x - 300 : survol.x + 16), top: survol.y + 18 }}>
                {survol.type === "inter" ? (
                  <>
                    <strong>{survol.n.nom}</strong>
                    <span className="survol-dates">
                      {survol.n.approx ? "vers " : ""}{survol.n.debut}–{survol.n.fin ?? (survol.n.fin_inconnue ? "?" : "")}
                    </span>
                    {survol.n.courant && <span className="survol-dates">courant : {survol.n.courant}</span>}
                    {survol.n.sections.length > 0 && (
                      <span>Sections françaises : {survol.n.sections.map((s) => index.orgs.get(s)?.sigle || s).join(", ")}</span>
                    )}
                    <span className="survol-note">
                      {survol.n.nous ? "Dans nos données" : "D'après le dessin de WikiRouge seulement"}
                    </span>
                    {survol.n.page && <span className="survol-aide">Clic : sa frise et ses sections</span>}
                  </>
                ) : (
                  <>
                    <strong>{survol.f.rel}</strong>
                    <span>{nomDe(survol.f.a)} → {nomDe(survol.f.b)}{survol.f.t ? `, ${Math.floor(survol.f.t)}` : ""}</span>
                    {survol.f.dirigeants?.length > 0 && <span className="survol-dates">menée par {survol.f.dirigeants.join(", ")}</span>}
                    {survol.f.source !== "WikiRouge" && survol.f.citation && <q>{survol.f.citation}</q>}
                    <span className="survol-source">{survol.f.source === "WikiRouge" ? "d'après le dessin de WikiRouge" : survol.f.source}</span>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </section>
      <aside className="fiche">
        <h1>Lire l'arbre</h1>
        <ul className="legende-arbre">
          <li><svg width="34" height="14" aria-hidden="true"><rect width="34" height="14" rx="7" fill="#8a8790" /></svg>
            Internationale de nos données (dates et filiations citées)</li>
          <li><svg width="34" height="14" aria-hidden="true"><rect x="1" y="1" width="32" height="12" rx="6" fill="#8a8790"
            stroke="#333" strokeDasharray="3 2" /></svg> d'après le dessin de WikiRouge seulement (« vers » : année lue sur son axe)</li>
          <li>Trait plein : durée connue ; pointillé : jusqu'à sa dernière filiation connue.</li>
          <li>Trait en tirets : filiation secondaire (fusion, « se réclame de »).</li>
        </ul>
        {courants.size > 0 && (
          <>
            <h2>Courants</h2>
            <ul className="legende-arbre">
              {[...courants].map(([nom, c]) => (
                <li key={nom}><svg width="22" height="12" aria-hidden="true"><rect width="22" height="12" rx="3" fill={c} /></svg>{nom}</li>
              ))}
            </ul>
          </>
        )}
        {arbre.notes.length > 0 && (
          <>
            <h2>Repères</h2>
            <dl className="reperes">
              {arbre.notes.map((n, i) => (
                <React.Fragment key={i}><dt>vers {n.annee}</dt><dd>{n.texte}</dd></React.Fragment>
              ))}
            </dl>
          </>
        )}
        <p className="source-courants">
          Inspiré de l'<a href="https://wikirouge.net/nowiki/arbres/" target="_blank" rel="noopener">arbre de la Quatrième
          Internationale de WikiRouge</a> (licence CC0) : la branche trotskyste, ses courants, ses dirigeants et ses
          repères viennent de ce dessin, sans citation ; le reste vient de nos données.
        </p>
      </aside>
    </main>
  );
}

// Sections françaises sous une boîte : des sigles courts, dans la largeur d'une colonne (environ 20 signes)
function sectionsCourtes(ids, index) {
  const res = [];
  let n = 4;
  for (const s of ids) {
    const texte = index.orgs.get(s)?.sigle || s;
    if (texte.length > 14 || n + texte.length > 22) break;
    res.push({ s, texte });
    n += texte.length + 2;
  }
  return res;
}

function Internationale({ index, donnees, id, aller }) {
  const idx = useMemo(() => indexInternationales(donnees), [donnees]);
  const inter = donnees.internationales.find((i) => i.id === id);
  const choisir = (q) => { window.location.hash = `internationale/${q}`; };
  if (!inter) return <p className="message">Internationale introuvable : {id}.</p>;
  const nomDe = (q) => {
    const i = donnees.internationales.find((x) => x.id === q);
    return i ? i.sigle || i.nom : q;
  };
  const filiations = (donnees.filiations_inter || []).filter((l) => l.a === id || l.b === id);
  const sections = inter.membres.filter((m) => index.orgs.has(m.id))
    .sort((a, b) => (a.debut || "9999").localeCompare(b.debut || "9999"));
  return (
    <main>
      <section className="frise">
        <h1 className="titre-vue">{inter.nom}</h1>
        {idx.orgs.has(id) ? (
          <Frise index={idx} id={id} secondaires aller={choisir} couleurs="courant" dirigeants
            resume="Les Internationales dont elle est issue et celles qui en sont issues." />
        ) : (
          <p className="resume">Pas de date de fondation dans les sources : pas de frise.</p>
        )}
      </section>
      <aside className="fiche">
        <h1>{inter.nom}</h1>
        <p className="sous-titre">
          {inter.sigle && <strong>{inter.sigle}</strong>} {inter.debut || "?"}–{inter.fin || "aujourd'hui"}
        </p>
        {filiations.length > 0 && <h2>Filiation</h2>}
        <ol className="sources">
          {filiations.map((l, i) => (
            <li key={i}>
              {l.b === id ? <>Issue de </> : <>A donné </>}
              <button className="lien-org" onClick={() => choisir(l.b === id ? l.a : l.b)}>
                {nomDe(l.b === id ? l.a : l.b)}
              </button>{" "}
              ({l.rel}{l.t ? `, ${Math.floor(l.t)}` : ""}){l.dirigeants?.length > 0 &&
                <>, menée par {l.dirigeants.join(", ")} (d'après l'arbre de WikiRouge)</>}{l.citation && <> : <q>{l.citation}</q></>}{" "}
              {l.url ? <a href={l.url} target="_blank" rel="noopener">{l.source}</a> : <span>{l.source}</span>}
            </li>
          ))}
        </ol>
        <h2>Sections françaises</h2>
        {sections.length ? (
          <ul className="sections-fr">
            {sections.map((m) => {
              const o = index.orgs.get(m.id);
              return (
                <li key={m.id}>
                  <button className="lien-org" onClick={() => aller(o.id)} title={o.nom}>{o.sigle}</button>{" "}
                  {m.dates_connues && m.debut ? `${m.debut}–${m.fin || ""}` : "(dates à préciser)"}
                </li>
              );
            })}
          </ul>
        ) : (
          <p>Aucune section française documentée.</p>
        )}
        <p className="signaler">
          Une erreur ? <a href={SIGNALER} target="_blank" rel="noopener">Signalez-la</a>, avec sa source.
        </p>
      </aside>
    </main>
  );
}

function parSigle(donnees, sigle) {
  return donnees.organisations.find((o) => o.sigle === sigle) || null;
}

function Accueil({ index, donnees, aller, inconnue }) {
  const parcours = PARCOURS.map((p) => ({ ...p, o: parSigle(donnees, p.sigle) })).filter((p) => p.o);
  const comparaisons = COMPARAISONS.map(([x, y]) => [parSigle(donnees, x), parSigle(donnees, y)])
    .filter(([x, y]) => x && y);
  const [a, setA] = useState(null);
  const [b, setB] = useState(null);
  // organisations actives, par famille, dans l'ordre des familles de l'arbre
  const actives = Object.entries(donnees.familles).map(([cle, f]) => ({
    cle, ...f,
    orgs: donnees.organisations.filter((o) => o.actif && o.famille === cle)
      .sort((x, y) => x.sigle.localeCompare(y.sigle, "fr")),
  })).filter((f) => f.orgs.length);
  const reliees = donnees.organisations.filter((o) => index.entrants.has(o.id) || index.sortants.has(o.id));
  const hasard = () => aller(reliees[Math.floor(Math.random() * reliees.length)].id);
  const resume = (o, secondaires) => {
    const g = genealogie(index, o.id, { secondaires });
    return `${g.ancetres.size} ancêtre${g.ancetres.size > 1 ? "s" : ""}, ${g.descendants.size} descendant${g.descendants.size > 1 ? "s" : ""}`;
  };
  return (
    <div className="accueil">
      {inconnue && <p className="message">Organisation introuvable : {inconnue}.</p>}
      <p className="intro">
        Cherchez une organisation par son nom ou son sigle : sa généalogie s'affiche sur une frise, avec ses ancêtres
        et ses descendants, y compris les petites organisations absentes de l'arbre complet. Sa fiche donne chaque
        fait avec la citation qui le justifie.{" "}
        <button className="lien-bouton" onClick={hasard}>Une organisation au hasard</button>
      </p>

      <section>
        <h2>Parcours</h2>
        <ul className="cartes">
          {parcours.map((p) => (
            <li key={p.sigle}>
              <button className="carte" style={{ "--teinte": p.o.couleur }} onClick={() => aller(p.o.id, !!p.secondaires)}>
                <span className="carte-titre">{p.titre}</span>
                <span className="carte-texte">{p.texte}</span>
                <span className="carte-pied"><strong>{p.o.sigle}</strong> · {resume(p.o, !!p.secondaires)}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2>Les Internationales</h2>
        <p>Leurs filiations, de l'Association internationale des travailleurs à aujourd'hui, et leurs sections françaises.</p>
        {donnees.arbre_internationales && (
          <a className="carte carte-large" href="#internationales" style={{ "--teinte": "#b03a2e" }}>
            <span className="carte-titre">L'arbre des Internationales</span>
            <span className="carte-texte">
              Toutes les Internationales sur un même arbre, le temps qui descend, les scissions et leurs dirigeants,
              d'après l'arbre de la Quatrième Internationale de WikiRouge.
            </span>
            <span className="carte-pied">{donnees.arbre_internationales.internationales.length} Internationales</span>
          </a>
        )}
        <ul className="puces">
          {donnees.internationales.filter((i) => i.debut).map((i) => (
            <li key={i.id}>
              <a className="puce-inter" style={{ background: i.couleur, color: texteSur(i.couleur) }} title={i.nom}
                href={`#internationale/${i.id}`}>{i.sigle || i.nom}</a>
            </li>
          ))}
        </ul>
      </section>

      {donnees.entrismes?.length > 0 && (
        <section>
          <h2>L'entrisme</h2>
          <p>
            Des militants d'une organisation qui entrent, de façon concertée, dans une autre : vers quels partis, à quels
            moments. <a href="#entrisme">Voir les {donnees.entrismes.length} cas documentés →</a>
          </p>
        </section>
      )}

      <section>
        <h2>Comparer deux organisations</h2>
        <p>Leurs ancêtres communs les plus proches, et les chemins qui y mènent.</p>
        <div className="choix-comparer">
          <ChoixOrganisation organisations={donnees.organisations} o={a} onChoisir={setA} etiquette="Première organisation" />
          <span className="et">et</span>
          <ChoixOrganisation organisations={donnees.organisations} o={b} onChoisir={setB} etiquette="Seconde organisation" />
          <button className="bouton-comparer" disabled={!a || !b}
            onClick={() => { window.location.hash = adresseComparer(a.id, b.id); }}>Comparer</button>
        </div>
        <p className="exemples-comparer">
          Par exemple :{" "}
          {comparaisons.map(([x, y], i) => (
            <React.Fragment key={i}>
              {i > 0 && " · "}
              <a href={`#${adresseComparer(x.id, y.id)}`}>{x.sigle} et {y.sigle}</a>
            </React.Fragment>
          ))}
        </p>
      </section>

      <section>
        <h2>Les organisations actives aujourd'hui</h2>
        {actives.map((f) => (
          <div key={f.cle} className="famille">
            <h3><span className="pastille" style={{ background: f.couleur }} /> {f.nom}</h3>
            <ul className="puces">
              {f.orgs.map((o) => (
                <li key={o.id}>
                  <button style={{ background: o.couleur, color: texteSur(o.couleur) }} title={o.nom}
                    onClick={() => aller(o.id)}>
                    {o.sigle}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
    </div>
  );
}

// Choix d'une organisation dans un formulaire (comparaison) : recherche, puis l'organisation choisie
function ChoixOrganisation({ organisations, o, onChoisir, etiquette }) {
  if (o) {
    return (
      <span className="choisie-puce" style={{ background: o.couleur, color: texteSur(o.couleur) }}>
        {o.sigle}
        <button aria-label={`Changer : ${etiquette}`} onClick={() => onChoisir(null)}>×</button>
      </span>
    );
  }
  return <Recherche organisations={organisations} onChoisir={onChoisir} placeholder={etiquette} />;
}

function Comparaison({ index, donnees, a, b, aller }) {
  const oa = a ? index.orgs.get(a) : null;
  const ob = b ? index.orgs.get(b) : null;
  const c = useMemo(() => (oa && ob ? comparer(index, a, b) : null), [index, a, b, oa, ob]);
  const changer = (cote) => (o) => {
    window.location.hash = adresseComparer(cote === "a" ? o?.id : a, cote === "b" ? o?.id : b);
  };
  const lien = (q) => {
    const o = index.orgs.get(q);
    return <button key={q} className="lien-org" title={o.nom} onClick={() => aller(o.id)}>{o.sigle}</button>;
  };
  const liste = (qs) => qs.map((q, i) => (
    <React.Fragment key={q}>{i > 0 && (i === qs.length - 1 ? " et " : ", ")}{lien(q)}</React.Fragment>
  ));
  const choisies = useMemo(() => new Set([a, b]), [a, b]);
  const communs = useMemo(() => new Set(c ? c.communs : []), [c]);
  const pluriel = c && c.communs.length > 1 ? "s" : "";
  return (
    <main>
      <section className="frise">
        <div className="choix-comparer">
          <ChoixOrganisation organisations={donnees.organisations} o={oa} onChoisir={changer("a")}
            etiquette="Première organisation" />
          <span className="et">et</span>
          <ChoixOrganisation organisations={donnees.organisations} o={ob} onChoisir={changer("b")}
            etiquette="Seconde organisation" />
          {oa && ob && (
            <button className="ajuster" onClick={() => { window.location.hash = adresseComparer(b, a); }}>Inverser</button>
          )}
        </div>
        {!(oa && ob) && <p className="resume">Choisissez deux organisations à comparer.</p>}
        {oa && ob && !c && (
          <p className="resume">
            Aucun ancêtre commun documenté entre {oa.sigle} et {ob.sigle}, même en comptant les absorptions, les
            passages de militants et les composantes.
          </p>
        )}
        {c && (
          <>
            <Frise index={index} id={a} genFixe={c} choisies={choisies} communs={communs} aller={aller} dirigeants
              resume={`${c.ids.size} organisations sur les chemins entre ${oa.sigle}, ${ob.sigle} et leur${pluriel} ancêtre${pluriel} commun${pluriel} (cerclé${pluriel} de rouge).`} />
            <Legende styles={index.styles} />
          </>
        )}
      </section>
      <aside className="fiche">
        <h1>Comparaison</h1>
        {c && (
          <>
            {c.communs.includes(a) || c.communs.includes(b) ? (
              <p>
                {lien(c.communs.includes(a) ? a : b)} est un ancêtre de {lien(c.communs.includes(a) ? b : a)}
                {c.communs.length > 1 && <> ; autre{c.communs.length > 2 ? "s" : ""} ancêtre{c.communs.length > 2 ? "s" : ""} commun{c.communs.length > 2 ? "s" : ""} : {liste(c.communs.filter((q) => q !== a && q !== b))}</>}.
              </p>
            ) : (
              <p>Ancêtre{pluriel} commun{pluriel} le{pluriel} plus proche{pluriel} : {liste(c.communs)}.</p>
            )}
            <p className="sous-titre">Trouvé {MODES_COMPARAISON[c.mode]}.</p>
            {c.mode !== "principale" && (
              <p className="avertissement">
                Sans {c.mode === "absorption" ? "les absorptions" : "ces liens secondaires"}, aucun ancêtre commun
                n'est documenté : le lien entre les deux passe par un apport minoritaire.
              </p>
            )}
            <p>Chaque lien de la frise donne sa citation au survol ; chaque organisation mène à sa fiche.</p>
          </>
        )}
        <p className="signaler">
          Les passages de militants et l'entrisme ne sont pas comptés : voir le scénario{" "}
          <a href="#entrisme">Entrisme</a>.
        </p>
      </aside>
    </main>
  );
}

function Recherche({ organisations, onChoisir, placeholder = "Chercher une organisation (nom ou sigle)" }) {
  const [texte, setTexte] = useState("");
  const [actif, setActif] = useState(0);
  const resultats = useMemo(() => chercher(organisations, texte), [organisations, texte]);
  const choisir = (o) => {
    setTexte("");
    onChoisir(o);
  };
  return (
    <div className="recherche">
      <input type="search" placeholder={placeholder} value={texte}
        aria-label={placeholder}
        onChange={(e) => { setTexte(e.target.value); setActif(0); }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") setActif((a) => Math.min(a + 1, resultats.length - 1));
          else if (e.key === "ArrowUp") setActif((a) => Math.max(a - 1, 0));
          else if (e.key === "Enter" && resultats[actif]) choisir(resultats[actif]);
          else if (e.key === "Escape") setTexte("");
        }} />
      {resultats.length > 0 && (
        <ul className="suggestions" role="listbox">
          {resultats.map((o, i) => (
            <li key={o.id} className={i === actif ? "actif" : ""} onMouseDown={() => choisir(o)}>
              <strong>{o.sigle}</strong> {o.nom !== o.sigle && <span>{o.nom}</span>}{" "}
              <small>
                {o.an_debut}–{o.actif ? "" : o.an_fin || "?"}
                {!o.dans_arbre && " · hors de l'arbre complet"}
              </small>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// Chemin orthogonal aux coins arrondis (rayon r, réduit si le segment est court)
function chemin(pts, r = 6) {
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const [px, py] = pts[i - 1];
    const [x, y] = pts[i];
    const [nx, ny] = pts[i + 1];
    const l1 = Math.hypot(x - px, y - py);
    const l2 = Math.hypot(nx - x, ny - y);
    const ra = Math.min(r, l1 / 2, l2 / 2);
    if (ra < 0.5) {
      d += ` L${x},${y}`;
      continue;
    }
    const ax = x - ((x - px) / l1) * ra;
    const ay = y - ((y - py) / l1) * ra;
    const bx = x + ((nx - x) / l2) * ra;
    const by = y + ((ny - y) / l2) * ra;
    d += ` L${ax},${ay} Q${x},${y} ${bx},${by}`;
  }
  const [lx, ly] = pts[pts.length - 1];
  return `${d} L${lx},${ly}`;
}

const REPETER = 520; // sur une barre longue, le sigle revient tous les REPETER px (lisible après défilement)
const AXE = 28; // hauteur de l'axe des années, collé en haut

export function Frise({ index, id, secondaires, profondeur = Infinity, pxParAn = null, aller, mesure = mesurer,
  largeurVue = null, genFixe = null, choisies = null, communs = null, resume = null, couleurs = "famille",
  dirigeants = false }) {
  const genCalculee = useMemo(() => genealogie(index, id, { secondaires, profondeur }), [index, id, secondaires, profondeur]);
  const gen = genFixe || genCalculee;
  const conteneur = useRef(null);
  const [largeur, setLargeur] = useState(largeurVue || 1000);
  useEffect(() => {
    const c = conteneur.current;
    if (!c || largeurVue || typeof ResizeObserver === "undefined") return undefined;
    const obs = new ResizeObserver(() => setLargeur(c.clientWidth));
    obs.observe(c);
    return () => obs.disconnect();
  }, [largeurVue]);
  // Échelle : ajustée à la largeur de la vue (entre 4 et 26 px par an), sauf réglage manuel
  const echelle = useMemo(() => {
    if (pxParAn) return pxParAn;
    const os = [...gen.ids].map((q) => index.orgs.get(q));
    const t0 = Math.min(...os.map((o) => o.debut));
    const t1 = Math.max(...os.map((o) => (o.fin != null ? o.fin : index.aujourdhui)));
    return Math.max(4, Math.min(26, (largeur - 140) / Math.max(1, t1 - t0 + 2)));
  }, [pxParAn, gen, index, largeur]);
  const m = useMemo(() => placer(index, gen, { pxParAn: echelle, mesurer: (s) => mesure(s) }),
    [index, gen, echelle, mesure]);
  const [survol, setSurvol] = useState(null); // { type: "barre" | "lien", ..., x, y }

  // Centre la vue sur l'organisation choisie
  useEffect(() => {
    const b = m.boites.find((x) => x.o.id === id);
    const c = conteneur.current;
    if (b && c) {
      c.scrollLeft = Math.max(0, (b.x0 + b.x1) / 2 - c.clientWidth / 2);
      c.scrollTop = Math.max(0, b.yc - c.clientHeight / 2);
    }
  }, [id, m]);

  const idSurvol = survol?.type === "barre" ? survol.o.id : null;
  const proches = idSurvol
    ? new Set([idSurvol, ...gen.liens.filter((l) => l.a === idSurvol || l.b === idSurvol).flatMap((l) => [l.a, l.b])])
    : null;
  const style = (rel) => index.styles[rel] || { couleur: "#555", epaisseur: 1.5 };
  const montrer = (e, info) => {
    const c = conteneur.current.getBoundingClientRect();
    setSurvol({ ...info, x: e.clientX - c.left, y: e.clientY - c.top, w: c.width });
  };
  // Bandes de fond une période de 10 ans sur deux, comme l'arbre complet
  const bandes = [];
  for (let i = 0; i < m.graduations.length - 1; i += 2) bandes.push([m.graduations[i].x, m.graduations[i + 1].x]);
  const h = m.hauteur - AXE;

  return (
    <>
      <p className="resume">
        {resume ? resume : gen.ids.size === 1
          ? "Aucun ancêtre ni descendant documenté dans les sources."
          : `${gen.ancetres.size} ancêtre${gen.ancetres.size > 1 ? "s" : ""}, ${gen.descendants.size} descendant${gen.descendants.size > 1 ? "s" : ""}.`}{" "}
        Cliquez sur une barre pour suivre sa généalogie.
      </p>
      <div className="cadre-frise">
        <div className="defilement" ref={conteneur} onMouseLeave={() => setSurvol(null)}>
          <svg className="axe" width={m.largeur} height={AXE} aria-hidden="true">
            <rect width={m.largeur} height={AXE} className="fond-axe" />
            {m.graduations.map((g) => (
              <text key={g.an} x={g.x} y={18} className="annee">{g.an}</text>
            ))}
          </svg>
          <svg width={m.largeur} height={h} viewBox={`0 ${AXE} ${m.largeur} ${h}`} role="img"
            aria-label="Frise généalogique" className="dessin">
            {bandes.map(([a, b]) => (
              <rect key={a} x={a} y={AXE} width={b - a} height={h} className="bande-periode" />
            ))}
            {m.graduations.map((g) => (
              <line key={g.an} x1={g.x} x2={g.x} y1={AXE} y2={m.hauteur} className="graduation" />
            ))}
            {m.traits.filter((t) => !t.continuation).map((t, i) => {
              const s = style(t.l.rel);
              const estompe = proches && !(proches.has(t.l.a) && proches.has(t.l.b));
              const d = chemin(t.pts);
              const [x0, y0] = t.pts[0];
              return (
                <g key={i} className={`lien${estompe ? " estompe" : ""}`}
                  onMouseMove={(e) => montrer(e, { type: "lien", l: t.l, nom: s.nom })}>
                  <path d={d} fill="none" stroke="transparent" strokeWidth="10" />
                  <path d={d} fill="none" className="halo" strokeWidth={s.epaisseur + 3} />
                  <path d={d} fill="none" stroke={s.couleur} strokeWidth={s.epaisseur}
                    strokeDasharray={s.tirets || undefined} strokeLinecap="round" />
                  <polygon points={t.fleche.map((p) => p.join(",")).join(" ")} fill={s.couleur} />
                  {t.l.rel === "scission" && (
                    <polygon points={`${x0},${y0 - 4} ${x0 + 4},${y0} ${x0},${y0 + 4} ${x0 - 4},${y0}`}
                      fill="#fff" stroke={s.couleur} strokeWidth="1.5" />
                  )}
                </g>
              );
            })}
            {m.boites.map((b) => {
              const o = b.o;
              const yb = b.yc - BARRE_H / 2;
              const teinte = (couleurs === "courant" && o.couleur_courant) || o.couleur;
              const encre = texteSur(teinte);
              const estompe = proches && !proches.has(o.id);
              // identifiant SVG sûr : « fr:Union pour la reconstruction communiste » cassait url(#…) (barre noire)
              const degrade = `degrade-${o.id.replace(/[^A-Za-z0-9_-]/g, "_")}`;
              const repetitions = [];
              if (b.dedans) {
                for (let x = b.x0 + REPETER; x + mesure(o.sigle) + 10 < b.x1 - 20; x += REPETER) repetitions.push(x);
              }
              return (
                <g key={o.id} className={`barre${(choisies ? choisies.has(o.id) : o.id === id) ? " choisie" : ""}${communs?.has(o.id) ? " commune" : ""}${estompe ? " estompe" : ""}`}
                  onClick={() => aller(o.id)}
                  onMouseMove={(e) => {
                    // curseur : l'année sous la souris (X est linéaire : MARGE_G + (t - tMin) * échelle)
                    const xSvg = e.clientX - e.currentTarget.ownerSVGElement.getBoundingClientRect().left;
                    const an = Math.floor(m.graduations[0].an + (xSvg - m.graduations[0].x) / echelle);
                    montrer(e, { type: "barre", o, dates: b.dates, an, xSvg, yc: b.yc });
                  }}
                  tabIndex={0} role="button" aria-label={`${o.nom}, ${b.dates}`}
                  onKeyDown={(e) => e.key === "Enter" && aller(o.id)}>
                  {o.actif && (
                    <defs>
                      <linearGradient id={degrade}>
                        <stop offset="0" stopColor={teinte} />
                        <stop offset="1" stopColor={teinte} stopOpacity="0" />
                      </linearGradient>
                    </defs>
                  )}
                  {o.actif && <rect x={b.x1 - 2} y={yb} width={26} height={BARRE_H} fill={`url(#${degrade})`} />}
                  <rect className="corps" x={b.x0} y={yb} width={b.x1 - b.x0} height={BARRE_H}
                    rx={o.actif ? 0 : 4} fill={teinte}
                    stroke={o.dans_arbre ? "none" : "#333"} strokeDasharray={o.dans_arbre ? undefined : "3 2"} />
                  {b.dedans ? (
                    <text x={b.x0 + 6} y={b.yc + 4} className="sigle" fill={encre}>
                      {o.sigle}
                      {b.avecDates && <tspan className="dates" fill={encre} dx="6">{b.dates}</tspan>}
                    </text>
                  ) : (
                    <text x={b.x0} y={yb - 4} className="sigle dessus">{o.sigle}</text>
                  )}
                  {repetitions.map((x) => (
                    <text key={x} x={x} y={b.yc + 4} className="sigle repete" fill={encre}>{o.sigle}</text>
                  ))}
                  {o.sans_genealogie && (
                    <path d={`M${b.x0 - 2} ${yb - 2} H${b.x0 - 6} V${yb + BARRE_H + 2} H${b.x0 - 2}`}
                      stroke="#333" strokeWidth="1.6" fill="none" />
                  )}
                </g>
              );
            })}
            {/* qui mène la scission, au départ du lien (comme l'arbre de WikiRouge), par-dessus les barres */}
            {survol?.type === "barre" && survol.o.mandats?.length > 0 && (
              <line x1={survol.xSvg} x2={survol.xSvg} y1={survol.yc - BARRE_H / 2 - 4} y2={survol.yc + BARRE_H / 2 + 4}
                className="curseur-date" />
            )}
            {dirigeants && placerDirigeants(m).map(({ t, x, y, texte }, i) => (
              <text key={i} x={x} y={y}
                className={`etiquette-dirigeants${proches && !(proches.has(t.l.a) && proches.has(t.l.b)) ? " estompe" : ""}`}>
                {texte}
              </text>
            ))}
          </svg>
        </div>
        {survol && <Survol survol={survol} index={index} />}
      </div>
      {couleurs === "courant" && <LegendeCourants boites={m.boites} />}
    </>
  );
}

// Courants présents dans la frise ; les autres barres gardent la couleur de leur famille
function LegendeCourants({ boites }) {
  const presents = new Map();
  for (const b of boites) if (b.o.courant) presents.set(b.o.courant, b.o.couleur_courant);
  return (
    <ul className="legende">
      {[...presents].map(([nom, c]) => (
        <li key={nom}><svg width="22" height="12" aria-hidden="true"><rect width="22" height="12" rx="3" fill={c} /></svg>{nom}</li>
      ))}
      <li className="source-courants">
        {presents.size ? "Courants" : "Aucun courant connu ici"} d'après l'<a href="https://wikirouge.net/nowiki/arbres/"
          target="_blank" rel="noopener">arbre de la Quatrième Internationale de WikiRouge</a> (CC0) ; les autres barres
        gardent la couleur de leur famille.
      </li>
    </ul>
  );
}

// « Jean-Luc Mélenchon » -> « Mélenchon », « François de Rugy » -> « de Rugy » ; trois noms au plus
export function nomsCourts(noms) {
  const courts = noms.map((n) => (n.includes(" ") ? n.slice(n.indexOf(" ") + 1) : n));
  return courts.length > 3 ? `${courts.slice(0, 3).join(", ")}…` : courts.join(", ");
}

// Étiquettes des scissions et refondations : au milieu du premier segment du lien ; une étiquette qui
// chevaucherait une barre ou une autre étiquette est omise (les noms restent dans le survol du lien)
function placerDirigeants(m) {
  // une barre courte a son sigle au-dessus, plus large qu'elle
  const pris = m.boites.map((b) => [b.x0, b.yc - BARRE_H / 2 - 16,
    Math.max(b.x1, b.dedans ? 0 : b.x0 + mesurer(b.o.sigle)), b.yc + BARRE_H / 2]);
  const libre = (r) => r[0] >= 0 && r[2] <= m.largeur && !pris.some((p) => r[0] < p[2] && p[0] < r[2] && r[1] < p[3] && p[1] < r[3]);
  const places = [];
  for (const t of m.traits) {
    if (t.continuation || !t.l.dirigeants?.length || !["scission", "refondation"].includes(t.l.rel)) continue;
    const texte = nomsCourts(t.l.dirigeants);
    const w = mesurer(texte, 11, false);
    // chaque segment du lien, à droite puis à gauche : la première place libre
    for (let i = 0; i < Math.max(1, t.pts.length - 1); i++) {
      const [x0, y0] = t.pts[i], [x1, y1] = t.pts[i + 1] || t.pts[i];
      const y = (y0 + y1) / 2 + 4;
      const x = [(x0 + x1) / 2 + 5, (x0 + x1) / 2 - 5 - w].find((x) => libre([x - 2, y - 11, x + w + 2, y + 3]));
      if (x !== undefined) { pris.push([x - 2, y - 11, x + w + 2, y + 3]); places.push({ t, x, y, texte }); break; }
    }
  }
  return places;
}

// Mandats en cours une année donnée ; l'année d'une passation, c'est le successeur qui compte
export function enFonction(mandats, an) {
  return mandats.filter((m) => m.debut <= an && (m.fin == null || an < m.fin || (m.debut === m.fin && an === m.debut)));
}

// Fiche de survol : une organisation (nom, dates) ou un lien (relation, date, citation, source)
function Survol({ survol, index }) {
  const gauche = survol.x + 300 > survol.w ? survol.x - 300 : survol.x + 16;
  const pos = { left: Math.max(4, gauche), top: survol.y + 18 };
  if (survol.type === "barre") {
    const o = survol.o;
    return (
      <div className="survol" style={pos}>
        <strong>{o.nom}</strong>
        <span className="survol-dates">{survol.dates}</span>
        {!o.dans_arbre && <span className="survol-note">hors de l'arbre complet</span>}
        {o.famille_indeterminee && <span className="survol-note">famille non déterminée</span>}
        {o.courant && <span className="survol-dates">courant : {o.courant}</span>}
        {o.mandats?.length > 0 && (() => {
          const en = enFonction(o.mandats, survol.an);
          return (
            <span className="survol-dirigeants">
              <strong>En {survol.an}</strong> : {en.length
                ? en.map((m) => `${m.nom} (${m.role})`).join(", ")
                : "dirigeant non documenté"}
            </span>
          );
        })()}
        <span className="survol-aide">Clic : sa généalogie et sa fiche</span>
      </div>
    );
  }
  const l = survol.l;
  return (
    <div className="survol" style={pos}>
      <strong>{survol.nom}</strong>
      <span>{index.orgs.get(l.a).sigle} → {index.orgs.get(l.b).sigle}{l.t ? `, ${Math.floor(l.t)}` : ""}</span>
      {l.dirigeants?.length > 0 && <span className="survol-dates">menée par {l.dirigeants.join(", ")}</span>}
      {l.citation && <q>{l.citation}</q>}
      {l.source && <span className="survol-source">{l.source}</span>}
    </div>
  );
}

function Legende({ styles }) {
  const rels = ["renommage", "fusion", "scission", "absorption", "refondation", "passage", "composante", "filiation_idéologique"];
  return (
    <ul className="legende">
      {rels.filter((r) => styles[r]).map((r) => (
        <li key={r}>
          <svg width="34" height="10" aria-hidden="true">
            <line x1="0" x2="34" y1="5" y2="5" stroke={styles[r].couleur} strokeWidth={styles[r].epaisseur}
              strokeDasharray={styles[r].tirets || undefined} />
          </svg>
          {styles[r].nom}
        </li>
      ))}
      <li>
        <svg width="34" height="12" aria-hidden="true"><rect x="1" y="1" width="32" height="10" fill="#ddd" stroke="#333" strokeDasharray="3 2" /></svg>
        hors de l'arbre complet
      </li>
    </ul>
  );
}

// Phrase de fiche : {{org:Q…}} devient un bouton vers cette organisation, [n] un renvoi à la source n
function Phrase({ texte, index, donnees, aller }) {
  const morceaux = texte.split(/(\{\{org:[^}]+\}\}|\[\d+\])/g);
  return (
    <p>
      {morceaux.map((m, i) => {
        const org = m.match(/^\{\{org:([^}]+)\}\}$/);
        if (org) {
          const o = index.orgs.get(org[1]);
          if (!o) return <span key={i}>{donnees.autres_noms[org[1]] || org[1]}</span>;
          return (
            <button key={i} className="lien-org" onClick={() => aller(o.id)} title={o.nom}>{o.sigle}</button>
          );
        }
        const note = m.match(/^\[(\d+)\]$/);
        if (note) return <sup key={i}><a href={`#source-${note[1]}`} onClick={(e) => {
          e.preventDefault();
          document.getElementById(`source-${note[1]}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }}>{note[1]}</a></sup>;
        return <span key={i}>{m}</span>;
      })}
    </p>
  );
}

export function Fiche({ o, index, donnees, aller }) {
  return (
    <aside className="fiche">
      <h1>{o.nom}</h1>
      <p className="sous-titre">
        {o.sigle !== o.nom && <strong>{o.sigle}</strong>}{" "}
        {o.approx ? "vers " : ""}{o.an_debut}–{o.actif ? "aujourd'hui" : o.an_fin || "?"}
      </p>
      {!o.dans_arbre && (
        <p className="avertissement">
          Absente de l'arbre complet, qui ne garde que les lignées menant aux organisations actives ou les plus
          documentées. Ses liens ci-dessous sont sourcés comme les autres.
        </p>
      )}
      {o.famille_indeterminee && (
        <p className="avertissement">
          Famille politique non déterminée par les sources (barre grise) : présente ici pour sa place dans une
          généalogie, par un lien cité ci-dessous.
        </p>
      )}
      {o.phrases.map((p, i) => (
        <Phrase key={i} texte={p} index={index} donnees={donnees} aller={aller} />
      ))}
      {o.infobox && (
        <>
          <h2>Infobox de son article</h2>
          <dl className="infobox">
            {o.infobox.champs.map((c) => (
              <React.Fragment key={c.champ}>
                <dt>{c.champ}</dt>
                <dd>
                  {c.valeurs.map((v, i) => (
                    <span key={i}>
                      {i ? " ; " : ""}{v.texte}
                      {v.wikidata && o.infobox.sources.length > 1 && <sup className="wd" title="Wikidata">WD</sup>}
                      {v.ids.map((q) => index.orgs.has(q) && (
                        <React.Fragment key={q}>
                          {" "}<button className="lien-org" onClick={() => aller(q)}>→ {index.orgs.get(q).sigle}</button>
                        </React.Fragment>
                      ))}
                    </span>
                  ))}
                </dd>
              </React.Fragment>
            ))}
          </dl>
          <p className="survol-source">
            Source :{" "}
            {o.infobox.sources.map((s, i) => (
              <React.Fragment key={s.url}>
                {i ? " ; " : ""}<a href={s.url} target="_blank" rel="noopener">{s.texte}</a>
              </React.Fragment>
            ))}
          </p>
        </>
      )}
      {o.mandats?.length > 0 && (
        <>
          <h2>Dirigeants</h2>
          <ul className="mandats">
            {o.mandats.map((m, i) => (
              <li key={i}>
                {m.debut}–{m.fin ?? ""} : {m.nom}, {m.role}{" "}
                <a href={m.url} target="_blank" rel="noopener" className="survol-source">{m.source}</a>
              </li>
            ))}
          </ul>
        </>
      )}
      {o.sources.length > 0 && (
        <>
          <h2>Sources</h2>
          <ol className="sources">
            {o.sources.map((s, i) => (
              <li key={i} id={`source-${i + 1}`}>
                <q>{s.citation}</q>{" "}
                {s.url ? <a href={s.url} target="_blank" rel="noopener">{s.texte}</a> : <span>{s.texte}</span>}
              </li>
            ))}
          </ol>
        </>
      )}
      <p className="vers-comparer">
        <a href={`#${adresseComparer(o.id, "")}`}>Comparer avec une autre organisation →</a>
      </p>
      <p className="signaler">
        Une erreur dans cette fiche ? <a href={SIGNALER} target="_blank" rel="noopener">Signalez-la</a>, si possible
        avec la source qui le montre.
      </p>
    </aside>
  );
}
