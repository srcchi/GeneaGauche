import React, { useMemo, useState } from "react";
import { chercher } from "./genealogie.js";
import { texteSur } from "./communs.js";

// Choix d'une organisation dans un formulaire (comparaison) : recherche, puis l'organisation choisie
export function ChoixOrganisation({ organisations, o, onChoisir, etiquette }) {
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

export function Recherche({ organisations, onChoisir, placeholder = "Chercher une organisation (nom ou sigle)" }) {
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
