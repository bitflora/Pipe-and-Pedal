"use strict";

// Pure presentation component, shared with the private Keys & Scores renderer.
// No playback clock, score inference, or registration/audio policy lives here.
window.OrganConsoleView = (function () {
  const BLACK = new Set([1, 3, 6, 8, 10]);
  let serial = 0;
  const isBlack = (pitch) => BLACK.has(pitch % 12);
  function svgNode(name, attributes) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", name);
    Object.entries(attributes || {}).forEach(([key, value]) => node.setAttribute(key, value));
    return node;
  }
  function create(host, options = {}) {
    host.replaceChildren();
    const shell = document.createElement("div");
    shell.className = "organ-console";
    shell.setAttribute("role", "group");
    shell.setAttribute("aria-label", "Organ console; stops use one shared registration");
    const left = document.createElement("div"), right = document.createElement("div");
    left.className = "organ-jamb organ-jamb--left";
    right.className = "organ-jamb organ-jamb--right";
    const center = document.createElement("div");
    center.className = "organ-console-center";
    const svg = svgNode("svg", { viewBox: "0 0 640 346", role: "img", class: "organ-console-keys",
      "aria-label": "Two 61-key manuals and a 32-key pedalboard; depressed keys highlighted" });
    const id = "organ-" + (++serial);
    const defs = svgNode("defs");
    function gradient(name, colors) {
      const g = svgNode("linearGradient", { id: id + name, x1: "0", y1: "0", x2: "0", y2: "1" });
      colors.forEach((color, i) => g.appendChild(svgNode("stop", { offset: i / (colors.length - 1), "stop-color": color })));
      defs.appendChild(g);
    }
    gradient("ivory", ["#fff9e9", "#eee1c5", "#d7c3a0"]);
    gradient("ebony", ["#514637", "#201c18", "#100f0d"]);
    gradient("pedal", ["#b68147", "#d4a56b", "#906036"]);
    gradient("wood", ["#68432b", "#382218", "#56341f"]);
    svg.appendChild(defs);
    svg.appendChild(svgNode("rect", { x: 2, y: 2, width: 636, height: 342, rx: 12, fill: `url(#${id}wood)`, stroke: "#271810", "stroke-width": 3 }));
    const keys = { manual1: new Map(), manual2: new Map(), pedal: new Map() };
    function register(board, pitch, shape) {
      shape.classList.add("organ-key");
      shape.dataset.pitch = pitch;
      shape.dataset.board = board;
      if (!keys[board].has(pitch)) keys[board].set(pitch, []);
      keys[board].get(pitch).push(shape);
      svg.appendChild(shape);
    }
    function label(text, y) {
      const node = svgNode("text", { x: 17, y, class: "organ-board-label" });
      node.textContent = text;
      svg.appendChild(node);
    }
    function manual(board, y, title) {
      svg.appendChild(svgNode("rect", { x: 26, y: y - 5, width: 586, height: 74, rx: 3, fill: "#251911", stroke: "#9a714b" }));
      svg.appendChild(svgNode("rect", { x: 30, y: y - 2, width: 578, height: 5, fill: "#622839" }));
      const whites = new Map();
      let x = 32;
      for (let pitch = 36; pitch <= 96; pitch++) {
        if (isBlack(pitch)) continue;
        whites.set(pitch, x);
        register(board, pitch, svgNode("rect", { x, y, width: 15.7, height: 62, rx: 1.2,
          fill: `url(#${id}ivory)`, stroke: "#796b51", "stroke-width": 0.65, class: "organ-key--white" }));
        x += 16;
      }
      for (let pitch = 36; pitch <= 96; pitch++) {
        if (!isBlack(pitch)) continue;
        register(board, pitch, svgNode("rect", { x: whites.get(pitch - 1) + 10.5, y,
          width: 10, height: 39, rx: 1.3, fill: `url(#${id}ebony)`, stroke: "#090908", "stroke-width": 0.7,
          class: "organ-key--black" }));
      }
      label(title, y + 54);
    }
    manual("manual2", 30, "II");
    manual("manual1", 115, "I");
    const whitePedals = new Map();
    let x = 54;
    for (let pitch = 36; pitch <= 67; pitch++) {
      if (isBlack(pitch)) continue;
      const bottom = x + 14, top = 320 + (bottom - 320) * 0.88;
      whitePedals.set(pitch, { bottom, top });
      register("pedal", pitch, svgNode("path", { d: `M${top - 11},223 L${top + 11},223 L${bottom + 13},325 L${bottom - 13},325 Z`,
        fill: `url(#${id}pedal)`, stroke: "#3b2618", "stroke-width": 1.4, class: "organ-key--pedal" }));
      x += 28;
    }
    for (let pitch = 36; pitch <= 67; pitch++) {
      if (!isBlack(pitch)) continue;
      const a = whitePedals.get(pitch - 1), b = whitePedals.get(pitch + 1);
      const top = (a.top + b.top) / 2, bottom = (a.bottom + b.bottom) / 2;
      // Project the short raised key along the same fan as its natural neighbors.
      const shoulder = top + (bottom - top) * (266 - 223) / (325 - 223);
      const tip = top + (bottom - top) * (271 - 223) / (325 - 223);
      const shoulderHalfWidth = 7 + (266 - 223) / (271 - 223);
      const raised = svgNode("g", { fill: `url(#${id}ebony)`, stroke: "#100e0a", "stroke-width": 1,
        class: "organ-key--black organ-key--pedal" });
      raised.appendChild(svgNode("path", { class: "organ-pedal-top",
        d: `M${top - 7},223 L${top + 7},223 L${shoulder + shoulderHalfWidth},266 L${shoulder - shoulderHalfWidth},266 Z` }));
      raised.appendChild(svgNode("path", { class: "organ-pedal-front",
        d: `M${shoulder - shoulderHalfWidth},266 L${shoulder + shoulderHalfWidth},266 L${tip + 8},271 L${tip - 8},271 Z` }));
      register("pedal", pitch, raised);
    }
    label("Ped.", 211);
    center.appendChild(svg);
    const buttons = new Map();
    (options.stops || []).forEach((stop, i) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "organ-stop-knob";
      button.dataset.stopId = stop.id;
      button.setAttribute("aria-pressed", "false");
      button.title = stop.blurb || stop.name;
      const face = document.createElement("span");
      face.className = "organ-stop-face";
      face.textContent = stop.name;
      button.appendChild(face);
      button.addEventListener("click", () => options.onStopToggle && options.onStopToggle(stop.id));
      (i < Math.ceil(options.stops.length / 2) ? left : right).appendChild(button);
      buttons.set(stop.id, button);
    });
    shell.append(left, center, right);
    const hint = document.createElement("p");
    hint.className = "organ-console-caption";
    hint.textContent = "Manuals I / II · pedal · shared registration";
    host.append(shell, hint);
    let lit = [], warning = [];
    function setKeys(state = {}) {
      lit.forEach((el) => el.classList.remove("organ-key--lit"));
      lit = []; warning = [];
      Object.entries(keys).forEach(([board, map]) => {
        new Set(state[board] || []).forEach((pitch) => {
          const shapes = map.get(pitch);
          if (!shapes) { warning.push({ board, pitch }); return; }
          shapes.forEach((el) => { el.classList.add("organ-key--lit"); lit.push(el); });
        });
      });
      shell.dataset.outOfCompass = warning.length ? JSON.stringify(warning) : "";
      hint.textContent = warning.length
        ? "Note outside console compass: " + warning.map((p) => `${p.board} MIDI ${p.pitch}`).join(", ")
        : "Manuals I / II · pedal · " + (options.registrationLabel || "shared registration");
      return warning.slice();
    }
    function setStops(stopIds = []) {
      buttons.forEach((button, stopId) => button.setAttribute("aria-pressed", String(stopIds.includes(stopId))));
    }
    function setPedalAvailable(available) { shell.classList.toggle("organ-console--no-pedal", !available); }
    setPedalAvailable(options.showPedal !== false);
    return { setKeys, setStops, setPedalAvailable, clear: () => setKeys({}), element: shell };
  }
  return { create };
})();
