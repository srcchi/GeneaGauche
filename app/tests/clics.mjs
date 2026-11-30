// Tests de clics dans un vrai navigateur (Chrome installé, piloté par puppeteer-core) :
// l'application construite (app/dist), l'arbre interactif (arbres/arbre.html) et la page d'accueil.
// Lancer : npm run build puis npm run test:clics (variable CHROME pour un autre chemin de Chrome).
import path from "node:path";
import { pathToFileURL } from "node:url";
import { RACINE, ouvrir } from "./navigateur.mjs";

const resultats = [];
async function essai(nom, f) {
  try {
    await f();
    resultats.push([true, nom]);
  } catch (e) {
    resultats.push([false, `${nom} : ${e.message.split("\n")[0]}`]);
  }
}
function verifier(condition, message) {
  if (!condition) throw new Error(message);
}

const { navigateur, base, fermer } = await ouvrir({ port: 4174 });
const page = await navigateur.newPage();
await page.setViewport({ width: 1400, height: 900 });
const erreursJs = [];
page.on("pageerror", (e) => {
  const ou = (e.stack || "").split(/\r?\n/).slice(1, 3).join(" ");
  erreursJs.push(`${page.url().split("/").slice(-2).join("/")} : ${e.message} ${ou}`);
});
const hash = () => page.evaluate(() => decodeURIComponent(location.hash));
const titreFiche = () => page.$eval(".fiche h1", (h) => h.textContent);
const attendreHash = (attendu) =>
  page.waitForFunction((h) => decodeURIComponent(location.hash) === h, { timeout: 5000 }, attendu);

// ---------- Application ----------
await essai("une adresse #Q ouvre la fiche (PS)", async () => {
  await page.goto(`${base}#Q170972`, { waitUntil: "networkidle0" });
  await page.waitForSelector(".fiche h1");
  verifier((await titreFiche()).includes("Parti socialiste"), `titre : ${await titreFiche()}`);
  verifier((await page.$$("g.barre")).length > 5, "la frise n'a pas de barres");
});

await essai("dirigeants : pas de noms sur la frise d'une organisation, « Fondateurs » dans la fiche", async () => {
  await page.goto(`${base}#Q922707`, { waitUntil: "networkidle0" });
  await page.waitForSelector(".fiche h1");
  verifier((await page.$$(".etiquette-dirigeants")).length === 0, "des noms sur la frise d'une organisation");
  const rubrique = await page.$$eval(".fiche dl.faits dt", (dts) => {
    const dt = dts.find((d) => d.textContent === "Fondateurs");
    return dt ? dt.nextElementSibling.textContent : "";
  });
  verifier(rubrique.includes("Jean-Luc Mélenchon"), `rubrique « Fondateurs » : ${rubrique}`);
});

await essai("dirigeants : « Mélenchon » sur la scission PS → PG dans la comparaison", async () => {
  await page.goto(`${base}#comparer/Q170972/Q922707`, { waitUntil: "networkidle0" });
  await page.waitForSelector("g.barre");
  const etiquettes = await page.$$eval(".etiquette-dirigeants", (t) => t.map((x) => x.textContent));
  verifier(etiquettes.includes("Mélenchon"), `étiquettes : ${etiquettes.join(" | ")}`);
});

await essai("curseur : survoler la barre du PS en 1990 nomme Pierre Mauroy, la fiche liste les dirigeants", async () => {
  await page.goto(`${base}#Q170972`, { waitUntil: "networkidle0" });
  await page.waitForSelector(".fiche h1");
  const ou = await page.evaluate(() => {
    const g = [...document.querySelectorAll("svg.axe text.annee")].find((t) => t.textContent === "1990");
    const ps = [...document.querySelectorAll("g.barre")].find((b) => b.getAttribute("aria-label").startsWith("Parti socialiste (France)"));
    g.scrollIntoView({ inline: "center", block: "nearest" });
    const r = ps.querySelector("rect.corps").getBoundingClientRect();
    const t = g.getBoundingClientRect();   // libellé centré sur sa graduation
    return { x: t.x + t.width / 2 + 3, y: r.y + r.height / 2 };
  });
  await page.mouse.move(ou.x, ou.y);
  await page.waitForSelector(".survol-dirigeants");
  const texte = await page.$eval(".survol-dirigeants", (s) => s.textContent);
  verifier(/En 1990 : Pierre Mauroy \(premier secrétaire\)/.test(texte), `survol : ${texte}`);
  verifier((await page.$("line.curseur-date")) !== null, "pas de curseur");
  const fiche = await page.$eval(".mandats", (f) => f.textContent);
  verifier(fiche.includes("Lionel Jospin") && fiche.includes("Olivier Faure"), "liste des dirigeants incomplète");
});

await essai("arbre des Internationales : depuis l'accueil, le dessin, puis un clic sur la QI ouvre sa frise", async () => {
  await page.goto(base, { waitUntil: "networkidle0" });
  await page.click('a[href="#internationales"]');
  await attendreHash("#internationales");
  await page.waitForSelector("g.boite-inter");
  verifier((await page.$$("g.boite-inter")).length > 60, "trop peu d'Internationales");
  const texte = await page.$eval(".fiche", (f) => f.textContent);
  verifier(texte.includes("WikiRouge") && texte.includes("Repères"), "attribution ou repères absents");
  const qi = await page.$('g.boite-inter[aria-label="Quatrième Internationale"]');
  await qi.evaluate((g) => g.scrollIntoView({ block: "center", inline: "center" }));
  await qi.click();
  await attendreHash("#internationale/Q206682");
});

await essai("hors de l'arbre complet : la fiche de l'ACA montre l'infobox de son article, avec un renvoi cliquable", async () => {
  await page.goto(`${base}#Q18213920`, { waitUntil: "networkidle0" });
  await page.waitForSelector(".fiche h1");
  await page.waitForSelector("dl.infobox-wp");
  const texte = await page.$eval("dl.infobox-wp", (d) => d.textContent);
  verifier(texte.includes("Successeur") && texte.includes("Idéologie"), `infobox : ${texte}`);
  const avant = await hash();
  await page.click("dl.infobox-wp button.lien-org");
  await page.waitForFunction((h) => decodeURIComponent(location.hash) !== h, { timeout: 5000 }, avant);
});

await essai("recherche « lfi » puis Entrée", async () => {
  await page.type("input[type=search]", "lfi");
  await page.waitForSelector(".suggestions li");
  await page.keyboard.press("Enter");
  await attendreHash("#Q27978402");
  await page.waitForFunction(() => document.querySelector(".fiche h1")?.textContent.includes("insoumise"));
});

await essai("recherche sans accents, choix à la souris (« ecologistes »)", async () => {
  await page.type("input[type=search]", "ecologistes");
  await page.waitForSelector(".suggestions li");
  const li = await page.$$(".suggestions li");
  const textes = await Promise.all(li.map((x) => x.evaluate((e) => e.textContent)));
  const i = textes.findIndex((t) => t.startsWith("Les Écologistes"));
  verifier(i >= 0, `suggestions : ${textes.join(" | ")}`);
  await li[i].click();
  await page.waitForFunction(() => document.querySelector(".fiche h1")?.textContent.includes("cologistes"));
});

await essai("clic sur une barre de la frise : sa généalogie et sa fiche", async () => {
  await page.goto(`${base}#Q1332068`, { waitUntil: "networkidle0" }); // SFIO
  await page.waitForSelector("g.barre.choisie");
  const cible = await page.evaluateHandle(() =>
    [...document.querySelectorAll("g.barre")].find((g) => g.getAttribute("aria-label").startsWith("Parti d'unité prolétarienne")));
  verifier(cible.asElement(), "barre du PUP introuvable");
  await cible.asElement().click();
  await page.waitForFunction(() => document.querySelector(".fiche h1")?.textContent === "Parti d'unité prolétarienne");
  verifier(/^#Q/.test(await hash()), `adresse : ${await hash()}`);
  const choisie = await page.$eval("g.barre.choisie", (g) => g.getAttribute("aria-label"));
  verifier(choisie.startsWith("Parti d'unité prolétarienne"), `barre choisie : ${choisie}`);
});

await essai("clic sur une organisation citée dans la fiche", async () => {
  const lien = await page.$(".fiche .lien-org");
  verifier(lien, "aucune organisation cliquable dans la fiche");
  const nom = await lien.evaluate((e) => e.title);
  await lien.click();
  await page.waitForFunction((n) => document.querySelector(".fiche h1")?.textContent === n, { timeout: 5000 }, nom);
});

await essai("liens secondaires : la case met « +secondaires » dans l'adresse", async () => {
  const avant = await hash();
  await page.click(".reglages input[type=checkbox]");
  await attendreHash(`${avant}+secondaires`);
  await page.waitForFunction(() => document.querySelector(".reglages input[type=checkbox]").checked, { timeout: 5000 });
});

await essai("générations : 1 ne montre que les voisins directs", async () => {
  await page.goto(`${base}#Q1332068`, { waitUntil: "networkidle0" });
  await page.waitForSelector("g.barre");
  const toutes = (await page.$$("g.barre")).length;
  await page.select(".reglages select", "1");
  await page.waitForFunction((n) => document.querySelectorAll("g.barre").length < n, { timeout: 5000 }, toutes);
  const une = (await page.$$("g.barre")).length;
  verifier(une > 1 && une < toutes, `${une} barres (toutes : ${toutes})`);
  await page.select(".reglages select", "Infinity");
});

await essai("note [n] d'une phrase : la source correspondante existe", async () => {
  const note = await page.$(".fiche sup a");
  verifier(note, "aucune note");
  const n = await note.evaluate((a) => a.textContent);
  await note.click();
  verifier(await page.$(`#source-${n}`), `source ${n} absente`);
});

await essai("Ensemble ! : mise en garde contre la coalition macroniste", async () => {
  await page.goto(`${base}#Q15985232`, { waitUntil: "networkidle0" });
  await page.waitForSelector(".fiche h1");
  const texte = await page.$eval(".fiche", (f) => f.textContent);
  verifier(texte.includes("Ensemble !"), "sigle « Ensemble ! » absent");
  verifier(texte.includes("À ne pas confondre avecEnsemble pour la République"), "mise en garde absente");  // dt puis dd
  verifier(texte.includes("gauche radicale"), "positionnement absent");
});

await essai("URC (identifiant manuel « fr:… ») : le dégradé de la barre active est bien référencé", async () => {
  await page.goto(`${base}#${encodeURIComponent("fr:Union pour la reconstruction communiste")}`, { waitUntil: "networkidle0" });
  await page.waitForSelector("g.barre.choisie");
  const ok = await page.$eval("g.barre.choisie", (g) => {
    const r = [...g.querySelectorAll("rect")].find((x) => (x.getAttribute("fill") || "").startsWith("url("));
    if (!r) return "pas de dégradé";
    const id = r.getAttribute("fill").slice(5, -1);
    return document.getElementById(id) ? "ok" : `dégradé ${id} introuvable`;
  });
  verifier(ok === "ok", ok);
});

await essai("accueil : un parcours ouvre sa généalogie (« Le communisme depuis Tours »)", async () => {
  await page.goto(base, { waitUntil: "networkidle0" });
  const carte = await page.evaluateHandle(() =>
    [...document.querySelectorAll(".carte")].find((c) => c.textContent.includes("Le communisme depuis Tours")));
  verifier(carte.asElement(), "carte absente");
  await carte.asElement().click();
  await page.waitForFunction(() => document.querySelector(".fiche h1")?.textContent.includes("communiste"));
});

await essai("accueil : comparer deux organisations choisies au clavier (PCF et PSOP : la SFIO)", async () => {
  await page.goto(base, { waitUntil: "networkidle0" });
  const champs = await page.$$(".choix-comparer input[type=search]");
  await champs[0].type("PCF (1920)");
  await page.waitForSelector(".choix-comparer .suggestions li");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.querySelectorAll(".choix-comparer .choisie-puce").length === 1);
  await (await page.$(".choix-comparer input[type=search]")).type("PSOP");
  await page.waitForSelector(".choix-comparer .suggestions li");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => !document.querySelector(".bouton-comparer").disabled);
  await page.click(".bouton-comparer");
  await page.waitForFunction(() => document.querySelector(".fiche h1")?.textContent === "Comparaison");
  const texte = await page.$eval(".fiche", (f) => f.textContent);
  verifier(texte.includes("SFIO"), `résumé : ${texte.slice(0, 120)}`);
  verifier(await page.$("g.barre.commune"), "ancêtre commun non cerclé");
});

await essai("comparaison : un exemple de l'accueil, puis « Inverser »", async () => {
  await page.goto(base, { waitUntil: "networkidle0" });
  await page.click(".exemples-comparer a");
  await page.waitForFunction(() => document.querySelector(".fiche h1")?.textContent === "Comparaison");
  const avant = await hash();
  await page.click(".choix-comparer .ajuster");
  await page.waitForFunction((h) => decodeURIComponent(location.hash) !== h, {}, avant);
  const [, a1, b1] = avant.split("/");
  verifier((await hash()) === `#comparer/${b1}/${a1}`, `adresse : ${await hash()}`);
});

await essai("fiche : « Comparer avec une autre organisation » garde la première", async () => {
  await page.goto(`${base}#Q170972`, { waitUntil: "networkidle0" });
  await page.click(".vers-comparer a");
  await page.waitForSelector(".choix-comparer .choisie-puce");
  verifier((await hash()) === "#comparer/Q170972/", `adresse : ${await hash()}`);
});

await essai("accueil : une organisation active, puis « au hasard »", async () => {
  await page.goto(base, { waitUntil: "networkidle0" });
  await page.click(".puces button");
  await page.waitForSelector(".fiche h1");
  await page.goto(base, { waitUntil: "networkidle0" });
  await page.click(".lien-bouton");
  await page.waitForSelector(".fiche h1");
});

await essai("scénario Entrisme : depuis l'accueil, Révolution dans le PCF, clic vers la fiche du parti visé", async () => {
  await page.goto(base, { waitUntil: "networkidle0" });
  await page.click('a[href="#entrisme"]');
  await page.waitForFunction(() => document.querySelector(".fiche h1")?.textContent === "Les cas documentés");
  const liste = await page.$eval(".fiche", (f) => f.textContent);
  verifier(liste.includes("Révolution") && liste.includes("2001–2016"), "Révolution dans le PCF absente");
  await page.click(".cas-entrisme rect");
  await page.waitForFunction(() => /^#Q|^#fr/.test(location.hash) && document.querySelector(".fiche h1")?.textContent !== "Les cas documentés");
});

await essai("scénario Internationale : depuis l'accueil, la QI, sa frise, ses sections françaises", async () => {
  await page.goto(base, { waitUntil: "networkidle0" });
  await page.click('a.puce-inter[href="#internationale/Q206682"]');
  await page.waitForFunction(() => document.querySelector(".fiche h1")?.textContent === "Quatrième Internationale");
  verifier((await page.$$("g.barre")).length >= 3, "frise des Internationales trop courte");
  const fiche = await page.$eval(".fiche", (f) => f.textContent);
  verifier(fiche.includes("Sections françaises"), "sections absentes");
  await page.click("g.barre:not(.choisie)");
  await page.waitForFunction(() => location.hash.startsWith("#internationale/") && location.hash !== "#internationale/Q206682");
});

await essai("couleurs par courant : la barre de la LCR change de couleur, légende attribuée à WikiRouge", async () => {
  await page.goto(`${base}#Q862627`, { waitUntil: "networkidle0" });
  await page.waitForSelector("g.barre.choisie");
  const avant = await page.$eval("g.barre.choisie rect.corps", (r) => r.getAttribute("fill"));
  const selects = await page.$$(".reglages select");
  await selects[1].select("courant");
  await page.waitForSelector(".source-courants");
  const apres = await page.$eval("g.barre.choisie rect.corps", (r) => r.getAttribute("fill"));
  verifier(avant !== apres, `couleur inchangée (${avant})`);
  verifier((await page.$eval(".legende", (l) => l.textContent)).includes("SU / mandéliens"), "courant absent de la légende");
  await selects[1].select("famille");
});

await essai("organisation inconnue : message, pas de page blanche", async () => {
  await page.goto(`${base}#Q000`, { waitUntil: "networkidle0" });
  await page.waitForSelector(".accueil");
  verifier((await page.$eval(".accueil", (a) => a.textContent)).includes("introuvable"), "message absent");
});

await essai("accueil de l'application : une carte de parcours cliquable", async () => {
  await page.goto(base, { waitUntil: "networkidle0" });
  await page.click(".carte");
  await page.waitForSelector(".fiche h1");
});

// ---------- Arbre interactif ----------
await essai("arbre : un clic sur le PS épingle sa fiche, avec le lien vers l'application", async () => {
  await page.goto(pathToFileURL(path.join(RACINE, "arbres", "arbre.html")).href, { waitUntil: "load" });
  await page.click("#moins");     // « Ajuster » cadre la largeur : le PS (bas de l'arbre) sort de 1400 x 900
  await new Promise((r) => setTimeout(r, 300));
  const cible = await page.evaluateHandle(() =>
    [...document.querySelectorAll("[data-info]")].find((x) => x.dataset.id === "Q170972")
    || document.querySelector('rect.barre[data-id="Q170972"]'));
  verifier(cible.asElement(), "barre du PS introuvable");
  await cible.asElement().click();
  await page.waitForSelector("#bulle.epinglee .vers-appli a", { timeout: 5000 });
  const href = await page.$eval("#bulle .vers-appli a", (a) => a.getAttribute("href"));
  verifier(href === "../app/#Q170972", `lien : ${href}`);
});

await essai("arbre : lien « Généalogie par organisation » dans l'en-tête", async () => {
  verifier(await page.$('header a[href="../app/"]'), "lien absent");
});

// ---------- Arbre complet dans l'application (Arbre.jsx) ----------
await essai("arbre complet : #arbre/Q… centre le PS, ouvre sa fiche et surligne sa lignée", async () => {
  await page.goto(`${base}#arbre/Q170972`, { waitUntil: "networkidle0" });
  await page.waitForFunction(() => document.querySelector(".fiche h1")?.textContent === "Parti socialiste (France)");
  await page.waitForSelector(".arbre-toile svg.focus");
  await page.evaluate(() => new Promise((r) => setTimeout(r, 700)));   // fin du centrage animé
  const n = await page.$$eval(".arbre-toile g.lien.dans-lignee", (l) => l.length);
  verifier(n > 3, `${n} liens surlignés`);
  const choisie = await page.$(".arbre-toile rect.barre.choisie[data-id='Q170972']");
  verifier(choisie, "barre du PS non marquée");
});

await essai("arbre complet : un clic sur une barre la choisit, le survol montre une bulle", async () => {
  const ou = await page.$eval(".arbre-toile rect.barre[data-id='Q170972']", (r) => {
    const b = r.getBoundingClientRect();
    return { x: b.left + Math.min(b.width / 2, 40), y: b.top + b.height / 2 };
  });
  await page.mouse.move(ou.x, ou.y);
  await page.waitForSelector(".bulle-arbre");
  const bulle = await page.$eval(".bulle-arbre", (b) => b.textContent);
  verifier(bulle.includes("PS"), `bulle : ${bulle}`);
  await page.evaluate(() => { location.hash = "arbre"; });     // même page : pas de rechargement
  await attendreHash("#arbre");
  const [toutVoir] = await page.$$("xpath/.//button[contains(., 'Tout voir')]");   // la vue reste sur le PS
  await toutVoir.click();
  await page.evaluate(() => new Promise((r) => setTimeout(r, 700)));
  const pt = await page.$eval(".arbre-toile rect.barre[data-id='Q192821']", (r) => {
    const b = r.getBoundingClientRect();
    return { x: b.left + Math.min(b.width / 2, 40), y: b.top + b.height / 2 };
  });
  await page.mouse.click(pt.x, pt.y);
  await attendreHash("#arbre/Q192821");
});

await essai("arbre complet : la recherche choisit l'organisation dans l'arbre, le filtre estompe les autres familles", async () => {
  await page.type(".recherche input", "Lutte ouvrière");
  await page.waitForSelector(".suggestions li");
  await page.keyboard.press("Enter");
  await attendreHash("#arbre/Q870667");
  const puce = await page.$$(".puce-famille");
  await puce[0].click();
  await page.waitForSelector(".arbre-toile g.contenu-voie.hors-filtre");
});

// ---------- Page d'accueil ----------
await essai("accueil du site : bouton vers l'application", async () => {
  await page.goto(pathToFileURL(path.join(RACINE, "site", "index.html")).href, { waitUntil: "load" });
  verifier(await page.$('a.bouton[href="app/"]'), "bouton absent");
});

await essai("aucune erreur JavaScript", async () => {
  verifier(erreursJs.length === 0, erreursJs.join(" ; "));
});

await fermer();
for (const [ok, nom] of resultats) console.log(`${ok ? "OK    " : "ÉCHEC "} ${nom}`);
const echecs = resultats.filter(([ok]) => !ok).length;
console.log(echecs ? `${echecs} échec(s) sur ${resultats.length}` : `Les ${resultats.length} tests de clics passent.`);
process.exit(echecs ? 1 : 0);
