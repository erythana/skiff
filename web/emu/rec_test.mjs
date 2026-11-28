// SPDX-License-Identifier: GPL-3.0-only
// (Skiff Studio) the Screen tab's recording (web/emu/felucca_web.c web_rec, audio.c AUDIO_TAP) in Node: the cast's
// copy (build/cast/felucca_cast.wasm) run by itself, as hires_test.mjs runs it.
//   node web/emu/rec_test.mjs build/cast/felucca_cast.wasm
// Checks: nothing is kept until asked for; while on, every frame the copy renders is there, in order, and is the
// very value the DAC gets (the heavy song: against the copy's own output, sample for sample, both channels), so the
// file has all its bits, 23, not USB audio's 16; taking empties the buffer; off: no more; on again: from empty; a
// long stretch rendered at once (a page kept from running) loses nothing.
import fs from "node:fs";

const wasmPath = process.argv[2] || "build/cast/felucca_cast.wasm";
const B = { PLAY: 10 };
let fails = 0;
const check = (what, ok) => { console.log(`rec: ${what.padEnd(94)} ${ok ? "ok" : "FAIL"}`); if (!ok) fails++; };

const { instance } = await WebAssembly.instantiate(fs.readFileSync(wasmPath), { env: { emscripten_notify_memory_growth() {} } });
const ex = instance.exports;
ex._initialize();
ex.web_nor_erase();
ex.web_boot();
const out = [];                                     // the copy's output as the DAC gets it: [l, r] a frame, 24-bit values
function render(ms) {
  for (let n = Math.round(ms * 44.1); n > 0; n -= 128) {
    const m = Math.min(128, n);
    ex.web_render(m);
    const l = new Float32Array(ex.memory.buffer, ex.web_out_l(), m), r = new Float32Array(ex.memory.buffer, ex.web_out_r(), m);
    for (let i = 0; i < m; i++) out.push(Math.round(l[i] * 8388608), Math.round(r[i] * 8388608));
  }
}
const take = () => { const n = ex.web_rec_take(); return Array.from(new Int32Array(ex.memory.buffer, ex.web_rec_buf(), 2 * n)); };

render(1200);                                       // (the splash over)
check("not asked for: nothing kept", ex.web_rec_take() === 0 && ex.web_rec_lost() === 0);
ex.web_test_heavy();
ex.web_buttons(1 << B.PLAY); render(60); ex.web_buttons(0); render(500);

const at = out.length / 2;                          // frames handed out before the recording began
ex.web_rec(1);
render(3000);
const rec = take();
// the copy renders ahead of what web_render hands out (whole milliseconds into a ring): the recording's first frame
// is one of the next few hundred of the output. Found by its first 2000 frames, then all of it must agree
let lead = -1;
for (let k = 0; k < 2048 && lead < 0; k++) {
  let same = true;
  for (let i = 0; i < 4000 && same; i++) same = out[2 * (at + k) + i] === rec[i];
  if (same) lead = k;
}
const frames = rec.length / 2, cmp = Math.min(frames, out.length / 2 - at - lead);
let diff = 0, peak = 0, low = 0;
for (let i = 0; i < 2 * cmp; i++) {
  if (rec[i] !== out[2 * (at + lead) + i]) diff++;
  peak = Math.max(peak, Math.abs(rec[i]));
  if (rec[i] & 127) low++;
}
check(`3 s of the heavy song: ${frames} frames kept, ${cmp} of them against the copy's output: ${lead < 0 ? "not found in it" : diff + " differ"}`,
      lead >= 0 && frames >= 3 * 44100 - 256 && frames <= 3 * 44100 + 256 && cmp > 120000 && diff === 0);
check(`  it sounds (peak ${(20 * Math.log10(peak / 8388608)).toFixed(1)} dBFS of the DAC's 24 bits), and ${(100 * low / (2 * cmp)).toFixed(0)} % of the values use the 7 bits under USB's 16`,
      peak > 100000 && peak < 4194304 && low > cmp);
check("taken: the buffer is empty, nothing lost", ex.web_rec_take() === 0 && ex.web_rec_lost() === 0);

render(500);
const more = ex.web_rec_take();
ex.web_rec(0);
render(500);
check(`on: 0.5 s more is ${more} frames; off: none`, Math.abs(more - 22050) <= 256 && ex.web_rec_take() === 0);
ex.web_rec(1);
ex.web_rec(1);                                      // (asked twice: still one recording, not emptied again)
render(200);
const again = ex.web_rec_take();
check(`on again: from empty (0.2 s: ${again} frames)`, Math.abs(again - 8820) <= 256);
render(60000);                                      // a minute rendered with nothing taken (a page in the background)
const long = ex.web_rec_take();
check(`a minute rendered at once: ${long} frames waiting, none lost, memory ${ex.memory.buffer.byteLength >> 20} MB`,
      Math.abs(long - 60 * 44100) <= 256 && ex.web_rec_lost() === 0);
console.log(fails ? `rec: ${fails} FAILED` : "rec: all ok");
process.exit(fails ? 1 : 0);
