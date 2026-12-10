// « Build » de prod : copie frontend/site/ vers frontend/dist/ (servi par nginx, cf. Dockerfile).
const fs = require("fs");
const path = require("path");
const src = path.resolve(__dirname, "..", "site");
const dist = path.resolve(__dirname, "..", "dist");
fs.rmSync(dist, { recursive: true, force: true });
fs.cpSync(src, dist, { recursive: true });
console.log(`Copié ${src} -> ${dist}`);
