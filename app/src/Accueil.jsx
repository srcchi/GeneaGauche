import React, { useState } from "react";
import { genealogie } from "./genealogie.js";
import { adresseComparer, texteSur } from "./communs.js";
import { ChoixOrganisation } from "./Recherche.jsx";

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

function parSigle(donnees, sigle) {
  return donnees.organisations.find((o) => o.sigle === sigle) || null;
}

export function Accueil({ index, donnees, aller, inconnue }) {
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
