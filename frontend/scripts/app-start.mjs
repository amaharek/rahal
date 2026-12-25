/**
 * Writes the page the phone apps start with. The phone gives it every address that isn't a file,
 * so it finds the file for the page that was asked for, in the player's language.
 */
import { readdirSync, writeFileSync } from "node:fs";

const languages = readdirSync("out").flatMap((f) => f.match(/^([a-z]{2})\.html$/)?.[1] ?? []);
if (!languages.includes("ar")) throw new Error("The app has no pages. Did next build run?");

const script = `
var languages = ${JSON.stringify(languages)}, gone = false;
function go() {
  if (gone) return;
  gone = true;
  var steps = location.pathname.split("/").filter(Boolean);
  if (languages.indexOf(steps[0]) < 0) {
    var wanted = [localStorage.getItem("rahal.lang")].concat(navigator.languages);
    // Old phones call Indonesian "in".
    wanted = wanted.map(function (l) { return (l || "").slice(0, 2).replace("in", "id"); });
    steps.unshift(wanted.find(function (l) { return languages.indexOf(l) >= 0; }) || "ar");
  }
  location.replace("/" + steps.join("/") + ".html" + location.search + location.hash);
}
// The player's choices, from the copy that src/lib/prefs.ts keeps outside this page's storage.
try {
  // Its answer can get lost, like in src/lib/native.ts.
  Capacitor.nativePromise("App", "getState");
  Capacitor.nativePromise("Preferences", "get", { key: "prefs" }).then(function (kept) {
    var all = JSON.parse(kept.value || "{}");
    for (var key in all) localStorage.setItem(key, all[key]);
  }).then(go, go);
  setTimeout(go, 1500);
} catch (e) { go(); }
`;
writeFileSync(
  "out/index.html",
  `<!doctype html><meta charset="utf-8"><title>Rahal</title><script>${script}</script>\n`,
);
console.log(`The app speaks ${languages.length} languages.`);
