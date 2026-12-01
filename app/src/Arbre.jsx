import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { genealogie, renvoisArbre } from "./genealogie.js";
import { Fiche } from "./Fiche.jsx";
import { Legende } from "./Frise.jsx";
import { mesurer } from "./communs.js";

const NS = "http://www.w3.org/2000/svg";
const creer = (parent, nom, attributs) => {
  const e = parent.appendChild(document.createElementNS(NS, nom));
  for (const [k, v] of Object.entries(attributs)) e.setAttribute(k, v);
  return e;
};

// Liens que le dessin dit par une phrase seulement (masquée) : messages contre les barres, trait au survol
function ajouterRenvois(racine, index) {
  racine.querySelector("g.renvois-app")?.remove();
  const paire = (e) => `${e.dataset.a}\n${e.dataset.b}`;
  const traces = new Set([...racine.querySelectorAll("g.lien, g.continuation, g.marque-fusion")].map(paire));
  const ecrites = new Set([...racine.querySelectorAll("text.renvoi")].filter((t) => t.dataset.a && t.dataset.b)
    .map(paire).filter((p) => !traces.has(p)));
  const liens = [...ecrites].map((p) => {
    const [a, b] = p.split("\n");
    return (index.sortants.get(a) || []).find((l) => l.b === b);
  }).filter(Boolean);
  const nombre = (e, k) => Number(e.getAttribute(k));
  const barres = new Map([...racine.querySelectorAll("rect.barre")].map((r) =>
    [r.dataset.id, { x: nombre(r, "x"), y: nombre(r, "y"), w: nombre(r, "width"), h: nombre(r, "height") }]));
  const obstacles = [...racine.querySelectorAll("rect.barre, rect.fin-ouverte, rect.tag-fond")].map((r) =>
    [nombre(r, "x"), nombre(r, "y"), nombre(r, "x") + nombre(r, "width"), nombre(r, "y") + nombre(r, "height")]);
  for (const t of racine.querySelectorAll("text[data-bbox]:not(.renvoi)")) {
    const [x, y, w, h] = t.dataset.bbox.split(",").map(Number);
    obstacles.push([x, y, x + w, y + h]);
  }
  const { x0, t0, ppa } = racine.dataset;
  const r = renvoisArbre(barres, obstacles, liens, {
    X: (t) => Number(x0) + (t - Number(t0)) * Number(ppa),
    mesurer: (s) => mesurer(s, 9),
    sigle: (q) => index.orgs.get(q).sigle,
  });
  const calque = creer(racine, "g", { class: "renvois-app" });
  const couleur = (l) => index.styles[l.rel]?.couleur || "#555";
  for (const [l, pts] of r.traces) {
    const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x},${y}`).join(" ");
    const g = creer(calque, "g", { class: "trait-renvoi" });
    g.dataset.a = l.a;
    g.dataset.b = l.b;
    creer(g, "path", { d, class: "halo-renvoi" });
    creer(g, "path", { d, class: "trait", stroke: couleur(l),
      ...(index.styles[l.rel]?.tirets ? { "stroke-dasharray": index.styles[l.rel].tirets } : {}) });
    const [x, y] = pts[pts.length - 1];
    creer(g, "circle", { cx: x, cy: y, r: 3, fill: couleur(l) });
  }
  for (const m of r.messages) {
    const t = creer(calque, "text", { x: m.x, y: m.y, class: "message-renvoi", fill: couleur(m.liens[0]) });
    t.textContent = m.texte;
    t.dataset.org = m.org;
    t.dataset.liens = m.liens.map((l) => `${l.a}>${l.b}`).join("|");
    t.dataset.info = m.liens.map((l) => `${index.orgs.get(l.a).sigle} → ${index.orgs.get(l.b).sigle}`
      + ` : ${index.styles[l.rel]?.nom || l.rel}${l.t ? `, ${Math.floor(l.t)}` : ""}`).join("\n");
  }
}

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
  const [message, setMessage] = useState(null);  // liens du message de renvoi survolé (« a>b|… »)
  const [familles, setFamilles] = useState(null); // null : toutes ; sinon indices de voies gardées
  const [voies, setVoies] = useState([]);
  const [taille, setTaille] = useState(null);    // largeur et hauteur du dessin
  const cadre = useRef(null);
  const toile = useRef(null);
  const glisse = useRef(null);
  const doigts = useRef(new Map());   // pointeurs posés (id -> position, relative au cadre) ; deux : pincer pour zoomer
  const pince = useRef(null);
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
    ajouterRenvois(racine, index);
  }, [svg, index]);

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
    const non = (e) => e.preventDefault();
    el.addEventListener("wheel", roue, { passive: false });
    const tactiles = ["touchmove", "gesturestart", "gesturechange", "contextmenu"];
    tactiles.forEach((t) => el.addEventListener(t, non, { passive: false }));
    return () => {
      el.removeEventListener("wheel", roue);
      tactiles.forEach((t) => el.removeEventListener(t, non));
    };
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
    // renvois : un trait se montre au survol (ou au choix) d'un de ses bouts, ou de son message
    const vus = new Set(message ? message.split("|") : []);
    racine.querySelectorAll("g.trait-renvoi").forEach((g) => g.classList.toggle("montre",
      vus.has(`${g.dataset.a}>${g.dataset.b}`) || g.dataset.a === actif || g.dataset.b === actif));
    racine.querySelectorAll("text.message-renvoi").forEach((t) => {
      t.classList.toggle("estompe", !!ids && !ids.has(t.dataset.org));
      const voie = racine.querySelector(`rect.barre[data-id="${CSS.escape(t.dataset.org)}"]`)
        ?.closest("g.contenu-voie")?.dataset.voie;
      t.classList.toggle("hors-filtre", !!familles && !familles.has(voie));
    });
    // les deux bouts d'un trait montré restent nets (PG → LFI : LFI n'est pas dans la lignée du PG)
    if (ids) {
      racine.querySelectorAll("g.trait-renvoi.montre").forEach((g) => [g.dataset.a, g.dataset.b].forEach((q) =>
        racine.querySelectorAll(`g.org[data-id="${CSS.escape(q)}"]`).forEach((o) => o.classList.add("dans-lignee"))));
    }
    const garde = (i) => !familles || familles.has(i);
    racine.querySelectorAll("g.contenu-voie, g.voie").forEach((g) => g.classList.toggle("hors-filtre", !garde(g.dataset.voie)));
    racine.querySelectorAll("g.lien").forEach((g) => g.classList.toggle("hors-filtre", !garde(g.dataset.va) && !garde(g.dataset.vb)));
  }, [actif, id, familles, index, svg, message]);

  const basculerFamille = (i) => setFamilles((f) => {
    const n = new Set(f || []);
    if (n.has(i)) n.delete(i); else n.add(i);
    return n.size ? n : null;
  });

  // Plus de survol : ni lignée surlignée ni bulle
  const oublierSurvol = useCallback(() => { setSurvol(null); setBulle(null); setMessage(null); }, []);
  // Le dessin a bougé (glisser, molette, boutons, centrage) : la barre survolée n'est plus sous le pointeur
  useEffect(oublierSurvol, [vue, oublierSurvol]);
  // Appui interrompu sans relâchement (annulation, capture perdue) : sans cela le dessin suit la souris
  const abandon = (e) => {
    if (e?.pointerId != null) doigts.current.delete(e.pointerId);
    if (doigts.current.size < 2) pince.current = null;
    if (doigts.current.size || !glisse.current) return;
    glisse.current = null;
    oublierSurvol();
  };

  // Pointeur : glisser pour déplacer ; un clic sans glisser choisit une organisation ; dans le vide, il rétablit
  // tout l'affichage (choix, surbrillance, bulle)
  // doigts : pointerId -> [clientX, clientY] ; à deux, le pincement règle zoom et déplacement ensemble
  const pointeDuGeste = () => {
    const [[ax, ay], [bx, by]] = [...doigts.current.values()];
    const c = cadre.current.getBoundingClientRect();
    return { d: Math.hypot(ax - bx, ay - by) || 1, cx: (ax + bx) / 2 - c.left, cy: (ay + by) / 2 - c.top };
  };
  const derniereVue = useRef(null);
  derniereVue.current = vue;
  const appui = (e) => {
    if (e.button !== 0 || !vue) return;
    doigts.current.set(e.pointerId, [e.clientX, e.clientY]);
    if (doigts.current.size === 2) {
      pince.current = { ...pointeDuGeste(), vue: derniereVue.current };
      glisse.current = null;
      oublierSurvol();
      return;
    }
    glisse.current = { px: e.clientX, py: e.clientY, x: vue.x, y: vue.y, bouge: false };
    cadre.current.setPointerCapture(e.pointerId);
  };
  const deplacement = (e) => {
    if (doigts.current.has(e.pointerId)) doigts.current.set(e.pointerId, [e.clientX, e.clientY]);
    const pc = pince.current;
    if (pc && doigts.current.size >= 2) {
      const n = pointeDuGeste();
      const k = borner(pc.vue.k * (n.d / pc.d)), f = k / pc.vue.k;
      setAnime(false);
      setVue({ k, x: n.cx - (pc.cx - pc.vue.x) * f, y: n.cy - (pc.cy - pc.vue.y) * f });
      return;
    }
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
    setMessage(cible?.closest?.("text.message-renvoi")?.dataset.liens || null);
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
    doigts.current.delete(e.pointerId);
    if (pince.current) {
      if (doigts.current.size < 2) {
        pince.current = null;
        const reste = [...doigts.current.values()][0];
        const v = derniereVue.current;
        glisse.current = reste ? { px: reste[0], py: reste[1], x: v.x, y: v.y, bouge: true } : null;
      }
      return;
    }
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
