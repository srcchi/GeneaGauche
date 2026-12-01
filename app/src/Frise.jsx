import React, { useEffect, useMemo, useRef, useState } from "react";
import { BARRE_H, genealogie, placer } from "./genealogie.js";
import { mesurer, texteSur, dansLeVide } from "./communs.js";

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
  dirigeants = false, parBranches = false }) {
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
  const m = useMemo(() => placer(index, gen, { pxParAn: echelle, mesurer: (s) => mesure(s), parBranches }),
    [index, gen, echelle, mesure, parBranches]);
  // les titres des couloirs restent à gauche de la vue pendant le défilement horizontal
  const titres = useRef(null);
  const suivreTitres = () => titres.current?.setAttribute("transform", `translate(${conteneur.current.scrollLeft} 0)`);
  // calculées une fois par mise en page, pas à chaque mouvement de souris (le survol redessine la frise)
  const etiquettesDirigeants = useMemo(() => (dirigeants ? placerDirigeants(m) : []), [dirigeants, m]);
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

  // Un renvoi se déplie en trait au survol de son étiquette, ou d'une des deux barres
  const [renvoiVu, setRenvoiVu] = useState(null);
  const oublier = () => { setSurvol(null); setRenvoiVu(null); };
  const idSurvol = survol?.type === "barre" ? survol.o.id : null;
  const deplie = (l) => renvoiVu?.liens.includes(l) || (idSurvol && (l.a === idSurvol || l.b === idSurvol));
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
        <div className="defilement" ref={conteneur} onScroll={suivreTitres} onMouseLeave={oublier}
          onMouseMove={dansLeVide(".barre, .lien, .renvoi", oublier)} onClick={dansLeVide(".barre, .lien, .renvoi", oublier)}>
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
            {m.couloirs.map((c, i) => (
              <rect key={c.titre} x={0} y={c.y0} width={m.largeur} height={c.y1 - c.y0}
                className={i % 2 ? "couloir pair" : "couloir"} />
            ))}
            {m.graduations.map((g) => (
              <line key={g.an} x1={g.x} x2={g.x} y1={AXE} y2={m.hauteur} className="graduation" />
            ))}
            {m.traits.filter((t) => !t.continuation && (!t.renvoi || deplie(t.l))).map((t) => {
              const s = style(t.l.rel);
              const estompe = proches && !(proches.has(t.l.a) && proches.has(t.l.b));
              const d = chemin(t.pts);
              const [x0, y0] = t.pts[0];
              return (
                <g key={`${t.l.a}-${t.l.b}-${t.l.rel}`} className={`lien${estompe && !t.renvoi ? " estompe" : ""}`}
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
            {m.renvois.map((r) => (
              <g key={r.cle} className="renvoi" onMouseEnter={() => setRenvoiVu(r)} onMouseLeave={() => setRenvoiVu(null)}>
                <title>{r.liens.map((l) => `${index.orgs.get(l.a).sigle} → ${index.orgs.get(l.b).sigle} (${style(l.rel).nom || l.rel}${l.t ? `, ${Math.floor(l.t)}` : ""})`).join("\n")}</title>
                {r.tige && <line x1={r.tige[0]} x2={r.tige[0]} y1={r.tige[1]} y2={r.tige[1] + 4}
                  stroke={style(r.liens[0].rel).couleur} strokeWidth="1.5" />}
                <text x={r.x} y={r.y} fill={style(r.liens[0].rel).couleur}>{r.texte}</text>
              </g>
            ))}
            <g ref={titres}>
              {m.couloirs.map((c) => <text key={c.titre} x={10} y={c.y0 + 18} className="titre-couloir">{c.titre}</text>)}
            </g>
            {/* qui mène la scission, au départ du lien (comme l'arbre de WikiRouge), par-dessus les barres */}
            {survol?.type === "barre" && survol.o.mandats?.length > 0 && (
              <line x1={survol.xSvg} x2={survol.xSvg} y1={survol.yc - BARRE_H / 2 - 4} y2={survol.yc + BARRE_H / 2 + 4}
                className="curseur-date" />
            )}
            {etiquettesDirigeants.map(({ t, x, y, texte }, i) => (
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
    if (t.continuation || t.renvoi || !t.l.dirigeants?.length || !["scission", "refondation"].includes(t.l.rel)) continue;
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

// Mandats en cours une année donnée ; l'année d'une passation, c'est le successeur qui compte.
// « ? » (date inconnue) : rien n'est supposé, seul le début connu d'un mandat à fin inconnue est montré.
export function enFonction(mandats, an) {
  return mandats.filter((m) => m.debut != null && (m.fin === "?" ? an === m.debut
    : m.debut <= an && (m.fin == null || an < m.fin || (m.debut === m.fin && an === m.debut))));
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

export function Legende({ styles }) {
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
