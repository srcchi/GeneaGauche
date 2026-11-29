import React from "react";
import { SIGNALER, adresseComparer } from "./communs.js";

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
