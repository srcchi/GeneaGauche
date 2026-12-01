import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { genealogie } from "./genealogie.js";
import { Fiche } from "./Fiche.jsx";
import { Legende } from "./Frise.jsx";

// Arbre complet : le dessin de scripts/rendu.py (app/public/arbre.svg, même placement et même charte que
// l'affiche, validé par verifier.py), rendu interactif ici : zoom et déplacement, lignée au survol, fiche au
// clic, recherche qui centre, filtre par famille.

let chargement = null;     // le SVG est chargé une fois par session
const chargerSvg = () => (chargement = chargement || fetch(`${import.meta.env.BASE_URL}arbre.svg`)
  .then((r) => (r.ok ? r.text() : Promise.reject(new Error(`HTTP ${r.status}`)))));

const K_MIN = 0.12, K_MAX = 3;
const borner = (k) => Math.min(K_MAX, Math.max(K_MIN, k));

export function ArbreComplet({ index, donnees, id, aller, allerArbre }) {
  const [svg, setSvg] = useState(null);
  const [erreur, setErreur] = useState(null);
  const [vue, setVue] = useState(null);          // { x, y, k } : translation puis échelle
  const [anime, setAnime] = useState(false);     // transition douce (centrage), pas pendant un glisser
  const [survol, setSurvol] = useState(null);
  const [bulle, setBulle] = useState(null);      // { x, y, titre, texte }
  const [familles, setFamilles] = useState(null); // null : toutes ; sinon indices de voies gardées
  const [voies, setVoies] = useState([]);
  const [taille, setTaille] = useState(null);    // largeur et hauteur du dessin
  const cadre = useRef(null);
  const toile = useRef(null);
  const glisse = useRef(null);
  const dansArbre = useRef(new Set());

  useEffect(() => { chargerSvg().then(setSvg, (e) => setErreur(String(e))); }, []);
  const contenu = useMemo(() => (svg ? { __html: svg } : null), [svg]);

  // Une fois le dessin posé : infobulles natives -> data-info (bulle maison), voies, organisations dessinées
  useLayoutEffect(() => {
    const racine = toile.current?.querySelector("svg");
    if (!racine) return;
    racine.removeAttribute("id");     // sinon l'adresse #arbre fait défiler la page jusqu'au dessin (ancre)
    racine.querySelectorAll("title").forEach((t) => {
      if (t.parentNode !== racine) t.parentNode.dataset.info = t.textContent;
      t.remove();
    });
    // la légende du dessin annonce aussi ces renvois, masqués ici
    racine.querySelectorAll("g.legende text").forEach((t) => { if (/renvoi/.test(t.textContent)) t.remove(); });
    setTaille({ w: Number(racine.getAttribute("width")), h: Number(racine.getAttribute("height")),
      t0: Math.floor(Number(racine.dataset.t0) / 10) * 10 });
    setVoies([...racine.querySelectorAll("g.voie")].map((g) => ({
      i: g.dataset.voie, titre: g.querySelector("text")?.textContent || g.dataset.cle,
      couleur: g.querySelector(".bord-voie")?.getAttribute("fill") || "#888",
    })));
    dansArbre.current = new Set([...racine.querySelectorAll("rect.barre")].map((r) => r.dataset.id));
  }, [svg]);

  const ajuster = useCallback(() => {
    if (!taille || !cadre.current) return;
    setAnime(true);
    setVue({ x: 0, y: 0, k: borner(cadre.current.clientWidth / taille.w) });
  }, [taille]);

  const centrer = useCallback((q) => {
    const r = toile.current?.querySelector(`rect.barre[data-id="${CSS.escape(q)}"]`);
    if (!r || !cadre.current) return false;
    const vu = r.getBoundingClientRect(), c = cadre.current.getBoundingClientRect();
    if (vu.left >= c.left && vu.right <= c.right && vu.top >= c.top && vu.bottom <= c.bottom && vu.width > 0) return true;
    const bx = Number(r.getAttribute("x")) + Math.min(Number(r.getAttribute("width")) / 2, 160);
    const by = Number(r.getAttribute("y"));
    setAnime(true);
    setVue((v) => {
      const k = Math.max(v?.k || 0, 0.75);
      return { k, x: cadre.current.clientWidth / 2 - bx * k, y: cadre.current.clientHeight / 2 - by * k };
    });
    return true;
  }, []);

  // Vue de départ : l'organisation demandée, sinon tout l'arbre en largeur ; ensuite, centrage à chaque choix
  useEffect(() => {
    if (!taille) return;
    if (!(id && centrer(id)) && !vue) ajuster();
  }, [taille, id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!anime) return;
    const t = setTimeout(() => setAnime(false), 500);
    return () => clearTimeout(t);
  }, [anime, vue]);

  const zoomer = useCallback((f, cx, cy) => {
    setVue((v) => {
      if (!v) return v;
      const k = borner(v.k * f);
      return { k, x: cx - ((cx - v.x) * k) / v.k, y: cy - ((cy - v.y) * k) / v.k };
    });
  }, []);

  // Molette : zoom autour du pointeur (écouteur non passif, pour ne pas faire défiler la page)
  useEffect(() => {
    const el = cadre.current;
    if (!el) return;
    const roue = (e) => {
      e.preventDefault();
      const b = el.getBoundingClientRect();
      setAnime(false);
      zoomer(Math.exp(-e.deltaY * 0.0015), e.clientX - b.left, e.clientY - b.top);
    };
    el.addEventListener("wheel", roue, { passive: false });
    return () => el.removeEventListener("wheel", roue);
  }, [zoomer, svg]);

  // Lignée surlignée (survol, sinon organisation choisie) et filtre par famille : classes sur le dessin
  const actif = survol || id;
  useEffect(() => {
    const racine = toile.current?.querySelector("svg");
    if (!racine) return;
    const ids = actif && index.orgs.has(actif) ? genealogie(index, actif).ids : actif ? new Set([actif]) : null;
    racine.classList.toggle("focus", !!ids);
    racine.querySelectorAll("g.org").forEach((g) => g.classList.toggle("dans-lignee", !!ids && ids.has(g.dataset.id)));
    racine.querySelectorAll("g.lien, g.continuation").forEach((g) =>
      g.classList.toggle("dans-lignee", !!ids && ids.has(g.dataset.a) && ids.has(g.dataset.b)));
    racine.querySelectorAll("g.marque-fusion").forEach((g) => g.classList.toggle("dans-lignee", !!ids && ids.has(g.dataset.b)));
    racine.querySelectorAll("rect.barre").forEach((r) => r.classList.toggle("choisie", r.dataset.id === id));
    const garde = (i) => !familles || familles.has(i);
    racine.querySelectorAll("g.contenu-voie, g.voie").forEach((g) => g.classList.toggle("hors-filtre", !garde(g.dataset.voie)));
    racine.querySelectorAll("g.lien").forEach((g) => g.classList.toggle("hors-filtre", !garde(g.dataset.va) && !garde(g.dataset.vb)));
  }, [actif, id, familles, index, svg]);

  const basculerFamille = (i) => setFamilles((f) => {
    const n = new Set(f || []);
    if (n.has(i)) n.delete(i); else n.add(i);
    return n.size ? n : null;
  });

  // Plus de survol : ni lignée surlignée ni bulle
  const oublierSurvol = useCallback(() => { setSurvol(null); setBulle(null); }, []);
  // Le dessin a bougé (glisser, molette, boutons, centrage) : la barre survolée n'est plus sous le pointeur
  useEffect(oublierSurvol, [vue, oublierSurvol]);
  // Appui interrompu sans relâchement (annulation, capture perdue) : sans cela le dessin suit la souris
  const abandon = () => {
    if (!glisse.current) return;
    glisse.current = null;
    oublierSurvol();
  };

  // Pointeur : glisser pour déplacer ; un clic sans glisser choisit une organisation ; dans le vide, il rétablit
  // tout l'affichage (choix, surbrillance, bulle)
  const appui = (e) => {
    if (e.button !== 0 || !vue) return;
    glisse.current = { px: e.clientX, py: e.clientY, x: vue.x, y: vue.y, bouge: false };
    cadre.current.setPointerCapture(e.pointerId);
  };
  const deplacement = (e) => {
    if (glisse.current && !(e.buttons & 1)) abandon();   // bouton relâché hors de notre vue (menu, autre fenêtre)
    const g = glisse.current;
    if (g) {
      const dx = e.clientX - g.px, dy = e.clientY - g.py;
      if (!g.bouge && Math.hypot(dx, dy) < 4) return;
      g.bouge = true;
      setAnime(false);
      setVue((v) => ({ ...v, x: g.x + dx, y: g.y + dy }));
      return;
    }
    const cible = document.elementFromPoint(e.clientX, e.clientY);
    const org = cible?.closest?.("g.org");
    setSurvol(org ? org.dataset.id : null);
    if (org && index.orgs.has(org.dataset.id)) {
      const o = index.orgs.get(org.dataset.id);
      setBulle({ x: e.clientX, y: e.clientY, titre: `${o.sigle}${o.sigle !== o.nom ? ` · ${o.nom}` : ""}`,
        texte: `${o.approx ? "vers " : ""}${o.an_debut} – ${o.actif ? "aujourd'hui" : o.an_fin || "?"}` });
      return;
    }
    const info = cible?.closest?.("[data-info]");
    if (info) {
      const [titre, ...reste] = info.dataset.info.split("\n");
      setBulle({ x: e.clientX, y: e.clientY, titre, texte: reste.join("\n") });
    } else setBulle(null);
  };
  const relache = (e) => {
    const g = glisse.current;
    glisse.current = null;
    if (!g || g.bouge) return;
    const org = document.elementFromPoint(e.clientX, e.clientY)?.closest?.("g.org");
    if (!org) oublierSurvol();
    allerArbre(org ? org.dataset.id : null);
  };

  const choisie = id && index.orgs.get(id);
  // Dans la fiche, un nom d'organisation dessinée la choisit dans l'arbre ; sinon, sa généalogie détaillée
  const allerDepuisFiche = (q) => (dansArbre.current.has(q) ? allerArbre(q) : aller(q));

  if (erreur) return <p className="message">Impossible de charger l'arbre ({erreur}).</p>;
  return (
    <main className="vue-arbre">
      <section className="arbre-section">
        <div className="reglages arbre-reglages">
          <div className="zoom" role="group" aria-label="Zoom">
            <button onClick={() => { setAnime(true); zoomer(1.4, cadre.current.clientWidth / 2, cadre.current.clientHeight / 2); }}
              aria-label="Zoom avant">+</button>
            <button onClick={() => { setAnime(true); zoomer(1 / 1.4, cadre.current.clientWidth / 2, cadre.current.clientHeight / 2); }}
              aria-label="Zoom arrière">−</button>
            <button onClick={ajuster}>Tout voir</button>
          </div>
          <div className="filtre-familles" role="group" aria-label="Familles">
            {voies.map((v) => (
              <button key={v.i} className={familles?.has(v.i) ? "puce-famille active" : "puce-famille"}
                aria-pressed={!!familles?.has(v.i)} onClick={() => basculerFamille(v.i)}>
                <span className="pastille" style={{ background: v.couleur }} />{v.titre}
              </button>
            ))}
            {familles && <button className="puce-famille" onClick={() => setFamilles(null)}>Toutes</button>}
          </div>
        </div>
        <div ref={cadre} className="arbre-cadre"
          onPointerDown={appui} onPointerMove={deplacement} onPointerUp={relache}
          onPointerCancel={abandon} onLostPointerCapture={abandon} onPointerLeave={oublierSurvol}>
          {!svg && <p className="message">Chargement de l'arbre…</p>}
          {contenu && (
            <div ref={toile} className={`arbre-toile${anime ? " anime" : ""}`} dangerouslySetInnerHTML={contenu}
              style={vue ? { transform: `translate(${vue.x}px, ${vue.y}px) scale(${vue.k})` } : { visibility: "hidden" }} />
          )}
        </div>
        <Legende styles={index.styles} />
        {bulle && (
          <div className="bulle-arbre" style={{ left: bulle.x + 14, top: bulle.y + 14 }} role="tooltip">
            <strong>{bulle.titre}</strong>
            {bulle.texte && <span>{bulle.texte}</span>}
          </div>
        )}
      </section>
      {choisie ? (
        <Fiche o={choisie} index={index} donnees={donnees} aller={allerDepuisFiche} />
      ) : (
        <aside className="fiche">
          <h1>Arbre complet</h1>
          <p className="sous-titre">{dansArbre.current.size || "…"} organisations, des années {taille?.t0 || "…"} à aujourd'hui</p>
          <p>Survolez une barre pour voir sa lignée, cliquez dessus pour sa fiche. Glissez pour vous déplacer,
            la molette ou les boutons + et − pour zoomer.</p>
          <p>Les boutons de famille n'affichent que les familles choisies.</p>
          <p className="note-fiche">
            L'arbre complet suit les lignées des organisations actuelles. Les autres organisations sont dans la
            généalogie de chacune (recherche en haut de la page).
          </p>
          <p className="note-fiche"><a href="../arbres/arbre.html">Version statique de l'arbre</a></p>
        </aside>
      )}
    </main>
  );
}
