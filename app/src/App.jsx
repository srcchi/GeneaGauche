import React, { useEffect, useMemo, useState } from "react";
import { indexer } from "./genealogie.js";
import { DEPOT, SIGNALER } from "./communs.js";
import { Accueil } from "./Accueil.jsx";
import { Entrisme } from "./Entrisme.jsx";
import { ArbreInternationales, Internationale } from "./Internationales.jsx";
import { Recherche } from "./Recherche.jsx";
import { Comparaison } from "./Comparaison.jsx";
import { Frise, Legende } from "./Frise.jsx";
import { Fiche } from "./Fiche.jsx";
import { ArbreComplet } from "./Arbre.jsx";

// Adresses partageables : #Q170972 (et « +secondaires ») ; #comparer/Q…/Q… ; #arbre, #arbre/Q…
function lireAdresse() {
  const h = decodeURIComponent(window.location.hash.replace(/^#/, ""));
  if (h === "arbre" || h.startsWith("arbre/")) return { mode: "arbre", id: h.slice(6) || null, secondaires: false };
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

// Bandeau visible sur petit écran seulement (styles.css) ; fermé, il ne revient plus
const AVIS = "avis-ordinateur";
const avisDejaVu = () => { try { return localStorage.getItem(AVIS) === "1"; } catch { return false; } };

export default function App() {
  const [avis, setAvis] = useState(() => !avisDejaVu());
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
  const allerArbre = (id) => { window.location.hash = id ? `arbre/${id}` : "arbre"; };
  // Dans l'arbre complet, la recherche choisit l'organisation sur place si elle y est dessinée
  const choisirRecherche = (o) => (adresse.mode === "arbre" && o.dans_arbre ? allerArbre(o.id) : aller(o.id));

  return (
    <div className="appli">
      {avis && (
        <p className="avis-ordinateur" role="note">
          Site optimisé pour ordinateur : sur téléphone, les frises sont petites. Tournez l'écran en mode paysage ou
          pincez pour zoomer.
          <button onClick={() => { setAvis(false); try { localStorage.setItem(AVIS, "1"); } catch { /* navigation privée */ } }}>
            Compris
          </button>
        </p>
      )}
      <header>
        <a className="titre" href="../index.html">Généalogie de la gauche française</a>
        <Recherche organisations={donnees.organisations} onChoisir={choisirRecherche} />
        <nav>
          <a href="#arbre" aria-current={adresse.mode === "arbre" ? "page" : undefined}>Arbre complet</a>
          <a href={SIGNALER} target="_blank" rel="noopener">Signaler une erreur</a>
        </nav>
      </header>
      {adresse.mode === "arbre" ? (
        <ArbreComplet index={index} donnees={donnees} id={adresse.id} aller={aller} allerArbre={allerArbre} />
      ) : adresse.mode === "internationales" ? (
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
            <Frise parBranches index={index} id={choisie.id} secondaires={adresse.secondaires} profondeur={profondeur}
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
