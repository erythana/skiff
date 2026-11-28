// SPDX-License-Identifier: GPL-3.0-only
// The live screen as a site of its own: the editor's page opened on its Screen tab alone (web/editor.html with
// <html data-live>: LIVE there) and the files that tab loads, in one folder for any static host. Nothing runs on the
// host: the page talks to the unit over Web MIDI (Chrome or Edge) and draws its screen with the copies of Skiff
// beside it (build/cast, made by web/emu/build.sh: they are this checkout's firmware, so the unit must run the same
// version).
//   node web/make_live.mjs OUT [SOURCE-URL]
// OUT gets index.html, fm1backup.js, panel.js, the fonts, felucca_cast.wasm and felucca_cast_smk.wasm, the licence
// texts (the copies are GPL-3.0 programs, the fonts OFL / MIT) and SOURCE.txt: where the source of exactly this build
// is (SOURCE-URL, or this checkout's origin, and its commit: SOURCE_COMMIT where there is no git), which the GPL asks
// of whoever publishes the folder.
// The page can be installed and then needs no network (Chrome, Edge: Install in the address bar): manifest.webmanifest
// and its icons, and sw.js, a service worker that keeps every file of the folder and answers from what it kept. A
// new build (any file changed: the cache is named by all of them) is taken in the background and shown the next time
// the page is opened, whole, never half of one and half of the other.
// Web MIDI and the service worker want a secure context: https, or http://localhost. A plain http address on a local
// network is neither: put https in front of it (web/live/: an image of the folder with a server that does).
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.dirname(here);
const [out, sourceArg] = process.argv.slice(2);
if (!out) { console.error("usage: node web/make_live.mjs OUT [SOURCE-URL]"); process.exit(2); }
const git = (...a) => { try { return execFileSync("git", ["-C", root, ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch (e) { return ""; } };
const copy = (from, to) => { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(from, to); };
const one = (text, mark) => { if (text.split(mark).length !== 2) { console.error(`editor.html must contain ${mark} once; update make_live.mjs`); process.exit(1); } };

const NAME = "Skiff Screen", BG = "#0c0c0c";         // (the page's dark background: editor.html --bg)
let html = fs.readFileSync(path.join(here, "editor.html"), "utf8");
one(html, '<html lang="ja">');
one(html, "</head>");
html = html.replace('<html lang="ja">', '<html lang="ja" data-live>').replace("</head>",
  `<link rel="manifest" href="manifest.webmanifest">\n<meta name="theme-color" content="${BG}">\n` +
  '<link rel="icon" href="icon.svg" type="image/svg+xml">\n<link rel="apple-touch-icon" href="icon-192.png">\n' +
  '<script>if ("serviceWorker" in navigator) addEventListener("load", () => { navigator.serviceWorker.register("sw.js").catch(() => {}); });</script>\n</head>');
fs.rmSync(out, { recursive: true, force: true });   // (a file of an older build would be kept by sw.js too)
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, "index.html"), html);
for (const f of ["fm1backup.js", "panel.js", "fukiai.ttf", "FUKIAI-LICENSE.txt"]) copy(path.join(here, f), path.join(out, f));
for (const f of fs.readdirSync(path.join(here, "fonts")))
  if (!f.startsWith("InterTight")) copy(path.join(here, "fonts", f), path.join(out, "fonts", f));   // (the Learn page's)
let copies = 0;
for (const f of ["felucca_cast.wasm", "felucca_cast_smk.wasm"]) {
  const from = path.join(root, "build", "cast", f);
  if (fs.existsSync(from)) { copy(from, path.join(out, f)); copies++; }
}
if (!fs.existsSync(path.join(out, "felucca_cast.wasm"))) {
  console.error("build/cast/felucca_cast.wasm: no copy of Skiff to draw the screen (sh web/emu/build.sh, after ./build.sh)");
  process.exit(1);
}
for (const f of ["LICENSE", "LICENSING.md"]) copy(path.join(root, f), path.join(out, f));
for (const f of fs.readdirSync(path.join(root, "LICENSES"))) copy(path.join(root, "LICENSES", f), path.join(out, "LICENSES", f));
const version = (fs.readFileSync(path.join(root, "firmware", "src", "felucca.c"), "utf8").match(/^#define FELUCCA_VERSION "([^"]*)"/m) || [])[1] || "?";
const source = sourceArg || git("remote", "get-url", "origin") || "https://github.com/illuminus5/skiff";
const commit = process.env.SOURCE_COMMIT || git("rev-parse", "HEAD");
const dirty = !process.env.SOURCE_COMMIT && git("status", "--porcelain", "--untracked-files=no") ? " (with changes not yet committed)" : "";
fs.writeFileSync(path.join(out, "SOURCE.txt"),
  `Skiff's live screen: the Skiff Editor's Screen tab as a page of its own, for a unit running Skiff ${version}.\n` +
  "Skiff is free software under GPL-3.0-only (LICENSE, LICENSING.md, LICENSES/).\n" +
  `The source of this build: ${source}\n` + (commit ? `Commit: ${commit}${dirty}\n` : "") +
  "Built with web/emu/build.sh and web/make_live.mjs of that source.\n");

// installed, and without a network: the manifest, its icons, the service worker
copy(path.join(root, "docs", "logo", "skiff-icon.svg"), path.join(out, "icon.svg"));
for (const n of [192, 512]) copy(path.join(root, "docs", "logo", `skiff-icon-${n}.png`), path.join(out, `icon-${n}.png`));
fs.writeFileSync(path.join(out, "manifest.webmanifest"), JSON.stringify({
  name: NAME, short_name: NAME, description: `The screen and panel of a unit running Skiff ${version}, live.`,
  id: "./", start_url: "./", scope: "./", display: "standalone", background_color: BG, theme_color: BG,
  icons: [{ src: "icon-192.png", sizes: "192x192", type: "image/png" }, { src: "icon-512.png", sizes: "512x512", type: "image/png" },
    { src: "icon.svg", sizes: "any", type: "image/svg+xml" }],
}, null, 2) + "\n");
const files = [];
(function walk(d) {
  for (const f of fs.readdirSync(path.join(out, d)).sort()) {
    const rel = d ? `${d}/${f}` : f;
    if (fs.statSync(path.join(out, rel)).isDirectory()) walk(rel); else files.push(rel);
  }
})("");
const hash = crypto.createHash("sha256");
for (const f of files) hash.update(f).update(fs.readFileSync(path.join(out, f)));
const build = hash.digest("hex").slice(0, 12);
fs.writeFileSync(path.join(out, "sw.js"),
  `// generated by web/make_live.mjs: every file of this build kept at install, and answered from there (no network needed)\n` +
  `const CACHE = "skiff-screen-${build}", FILES = ${JSON.stringify(["./", ...files])};\n` +
  `self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES))));\n` +
  `self.addEventListener("activate", (e) => e.waitUntil(caches.keys()\n` +
  `  .then((ks) => Promise.all(ks.filter((k) => k.startsWith("skiff-screen-") && k !== CACHE).map((k) => caches.delete(k))))\n` +
  `  .then(() => self.clients.claim())));\n` +
  `self.addEventListener("fetch", (e) => {\n` +
  `  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;\n` +
  `  e.respondWith(caches.open(CACHE).then((c) => c.match(e.request, { ignoreSearch: true })).then((r) => r || fetch(e.request)));\n` +
  `});\n`);
console.log(`live screen: ${out} (Skiff ${version}, ${copies} cop${copies === 1 ? "y" : "ies"} of it, ${files.length} files, build ${build}; ` +
            `source ${source}${commit ? " at " + commit.slice(0, 7) : ""}${dirty})`);
