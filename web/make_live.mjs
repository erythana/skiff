// SPDX-License-Identifier: GPL-3.0-only
// The live screen as a site of its own: the editor's page opened on its Screen tab alone (web/editor.html with
// <html data-live>: LIVE there) and the files that tab loads, in one folder for any static host. Nothing runs on the
// host: the page talks to the unit over Web MIDI (Chrome or Edge; https or localhost) and draws its screen with the
// copies of Skiff beside it (build/cast, made by web/emu/build.sh: they are this checkout's firmware, so the unit
// must run the same version).
//   node web/make_live.mjs OUT [SOURCE-URL]
// OUT gets index.html, fm1backup.js, panel.js, the fonts, felucca_cast.wasm and felucca_cast_smk.wasm, the licence
// texts (the copies are GPL-3.0 programs, the fonts OFL / MIT) and SOURCE.txt: where the source of exactly this build
// is (SOURCE-URL, or this checkout's origin, and its commit), which the GPL asks of whoever publishes the folder.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.dirname(here);
const [out, sourceArg] = process.argv.slice(2);
if (!out) { console.error("usage: node web/make_live.mjs OUT [SOURCE-URL]"); process.exit(2); }
const git = (...a) => { try { return execFileSync("git", ["-C", root, ...a], { encoding: "utf8" }).trim(); } catch (e) { return ""; } };
const copy = (from, to) => { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(from, to); };

const mark = '<html lang="ja">', html = fs.readFileSync(path.join(here, "editor.html"), "utf8");
if (html.split(mark).length !== 2) { console.error(`editor.html must contain ${mark} once; update make_live.mjs`); process.exit(1); }
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, "index.html"), html.replace(mark, '<html lang="ja" data-live>'));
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
const commit = git("rev-parse", "HEAD"), dirty = git("status", "--porcelain", "--untracked-files=no") ? " (with changes not yet committed)" : "";
fs.writeFileSync(path.join(out, "SOURCE.txt"),
  `Skiff's live screen: the Skiff Editor's Screen tab as a page of its own, for a unit running Skiff ${version}.\n` +
  "Skiff is free software under GPL-3.0-only (LICENSE, LICENSING.md, LICENSES/).\n" +
  `The source of this build: ${source}\n` + (commit ? `Commit: ${commit}${dirty}\n` : "") +
  "Built with web/emu/build.sh and web/make_live.mjs of that source.\n");
console.log(`live screen: ${out} (Skiff ${version}, ${copies} cop${copies === 1 ? "y" : "ies"} of it; source ${source}${commit ? " at " + commit.slice(0, 7) : ""}${dirty})`);
