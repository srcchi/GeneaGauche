// Chrome et le serveur d'aperçu, partagés par les tests de clics et les captures d'écran.
// Variable CHROME pour un autre chemin de Chrome.
import puppeteer from "puppeteer-core";
import { preview } from "vite";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const RACINE = path.resolve(APP, "..");
const CHROME = [
  process.env.CHROME,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "/usr/bin/google-chrome",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].find((p) => p && existsSync(p));

// Ouvre Chrome et, si app, sert l'application construite (app/dist) sur ce port.
export async function ouvrir({ port, app = true }) {
  if (!CHROME) throw new Error("Chrome introuvable : donner son chemin dans la variable CHROME");
  if (app && !existsSync(path.join(APP, "dist", "index.html"))) throw new Error("Lancer d'abord npm run build");
  const serveur = app ? await preview({ root: APP, logLevel: "silent", preview: { port, strictPort: true } }) : null;
  const navigateur = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-first-run"] });
  return {
    navigateur,
    base: serveur?.resolvedUrls.local[0],
    fermer: async () => {
      await navigateur.close();
      if (serveur) await serveur.close();
    },
  };
}
