const fs = require("fs");
const path = require("path");

const ignore = new Set([
  ".git",
  ".github",
  "node_modules",
  "android",
  "ios",
  "www",
  "package.json",
  "package-lock.json",
  "capacitor.config.json",
  "capacitor.config.ts",
  "build-www.js",
  "vercel.json",
  ".gitignore"
]);

fs.rmSync("www", { recursive: true, force: true });
fs.mkdirSync("www");

for (const entry of fs.readdirSync(".")) {
  if (ignore.has(entry) || entry.startsWith(".")) continue;
  fs.cpSync(entry, path.join("www", entry), { recursive: true });
}

console.log("Dossier www prêt pour Capacitor !");
