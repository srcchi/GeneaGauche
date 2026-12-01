import React, { useMemo, useRef, useState } from "react";
import { INTER, indexer, placerInternationales } from "./genealogie.js";
import { SIGNALER, texteSur, dansLeVide } from "./communs.js";
import { Frise, nomsCourts } from "./Frise.jsx";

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
export function ArbreInternationales({ index, donnees, aller }) {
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
  const parId = useMemo(() => new Map(arbre.internationales.map((n) => [n.id, n])), [arbre]);
  const nomDe = (id) => parId.get(id)?.sigle || id;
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
          <div className="defilement arbre-inter" ref={conteneur} onMouseLeave={() => setSurvol(null)}
            onMouseMove={dansLeVide(".lien, .boite-inter", () => setSurvol(null))} onClick={dansLeVide(".lien, .boite-inter", () => setSurvol(null))}>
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
                const coul = parId.get(t.f.b).couleur;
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

export function Internationale({ index, donnees, id, aller }) {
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
