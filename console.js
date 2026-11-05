"use strict";

// Playback/score adapter. Presentation itself is in console-view.js.
window.CONSOLE = (function () {
  function parseScoreLayout(abc) {
    const line = /^%%score[ \t]+(.+)$/m.exec(abc || "");
    if (!line) return { manualStaves: 0, pedalStaves: 0, staves: 0, source: "none" };
    const spec = line[1];
    let depth = 0, grouped = 0, free = 0, i = 0;
    while (i < spec.length) {
      const c = spec[i];
      if (c === "{" || c === "[") { depth++; i++; }
      else if (c === "}" || c === "]") { depth = Math.max(0, depth - 1); i++; }
      else if (c === "(") {
        const close = spec.indexOf(")", i);
        if (depth > 0) grouped++; else free++;
        i = close === -1 ? spec.length : close + 1;
      } else if (/[\s|*]/.test(c)) { i++; }
      else {
        let j = i;
        while (j < spec.length && !/[\s|(){}[\]*]/.test(spec[j])) j++;
        if (j > i) { if (depth > 0) grouped++; else free++; }
        i = Math.max(j, i + 1);
      }
    }
    if (grouped > 0 && free > 0)
      return { manualStaves: grouped, pedalStaves: free, staves: grouped + free, source: "braced+pedal" };
    // Preserve the existing braced-three-staff inference. Video profiles
    // specify physical manual assignments separately from notation staves.
    if (grouped >= 3)
      return { manualStaves: grouped - 1, pedalStaves: 1, staves: grouped, source: "braced3" };
    const count = grouped || free;
    return { manualStaves: count, pedalStaves: 0, staves: count, source: grouped ? "braced" : "flat" };
  }
  function layoutFor(piece, abc) {
    const parsed = parseScoreLayout(abc), override = piece && piece.console;
    if (override && typeof override.manualStaves === "number") {
      const manualStaves = Math.max(0, override.manualStaves), pedalStaves = Math.max(0, override.pedalStaves || 0);
      if (manualStaves + pedalStaves <= parsed.staves)
        return { manualStaves, pedalStaves, staves: parsed.staves, source: "override" };
    }
    return parsed;
  }
  function buildMap(visualObj, layout) {
    const map = new Map();
    let staffCount = 0;
    (visualObj.lines || []).forEach((line) => {
      if (!line.staff) return;
      staffCount = Math.max(staffCount, line.staff.length);
      line.staff.forEach((staff, si) => (staff.voices || []).forEach((voice, vi) => {
        (voice || []).forEach((el) => {
          if (!el || el.el_type !== "note" || typeof el.startChar !== "number") return;
          map.set(el.startChar, { key: si + ":" + vi, staff: si,
            pitches: (el.midiPitches || []).map((p) => p.pitch) });
        });
      }));
    });
    return { map, staffCount, layout };
  }
  function boardFor(staff, count, layout) {
    if (layout.pedalStaves > 0 && staff >= count - layout.pedalStaves) return "pedal";
    return staff === 0 ? "manual1" : "manual2";
  }
  let view = null, pending = null, lookup = null, stopIds = [];
  let voiceState = Object.create(null);
  function render(container, piece, abc, visualObj) {
    view = null; lookup = null; pending = null; voiceState = Object.create(null);
    if (!container) return;
    container.replaceChildren();
    if (!visualObj) return;
    const layout = layoutFor(piece, abc);
    view = window.OrganConsoleView.create(container, {
      stops: window.ORGAN_STOPS || [], showPedal: layout.pedalStaves > 0,
      onStopToggle: (stopId) => container.dispatchEvent(new CustomEvent("organ-stop-toggle", { bubbles: true, detail: { stopId } })),
    });
    view.setStops(stopIds);
    pending = { visualObj, layout };
  }
  function setKeys(state) { return view ? view.setKeys(state) : []; }
  function setStops(ids) { stopIds = ids.slice(); if (view) view.setStops(stopIds); }
  function clear() { voiceState = Object.create(null); if (view) view.clear(); }
  function onEvent(ev) {
    if (!view) return;
    try {
      if (!ev) { clear(); return; }
      if (!lookup && pending) { lookup = buildMap(pending.visualObj, pending.layout); pending = null; }
      if (!lookup) return;
      if (ev.performedVoices) {
        // The performance adapter supplies a complete sounding-note snapshot,
        // including ornament neighbors, rolled attacks, and actual releases.
        const state = { manual1: [], manual2: [], pedal: [] };
        ev.performedVoices.forEach((voice) => {
          state[boardFor(voice.staff, lookup.staffCount, lookup.layout)].push(...voice.pitches);
        });
        setKeys(state);
        return;
      }
      (ev.startCharArray || []).forEach((sc) => {
        const entry = lookup.map.get(sc);
        if (entry) voiceState[entry.key] = {
          board: boardFor(entry.staff, lookup.staffCount, lookup.layout), pitches: entry.pitches,
        };
      });
      const state = { manual1: [], manual2: [], pedal: [] };
      Object.values(voiceState).forEach((voice) => state[voice.board].push(...voice.pitches));
      setKeys(state);
    } catch (err) {
      console.error("Console view failed; continuing unlit:", err);
      clear();
    }
  }
  return { parseScoreLayout, layoutFor, render, onEvent, clear, setKeys, setStops };
})();
