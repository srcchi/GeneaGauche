import React, { useMemo } from "react";
import { MODES_COMPARAISON, comparer } from "./genealogie.js";
import { adresseComparer } from "./communs.js";
import { ChoixOrganisation } from "./Recherche.jsx";
import { Frise, Legende } from "./Frise.jsx";

export function Comparaison({ index, donnees, a, b, aller }) {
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
