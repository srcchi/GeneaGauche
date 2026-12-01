export const DEPOT = "https://github.com/srcchi/GeneaGauche";
export const SIGNALER = `${DEPOT}/issues/new?template=erreur.yml`;

export const adresseComparer = (a, b) => `comparer/${a || ""}/${b || ""}`;

// Survol des frises et scénarios : dès que le pointeur est dans le vide (ou qu'on y clique), plus de survol ;
// sans cela la mise en évidence restait tant que la souris ne sortait pas du cadre
export const dansLeVide = (elements, oublier) => (e) => { if (!e.target.closest(elements)) oublier(); };

let canvas;
export function mesurer(texte, taille = 12, gras = true) {
  canvas = canvas || document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  ctx.font = `${gras ? "bold " : ""}${taille}px Arial, Helvetica, sans-serif`;
  return ctx.measureText(texte).width;
}

export function texteSur(fond) {
  const c = fond.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);
  const lin = (x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
  const L = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return L > 0.4 ? "#1A1A1A" : "#FFFFFF";
}

// Parcours guidés de l'accueil : une organisation (par son sigle) et les réglages de sa frise
export const PARCOURS = [
  { sigle: "PS", titre: "La famille socialiste", texte: "Des premiers partis socialistes à la SFIO, puis au PS et à ses scissions." },
  { sigle: "PCF (1920)", titre: "Le communisme depuis Tours", texte: "La scission de 1920 et tout ce qui en descend." },
  { sigle: "Les Écologistes", titre: "L'écologie politique", texte: "Des fédérations des années 1970 aux Écologistes d'aujourd'hui." },
  { sigle: "LCR (1974)", titre: "Les trotskystes, de la LCR au NPA", texte: "La lignée de la Quatrième Internationale (Secrétariat unifié)." },
  { sigle: "OCI", titre: "Le courant lambertiste", texte: "De l'OCI au POI et au POID." },
  { sigle: "LFI", titre: "La France insoumise et ses composantes", texte: "Avec les liens secondaires : les organisations membres et leur histoire.", secondaires: true },
  { sigle: "MCFml", titre: "Les maoïstes", texte: "Le MCF(ml), le PCMLF et leurs héritiers." },
  { sigle: "FA", titre: "Les anarchistes et libertaires", texte: "La Fédération anarchiste et sa lignée." },
];
// Comparaisons proposées : deux organisations (par leur sigle)
export const COMPARAISONS = [["LFI", "PS"], ["PCF (1920)", "PSOP"], ["Les Écologistes", "PS"], ["LO", "PS"], ["NPA (2009)", "LO"]];
