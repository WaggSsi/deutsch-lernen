/* Brezi, the mascot of the AI chat: a pink robot cat, drawn as SVG so that every part can move.
   Brezi({ mood, head, touch }): head = only the head; study = with glasses; touch(part) = called with ears, tail, head or body.
   Moods: idle, hi, think, talk, happy, love, sad, sleep. The movements are in style.css under .bz. */
window.Brezi = (function () {
  "use strict";
  const { useRef, useEffect, useId } = React, h = React.createElement;
  const P = (d, fill, x) => h("path", { d, fill, ...x });
  const L = (d, stroke, w, x) => h("path", { d, stroke, strokeWidth: w, fill: "none", strokeLinecap: "round", strokeLinejoin: "round", ...x });
  const GLOW = "#ffb3ec", DARK = "#7d3350", OVER = "#a3506f", LIGHT = "#f6a9c4", GOLD = "#e9b872";
  const EYES = {
    idle: () => [h("g", { key: 1, className: "look" }, h("g", { className: "blink", fill: GLOW }, h("ellipse", { cx: 72, cy: 82, rx: 7.5, ry: 11.5 }), h("ellipse", { cx: 118, cy: 82, rx: 7.5, ry: 11.5 })))],
    hi: () => [h("g", { key: 1, className: "look" }, h("ellipse", { cx: 72, cy: 82, rx: 7.5, ry: 11.5, fill: GLOW })), L("M127 74l-15 8 15 7", GLOW, 5, { key: 2 })],
    think: () => [h("g", { key: 1, className: "ponder", fill: GLOW }, h("ellipse", { cx: 74, cy: 77, rx: 7, ry: 9 }), h("ellipse", { cx: 120, cy: 77, rx: 7, ry: 9 }))],
    happy: () => [L("M63 86q9-14 18 0", GLOW, 5, { key: 1 }), L("M109 86q9-14 18 0", GLOW, 5, { key: 2 })],
    sad: () => [h("g", { key: 1, fill: GLOW }, h("ellipse", { cx: 72, cy: 86, rx: 6.5, ry: 8 }), h("ellipse", { cx: 118, cy: 86, rx: 6.5, ry: 8 })), L("M62 75l14-5M128 75l-14-5", GLOW, 3.5, { key: 2 })],
    sleep: () => [L("M63 83q9 7 18 0", GLOW, 4.5, { key: 1 }), L("M109 83q9 7 18 0", GLOW, 4.5, { key: 2 })],
    love: () => [72, 118].map((x) => P(`M${x} 92c-17-11-9-22 0-14 9-8 17 3 0 14z`, "#ff5fb8", { key: x, className: "beat" })),
  };
  EYES.talk = EYES.idle;
  const MOUTH = { sad: "M89 101q6-6 12 0", think: "M91 99h8", sleep: "M92 99q3 2 6 0" };

  return function Brezi({ mood = "idle", head, study, touch }) {
    const box = useRef(), id = "bz" + useId().replace(/\W/g, "");
    // the eyes follow the pointer
    useEffect(() => {
      if (matchMedia("(prefers-reduced-motion:reduce)").matches) return;
      let f = 0;
      const go = (e) => { cancelAnimationFrame(f); f = requestAnimationFrame(() => {
        if (!box.current) return;
        const r = box.current.getBoundingClientRect(); if (!r.width) return;
        const x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height * .4, d = Math.hypot(x, y) || 1, k = Math.min(1, d / 120) * 6;
        box.current.style.setProperty("--ex", (x / d * k).toFixed(1) + "px"); box.current.style.setProperty("--ey", (y / d * k * .7).toFixed(1) + "px");
      }); };
      window.addEventListener("pointermove", go, { passive: true }); window.addEventListener("pointerdown", go, { passive: true });
      return () => { cancelAnimationFrame(f); window.removeEventListener("pointermove", go); window.removeEventListener("pointerdown", go); };
    }, []);
    const g = (n) => `url(#${id}${n})`, part = (p, c, ...k) => h("g", { "data-part": p, className: c }, ...k);
    const grad = (n, a, b) => h("linearGradient", { id: id + n, x1: 0, y1: 0, x2: 0, y2: 1 }, h("stop", { offset: 0, stopColor: a }), h("stop", { offset: 1, stopColor: b }));
    const up = mood === "hi" || mood === "love" || mood === "happy";
    return h("svg", { ref: box, className: "bz " + mood, viewBox: head ? "14 2 162 130" : "4 0 212 236", "aria-hidden": "true", onClick: touch && ((e) => { const p = e.target.closest("[data-part]"); touch(p ? p.dataset.part : "body"); }) },
      h("defs", null, grad("s", "#ffc4d8", "#ec8fb1"), grad("e", "#ff9fe6", "#ffd9f6"), grad("k", "#f0559f", "#cf2c7d"), grad("o", "#b45f7e", "#8d3f5c"), grad("b", "#3a2533", "#120a10")),
      !head && h(React.Fragment, null,
        h("ellipse", { cx: 95, cy: 229, rx: 56, ry: 5, fill: "#0002" }),
        part("tail", "tail", L("M130 188C178 196 190 160 172 140", "#c9447f", 17), L("M130 188C178 196 190 160 172 140", LIGHT, 17, { strokeLinecap: "butt", strokeDasharray: "12 12", strokeDashoffset: -8 })),
        part("body", "flap", P("M124 128c26 8 34-22 72-16-9 6-9 14-7 22-26-10-42 14-65 4z", g("k")), P("M124 134c22 8 32-2 58 10-8 3-9 9-8 16-20-12-34 0-52-14z", "#b8246c")),
        part("body", "",
          P("M66 196h26v22H60z", g("o")), P("M98 196h26l6 22H98z", g("o")),
          P("M54 212h36v10q2 6-3 6H49q-5 0-4-6 1-8 9-10z", g("s")), P("M100 212h36q8 2 9 10 1 6-4 6h-38q-5 0-3-6z", g("s")), L("M46 225h42M102 225h42", DARK, 4), L("M62 213h14M114 213h14", GOLD, 4),
          P("M66 132q29-12 58 0l5 46q3 16-2 24H63q-5-8-2-24z", g("o")), L("M118 134L70 176", DARK, 6), P("M62 172h66v11H62z", DARK), h("rect", { x: 73, y: 169, width: 17, height: 17, rx: 3, fill: "none", stroke: GOLD, strokeWidth: 4 }),
          h("rect", { x: 98, y: 172, width: 32, height: 29, rx: 7, fill: OVER, stroke: DARK, strokeWidth: 2.5 }),
          // a pretzel on the bag: this is where the name comes from
          L("M108 194c-7-6-4-14 2-13 4 1 5 6 9 11M120 194c7-6 4-14-2-13-4 1-5 6-9 11", GLOW, 2.8)),
        part("body", "", L("M126 143q22 14 7 31", OVER, 17), L("M141 164l-15-4", LIGHT, 5), h("circle", { cx: 130, cy: 176, r: 9, fill: DARK })),
        up ? part("body", "wave", L("M64 143Q38 146 32 122", OVER, 17), L("M24 129l15-4", LIGHT, 5), h("circle", { cx: 30, cy: 114, r: 10, fill: DARK }))
          : part("body", "", L("M64 143q-22 14-7 31", OVER, 17), L("M49 164l15-4", LIGHT, 5), h("circle", { cx: 60, cy: 176, r: 9, fill: DARK }))),
      h("g", { className: "hd" },
        part("ears", "ear l", P("M34 62C24 36 28 16 34 9q5-4 11 1l32 30z", g("s")), P("M40 48c-5-13-4-22-1-28l22 19z", g("e"))),
        part("ears", "ear r", P("M156 62c10-26 6-46 0-53q-5-4-11 1l-32 30z", g("s")), P("M150 48c5-13 4-22 1-28l-22 19z", g("e"))),
        part("head", "",
          h("rect", { x: 18, y: 66, width: 18, height: 40, rx: 9, fill: DARK }), h("rect", { x: 154, y: 66, width: 18, height: 40, rx: 9, fill: DARK }), L("M21 76v20M169 76v20", GLOW, 3.5, { className: "led" }),
          h("rect", { x: 28, y: 32, width: 134, height: 92, rx: 42, fill: g("s") }), L("M76 34q-3 16 4 17h30q7-1 4-17", "#d9789c", 2), L("M87 42v7M95 42v7M103 42v7", "#ff8fe0", 4, { className: "led" }),
          P("M58 58h22l8 6h14l8-6h22q17 0 17 18v20q0 18-17 18H58q-17 0-17-18V76q0-18 17-18z", g("b")), P("M58 61h18l5 4q-26 2-34 16-5-20 11-20z", "#fff1"),
          EYES[mood](), study && h("g", { fill: "none", stroke: "#e9b872", strokeWidth: 3 }, h("circle", { cx: 72, cy: 82, r: 17 }), h("circle", { cx: 118, cy: 82, r: 17 }), P("M89 80q6-4 12 0", "none")), mood === "talk" ? h("ellipse", { className: "lip", cx: 95, cy: 100, rx: 6, ry: 5, fill: GLOW }) : L(MOUTH[mood] || "M85 97q0 6 5 6t5-6q0 6 5 6t5-6", GLOW, 3.5),
          L("M46 95l9 1M47 104l9-2M144 95l-9 1M143 104l-9-2", "#ff7fd6", 2.6))),
      !head && part("body", "", P("M58 116q37 18 74 0 6 9-2 17-35 20-70 0-8-8-2-17z", g("k")), L("M64 126q31 15 62 0", "#ad1f63", 2)),
      mood === "sleep" && h("g", { className: "zzz", fill: "#d63aa3", fontWeight: 700, fontSize: 22 }, h("text", { x: 150, y: 34 }, "z"), h("text", { x: 162, y: 20 }, "Z")),
      mood === "love" && h("g", { className: "hearts", fill: "#ff5fb8" }, [[20, 30], [172, 34], [95, 14]].map(([x, y]) => P(`M${x} ${y}c-13-8-7-17 0-11 7-6 13 3 0 11z`, "#ff5fb8", { key: x }))),
      mood === "think" && h("g", { className: "dots", fill: "#d63aa3" }, [146, 158, 170].map((x) => h("circle", { key: x, cx: x, cy: 18, r: 4.5 }))));
  };
})();
