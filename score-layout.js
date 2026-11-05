"use strict";

// Shared notation preparation. Private video production uses exactly the app's
// voice/system alignment and tempo precedence; notation data remains untouched.
window.ScoreLayout = (function () {
function applyDefaultTempo(tune, piece) {
  if (!tune || !piece.qpm) return;
  const tempo = tune.metaText.tempo || {};
  if (tempo.bpm) return;  // a numeric Q: in the score wins
  tune.metaText.tempo = Object.assign({}, tempo, { bpm: piece.qpm, duration: [1 / 4] });
}

// Split one voice's music into bars. A bar runs through its closing barline
// (`|`, `||`, `|]`, `|:`, `:|`, `::`, `[|`) plus any volta number (`|1`, `:|2`),
// which is how xml2abc already ends lines. Quoted text, !decorations! and inline
// [X:...] fields are skipped so a `|` or `:` inside them can't end a bar. A
// "bar" holding nothing but space (`:| |:`) folds into the one before it.
function splitBars(music) {
  const bars = [];
  let start = 0, i = 0;
  const n = music.length;
  while (i < n) {
    const c = music[i];
    if (c === '"' || c === "!") {
      const close = music.indexOf(c, i + 1);
      i = close < 0 ? n : close + 1;
      continue;
    }
    if (c === "[" && /[A-Za-z]:/.test(music.substr(i + 1, 2))) {
      const close = music.indexOf("]", i);
      i = close < 0 ? n : close + 1;
      continue;
    }
    const isBar = c === "|" || (c === ":" && (music[i + 1] === ":" || music[i + 1] === "|"))
      || (c === "[" && music[i + 1] === "|");
    if (!isBar) { i++; continue; }
    let j = i;
    while (j < n && ("|:]".includes(music[j]) || (music[j] === "[" && music[j + 1] === "|"))) j++;
    const volta = /^\[?[0-9][0-9,\-]*/.exec(music.slice(j));
    if (volta) j += volta[0].length;
    const text = music.slice(start, j);
    if (bars.length && !/[^\s|:\[\]0-9,\-]/.test(music.slice(start, i))) bars[bars.length - 1] += text;
    else bars.push(text);
    start = i = j;
  }
  const tail = music.slice(start);
  if (/\S/.test(tail)) bars.push(tail);
  else if (bars.length) bars[bars.length - 1] += tail;
  return bars;
}

// The converter wraps each voice's source lines on its own, but abcjs builds
// system k from line k of EVERY voice, and assigns audio tracks by voice position
// within a system. Mismatched breaks therefore stack bars that don't belong
// together and splice one voice's notes into another's track: scrambled sound,
// and a highlight that jumps around. Re-break every voice at the same bars, with
// a line width near the converter's own (the median source line length).
function alignSystems(abc, staffWidth = 620) {
  const lines = abc.split("\n");
  const k = lines.findIndex((l) => /^K:/.test(l));
  if (k < 0) return abc;
  const head = lines.slice(0, k + 1);
  const voices = [];            // { label, music } in order of first body
  const byId = {};
  const widths = [];
  let cur = null;
  for (const line of lines.slice(k + 1)) {
    const v = /^V:\s*(\S+)/.exec(line);
    if (v) { cur = { id: v[1], label: line }; continue; }
    const music = line.replace(/\s*%(?!%).*$/, "");
    if (!cur || !music.trim()) {
      if (!cur && line.trim()) return abc;   // single-voice body: nothing to align
      continue;
    }
    if (!byId[cur.id]) {
      byId[cur.id] = { label: cur.label, music: "" };
      voices.push(byId[cur.id]);
    }
    byId[cur.id].music += " " + music.trim();
    widths.push(music.trim().length);
  }
  if (voices.length < 2) return abc;
  // V: lines with no body (the clef declarations) stay in the header.
  const declared = lines.slice(k + 1).filter((l) => /^V:/.test(l) && !voices.some((v) => v.label === l));
  const barSets = voices.map((v) => splitBars(v.music));
  const count = barSets[0].length;
  if (barSets.some((b) => b.length !== count)) {
    console.warn("alignSystems: voices have different bar counts, leaving line breaks as they are",
      barSets.map((b) => b.length));
    return abc;
  }
  widths.sort((a, b) => a - b);
  const budget = (widths[Math.floor(widths.length / 2)] || 80) * Math.max(1, staffWidth / 620);
  const measure = (bar) => bar.replace(/!.*?!|".*?"/g, "").trim().length;
  const breaks = [];            // bar index each system starts at
  let width = 0;
  for (let b = 0; b < count; b++) {
    const w = Math.max(...barSets.map((bars) => measure(bars[b])));
    if (b === 0 || width + w > budget) { breaks.push(b); width = 0; }
    width += w;
  }
  breaks.push(count);
  const out = head.concat(declared);
  voices.forEach((v, vi) => {
    out.push(v.label);
    for (let s = 0; s + 1 < breaks.length; s++) {
      const text = barSets[vi].slice(breaks[s], breaks[s + 1]).join("").trim();
      out.push(` ${text} %${breaks[s + 1]}`);
    }
  });
  return out.join("\n");
}
  return { alignSystems, applyDefaultTempo };
})();
