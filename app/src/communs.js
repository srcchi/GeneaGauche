export const DEPOT = "https://github.com/srcchi/GeneaGauche";
export const SIGNALER = `${DEPOT}/issues/new?template=erreur.yml`;

export const adresseComparer = (a, b) => `comparer/${a || ""}/${b || ""}`;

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
