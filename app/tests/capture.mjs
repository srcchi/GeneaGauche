// Capture d'écran pour contrôler un affichage (Chrome installé, puppeteer-core).
//   node tests/capture.mjs app <Qid|accueil|comparer/Qa/Qb> <sortie.png>    l'application (app/dist, npm run build)
//   node tests/capture.mjs arbre <Qid> <sortie.png>  l'arbre interactif, zoomé et centré sur une organisation
import path from "node:path";
import { pathToFileURL } from "node:url";
import { RACINE, ouvrir } from "./navigateur.mjs";

const [, , vue, q, sortie] = process.argv;
const { navigateur, base, fermer } = await ouvrir({ port: 4175, app: vue === "app" });
const page = await navigateur.newPage();
const [vl, vh] = (process.env.VUE || "1400x900").split("x").map(Number);  // VUE="3200x2400" : grande fenêtre
await page.setViewport({ width: vl, height: vh, deviceScaleFactor: process.env.VUE ? 1 : 1.5 });
if (vue === "app") {
  // q : un identifiant, « accueil », ou « comparer/Q…/Q… »
  await page.goto(`${base}#${q === "accueil" ? "" : q}`, { waitUntil: "networkidle0" });
  await page.waitForSelector(".fiche h1, .accueil h2");
  // DEFILER="900" : fait défiler la frise de 900 px vers le bas (scénarios hauts, comme l'arbre des Internationales)
  if (process.env.DEFILER) await page.$eval(".defilement", (d, px) => { d.scrollTop = Number(px); }, process.env.DEFILER);
  // SURVOL="1990/Parti socialiste (France)" : souris sur cette barre à cette année (curseur des dirigeants)
  if (process.env.SURVOL) {
    const [an, nom] = process.env.SURVOL.split("/");
    const ou = await page.evaluate((an, nom) => {
      const g = [...document.querySelectorAll("svg.axe text.annee")].find((t) => t.textContent === an);
      const b = [...document.querySelectorAll("g.barre")].find((x) => x.getAttribute("aria-label").startsWith(nom));
      g.scrollIntoView({ inline: "center", block: "nearest" });
      const t = g.getBoundingClientRect(), r = b.querySelector("rect.corps").getBoundingClientRect();
      return { x: t.x + t.width / 2 + 3, y: r.y + r.height / 2 };
    }, an, nom);
    await page.mouse.move(ou.x, ou.y);
    await page.waitForSelector(".survol");
  }
  await page.screenshot({ path: sortie, fullPage: q === "accueil" });
} else {
  await page.goto(`${pathToFileURL(path.join(RACINE, "arbres", "arbre.html")).href}#${q}`, { waitUntil: "load" });
  // capture de la zone autour de la barre, à l'échelle 1 du SVG
  const zone = await page.evaluate((id) => {
    const r = document.querySelector(`rect.barre[data-id="${id}"]`);
    if (!r) return null;
    r.scrollIntoView({ block: "center", inline: "center" });
    const b = r.getBoundingClientRect();
    return { x: Math.max(0, b.left - 350), y: Math.max(0, b.top - 120), width: 700 + b.width, height: 240 };
  }, q);
  if (!zone) throw new Error(`barre ${q} introuvable`);
  await page.screenshot({ path: sortie, clip: zone });
}
await fermer();
console.log(sortie);
