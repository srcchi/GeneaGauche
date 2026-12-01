import React from "react";
import { SIGNALER, adresseComparer } from "./communs.js";

const LISTE_LONGUE = 8;   // au-delà, une liste (médias, scissions, dirigeants) est repliée

const majuscule = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// Texte d'une rubrique : {{org:Q…}} devient un bouton vers cette organisation, [n] un renvoi à la source n
function Texte({ texte, index, donnees, aller }) {
  const morceaux = texte.split(/(\{\{org:[^}]+\}\}|\[\d+\])/g);
  return morceaux.map((m, i) => {
    const org = m.match(/^\{\{org:([^}]+)\}\}$/);
    if (org) {
      const o = index.orgs.get(org[1]);
      if (!o) return <span key={i}>{donnees.autres_noms[org[1]] || org[1]}</span>;
      return <button key={i} className="lien-org" onClick={() => aller(o.id)} title={o.nom}>{o.sigle}</button>;
    }
    const note = m.match(/^\[(\d+)\]$/);
    if (note) return <sup key={i}><a href={`#source-${note[1]}`} onClick={(e) => {
      e.preventDefault();
      const d = document.querySelector("details.sources");
      if (d) d.open = true;
      document.getElementById(`source-${note[1]}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }}>{note[1]}</a></sup>;
    return <span key={i}>{m}</span>;
  });
}

// Liste repliée quand elle est longue : « 36 éléments, afficher »
function Repliable({ n, children }) {
  if (n <= LISTE_LONGUE) return children;
  return <details><summary>{n} éléments, afficher</summary>{children}</details>;
}

export function Fiche({ o, index, donnees, aller }) {
  const sous = [o.sigle !== o.nom && o.sigle, o.famille_adj, o.periode].filter(Boolean);
  // une seule source pour tous les dirigeants (la liste de l'article) : donnée une fois, sous la liste
  const sourceUnique = o.mandats?.length && o.mandats.every((m) => m.url === o.mandats[0].url) ? o.mandats[0] : null;
  return (
    <aside className="fiche">
      <h1>{o.nom}</h1>
      <p className="sous-titre">{sous.join(" · ")}</p>
      {!o.dans_arbre && (
        <p className="note-fiche">Pas sur l'arbre complet, qui suit seulement les lignées des organisations actuelles.</p>
      )}
      {o.famille_indeterminee && (
        <p className="note-fiche">Famille politique non précisée par les sources (barre grise).</p>
      )}
      {o.faits.length > 0 && (
        <dl className="faits">
          {o.faits.map((f, i) => (
            <React.Fragment key={i}>
              {(i === 0 || o.faits[i - 1].r !== f.r) && <dt>{f.r}</dt>}
              <dd>
                <Repliable n={f.n}><Texte texte={f.t} index={index} donnees={donnees} aller={aller} /></Repliable>
              </dd>
            </React.Fragment>
          ))}
        </dl>
      )}
      {o.mandats?.length > 0 && (
        <>
          <h2>Dirigeants</h2>
          <Repliable n={o.mandats.length}>
            <ul className="mandats">
              {o.mandats.map((m, i) => (
                <li key={i}>
                  <span className="mandat-dates">{m.debut ?? "?"}–{m.fin ?? ""}</span> {m.nom}, {m.role}
                  {!sourceUnique && <>{" "}<a href={m.url} target="_blank" rel="noopener" className="survol-source">{m.source}</a></>}
                </li>
              ))}
            </ul>
          </Repliable>
          {sourceUnique && (
            <p className="survol-source">
              Source : <a href={sourceUnique.url} target="_blank" rel="noopener">{sourceUnique.source}</a>
            </p>
          )}
        </>
      )}
      {o.infobox && (
        <>
          <h2>D'après Wikipédia</h2>
          <dl className="faits infobox-wp">
            {o.infobox.champs.map((c) => (
              <React.Fragment key={c.champ}>
                <dt>{majuscule(c.champ)}</dt>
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
      {o.sources.length > 0 && (
        <details className="sources">
          <summary>Sources ({o.sources.length})</summary>
          <ol>
            {o.sources.map((s, i) => (
              <li key={i} id={`source-${i + 1}`}>
                <q>{s.citation}</q>{" "}
                {s.url ? <a href={s.url} target="_blank" rel="noopener">{s.texte}</a> : <span>{s.texte}</span>}
              </li>
            ))}
          </ol>
        </details>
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
