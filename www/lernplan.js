/* Lernplan: splits grammar topics and flashcards into dated sessions.
   store.plan = { id, lv, none, wd, start, end, next, items } (null when there is no plan), saved and synced as one document.
     study session: { i, d, t: [topic ids], u: [unit ids], h: [vocabulary themes], n: [part, parts], l: level }
     test session:  { i, d, x: 1, t, u }      covers the sessions since the previous test
   Cups are kept in store.fav as "lp:<plan>:<part>:<1..3>" = time reached, so two devices can only add cups, never lose them.
     parts: g:<topic>, w:<session>, x:<session> (grammar test), y:<session> (word test) */
window.LernplanCore = (function () {
  "use strict";
  const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"], EVERY = 7;
  const at = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d, 12); };
  const str = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const add = (s, n) => { const d = at(s); d.setDate(d.getDate() + n); return str(d); };
  const gap = (a, b) => Math.round((at(b) - at(a)) / 864e5);
  const dates = (from, to, wd) => { const L = []; if (wd.length) for (let d = from; d <= to && L.length < 800; d = add(d, 1)) if (wd.includes(at(d).getDay())) L.push(d); return L; };
  // every 7th session is a test, and the last one when enough was learned since the previous test
  const isTest = (i, n) => i % EVERY === EVERY - 1 || i === n - 1 && n > 3 && i % EVERY >= 2;
  const study = (n) => { let c = 0; for (let i = 0; i < n; i++) if (!isTest(i, n)) c++; return c; };
  const sessionsFor = (need) => { let n = 1; while (study(n) < need) n++; return n; };
  const comfy = (T, U) => sessionsFor(Math.max(1, T, Math.ceil(U / 20)));
  const nth = (from, wd, n) => { let d = from; for (let k = 0; k < 4000; k++, d = add(d, 1)) if (wd.includes(at(d).getDay()) && --n <= 0) return d; return d; };
  const thin = (L, n) => L.length <= n ? L : Array.from({ length: n }, (_, i) => L[Math.floor(i * L.length / n)]);

  /* Vocabulary by theme. ORDER goes from close to everyday life to abstract, with related themes next to each other.
     Words of the other themes (conjunctions, general verbs ...) and the verb structures are "extras": a few of them in every session. */
  const ORDER = "person familie sprechen essen kochen einkauf kleidung farbe wohnen alltag zeit zahl ort verkehr reise land wetter natur tiere koerper gesundheit aussehen gefuehl freizeit feste kultur medien schule berufe arbeit amt geld denken wirtschaft staat".split(" ");
  function themes(units, topics) {
    const M = {}, all = {};
    topics.forEach((t) => t.u.forEach((x) => { const id = x.id || x; (all[id] = all[id] || []).push(t.id); }));
    units.forEach((u, o) => {
      const L = all[u.id] || [], th = ORDER.find((x) => L.includes(x));
      M[u.id] = { l: u.lvl || "", th, s: th || L[0] || u.kind, o, p: u.kind === "verb" ? u.sub : "" };
    });
    return M;
  }
  // shares n sessions out among the weights, one each at least, so that the fullest session stays as small as possible
  const deal = (W, n) => { const c = W.map(() => 1); for (let k = W.length; k < n; k++) { let b = 0; W.forEach((w, i) => { if (w / c[i] > W[b] / c[b]) b = i; }); c[b]++; } return c; };
  const pieces = (L, n) => Array.from({ length: n }, (_, k) => L.slice(Math.round(k * L.length / n), Math.round((k + 1) * L.length / n)));
  // joins the smallest neighbours until every group is worth a session of its own
  function join(G, n, min) {
    G = G.slice();
    while (G.length > 1) {
      let b = 0;
      for (let i = 1; i < G.length - 1; i++) if (G[i].u.length + G[i + 1].u.length < G[b].u.length + G[b + 1].u.length) b = i;
      const s = G.findIndex((g) => g.u.length < min);
      if (G.length <= n) { if (s < 0) break; b = !s ? 0 : s === G.length - 1 || G[s - 1].u.length <= G[s + 1].u.length ? s - 1 : s; }
      G.splice(b, 2, { h: [...G[b].h, ...G[b + 1].h], u: [...G[b].u, ...G[b + 1].u] });
    }
    return G;
  }
  /* the words of n sessions: level by level, inside a level theme by theme */
  function layout(ids, n, M) {
    if (n < 1) return [];
    const at = (id) => M[id] || { l: "", s: "", o: 0, p: "" }, out = [], free = ids.filter((id) => !at(id).l);
    let lv = LEVELS.map((l) => ({ l: [l], u: ids.filter((id) => at(id).l === l) })).filter((x) => x.u.length);
    if (lv.length > n) lv = [{ l: lv.flatMap((x) => x.l), u: lv.flatMap((x) => x.u) }];
    const share = lv.length ? deal(lv.map((x) => x.u.length), n) : [];
    lv.forEach((x, k) => {
      const S = share[k], big = x.u.filter((id) => at(id).th), themed = big.length >= 3 * S, main = themed ? big : [], rest = themed ? x.u.filter((id) => !at(id).th) : x.u;
      const by = ORDER.map((t) => ({ h: [t], u: main.filter((id) => at(id).th === t) })).filter((g) => g.u.length);
      const G = join(by, S, .6 * main.length / S), c = deal(G.map((g) => g.u.length), S);
      const R = G.length ? G.flatMap((g, i) => pieces(g.u, c[i]).map((u, j) => ({ u, h: g.h, n: [j + 1, c[i]], ...(x.l.length === 1 && { l: x.l[0] }) }))) : Array.from({ length: S }, () => ({ u: [] }));
      // extras in runs of four of the same sort (verbs with the same preposition together), every sort spread over the level
      const sort = {}; rest.forEach((id) => { (sort[at(id).s] = sort[at(id).s] || []).push(id); });
      const E = Object.values(sort).flatMap((L) => { L.sort((a, b) => at(a).p.localeCompare(at(b).p) || at(a).o - at(b).o); return L.map((id, i) => [id, (Math.floor(i / 4) * 4 + 2) / Math.max(4, L.length)]); }).sort((a, b) => a[1] - b[1]).map((y) => y[0]);
      const size = R.map((y) => y.u.length); // lighter sessions get more extras
      for (let i = 0; i < E.length; i++) size[size.indexOf(Math.min(...size))]++;
      let e = 0; R.forEach((y, i) => { const m = size[i] - y.u.length; out.push({ ...y, u: [...y.u, ...E.slice(e, e + m)] }); e += m; });
    });
    while (out.length < n) out.push({ u: [] });
    // cards without a level: some kinds have no quiz question, so every kind is spread over the whole plan
    const size = {}, pos = free.map((id) => (size[at(id).s] = (size[at(id).s] || 0) + 1) - 1);
    const F = free.map((id, i) => [id, (pos[i] + .5) / size[at(id).s]]).sort((a, b) => a[1] - b[1]).map((y) => y[0]);
    return out.map((y, i) => ({ ...y, u: [...y.u, ...F.slice(Math.floor(i * F.length / n), Math.floor((i + 1) * F.length / n))] }));
  }
  /* a plan from before the themes: untouched sessions keep their number, day and grammar and only get other words.
     keep(it) = true leaves a session as it is; sessions with cups always stay. */
  function byTheme(fav, plan, M, keep) {
    const open = (it) => !state(fav, plan, it).begun && !(keep && keep(it)), S = plan.items.filter((it) => !it.x && open(it));
    const W = layout(S.flatMap((it) => it.u), S.length, M);
    let k = 0, since = [];
    const items = plan.items.map((it) => {
      if (it.x) { const r = open(it) ? { ...it, u: thin(since, 24) } : it; since = []; return r; }
      const r = open(it) ? { i: it.i, d: it.d, t: it.t, ...W[k++] } : it;
      since = [...since, ...r.u];
      return r;
    });
    return { ...plan, items, v: 2 };
  }

  /* what a level choice contains */
  function content(lessons, units, lv, none, src) {
    // src: "v" verbs and structures, "w" word lists, otherwise both
    units = src === "v" ? units.filter((u) => !u.nw) : src === "w" ? units.filter((u) => u.wl) : units;
    const first = (t) => Math.min(...t.src.filter((n) => lv.includes(lessons.lessons[n - 1].lv)));
    const t = lessons.topics.filter((x) => x.lv.some((l) => lv.includes(l))).sort((a, b) => first(a) - first(b)).map((x) => x.id);
    const u = units.filter((x) => x.lvl ? lv.includes(x.lvl) : none).map((x) => x.id);
    return { t, u };
  }
  function split(t, u, days, next, M, before) {
    // no point in stretching the plan until almost nothing is left per day
    const n = Math.min(days.length, sessionsFor(Math.max(1, t.length, Math.ceil(u.length / 8)))), S = study(n), items = [], W = layout(u, S, M);
    let k = 0, since = before || { t: [], u: [] };
    for (let i = 0; i < n; i++) {
      const it = { i: next++, d: days[i] };
      if (isTest(i, n)) { Object.assign(it, { x: 1, t: since.t, u: thin(since.u, 24) }); since = { t: [], u: [] }; }
      else {
        it.t = t.slice(Math.ceil(k * t.length / S), Math.ceil((k + 1) * t.length / S)); Object.assign(it, W[k++]);
        since = { t: [...since.t, ...it.t], u: [...since.u, ...it.u] };
      }
      items.push(it);
    }
    return { items, next };
  }
  const load = (items) => { const s = items.filter((x) => !x.x); return { w: Math.max(0, ...s.map((x) => x.u.length)), t: Math.max(0, ...s.map((x) => x.t.length)) }; };
  const parts = (it) => it.x ? [it.t.length && "x:" + it.i, it.u.length && "y:" + it.i].filter(Boolean) : [...it.t.map((t) => "g:" + t), ...(it.u.length ? ["w:" + it.i] : [])];
  const cups = (fav, plan, part) => { for (let n = 3; n; n--) if (fav[`lp:${plan.id}:${part}:${n}`] > 0) return n; return 0; };
  const worth = (r) => r >= .9 ? 3 : r >= .6 ? 2 : r > 0 ? 1 : 0;
  const state = (fav, plan, it) => { const c = parts(it).map((p) => cups(fav, plan, p)); return { got: c.reduce((a, b) => a + b, 0), max: c.length * 3, done: c.every((x) => x >= 2), begun: c.some(Boolean) }; };
  // the day a session was finished: when its last part reached 2 cups
  const doneOn = (fav, plan, it) => { const t = Math.max(0, ...parts(it).map((p) => fav[`lp:${plan.id}:${p}:2`] || 0)); return t > 0 ? str(new Date(t)) : it.d; };
  /* the plan with the days that count now. Nothing of this is saved, so two devices always agree.
     Finished sessions get the day they were finished. Open ones move up to the next free study days when the user is ahead,
     but never past their planned day, so a missed session still shows as late. */
  function dated(fav, plan, today) {
    const S = plan.items.map((it) => state(fav, plan, it).done ? { ...it, d: doneOn(fav, plan, it), ok: 1 } : it);
    let d = plan.start > today ? plan.start : today;
    if (S.some((x) => x.ok && x.d === d)) d = add(d, 1);
    const items = S.map((x) => {
      if (x.ok) { const { ok, ...it } = x; return it; }
      if (plan.wd.length) while (!plan.wd.includes(at(d).getDay())) d = add(d, 1);
      const it = d < x.d ? { ...x, d } : x;
      d = add(d, 1);
      return it;
    });
    const last = (L) => L.reduce((a, x) => x.d > a ? x.d : a, "");
    return { ...plan, items, end: last(items) < last(plan.items) ? last(items) : plan.end };
  }
  /* sessions with cups stay as they are; everything untouched is split again over the new days */
  function again(fav, plan, today, end, wd, M) {
    const S = plan.items.map((it) => ({ it, s: state(fav, plan, it) }));
    const done = S.filter((x) => x.s.done).map((x) => x.it), begun = S.filter((x) => x.s.begun && !x.s.done).map((x) => x.it), rest = S.filter((x) => !x.s.begun).map((x) => x.it);
    const from = done.some((x) => x.d === today) ? add(today, 1) : today, days = dates(from, end, wd);
    const t = rest.filter((x) => !x.x).flatMap((x) => x.t), u = rest.filter((x) => !x.x).flatMap((x) => x.u);
    const lastTest = !t.length && !u.length ? rest : [], kept = [...begun, ...lastTest].map((x, i) => ({ ...x, d: days[Math.min(i, days.length - 1)] }));
    const seen = [...done, ...begun], tail = seen.slice(seen.map((x) => !!x.x).lastIndexOf(true) + 1);
    const before = { t: tail.flatMap((x) => x.t), u: tail.flatMap((x) => x.u) }; // learned, but not tested yet
    const free = days.slice(kept.length), more = t.length || u.length ? split(t, u, free, plan.next, M, before) : { items: [], next: plan.next };
    return { ok: days.length > 0 && (free.length > 0 || !(t.length || u.length)), from, begun: kept.length, T: t.length, U: u.length, items: [...done, ...kept, ...more.items], next: more.next, fresh: more.items };
  }
  return { LEVELS, at, str, add, gap, dates, study, comfy, nth, ORDER, themes, layout, byTheme, content, split, load, parts, cups, worth, state, doneOn, dated, again };
})();

window.Lernplan = function (ui) {
  "use strict";
  const { Ask, aboutCard, store, useStore, APP, Chips, Modal, Ic, Quiz, Trans, Review, dueCount, pct } = ui, C = window.LernplanCore;
  const { useState, useEffect, useMemo } = React, h = React.createElement;
  // weekdays for 1 to 7 sessions a week, spread so that rest days lie between them
  const WEEK = [[1], [1, 4], [1, 3, 5], [1, 2, 4, 5], [1, 2, 3, 4, 5], [1, 2, 3, 4, 5, 6], [1, 2, 3, 4, 5, 6, 0]];
  const WD = [[1, "T2"], [2, "T3"], [3, "T4"], [4, "T5"], [5, "T6"], [6, "T7"], [0, "CN"]];
  const today = () => C.str(new Date());
  const day = (s, o) => C.at(s).toLocaleDateString("vi-VN", o || { weekday: "short", day: "numeric", month: "numeric" });
  const month = (s) => { const [y, m] = s.split("-"); return `Tháng ${+m} năm ${y}`; };
  const topic = (id) => APP.L.topics.find((t) => t.id === id);
  let map = null;
  const M = () => map || (map = C.themes(APP.E.units, APP.T));
  // "Đồ ăn, đồ uống (1/3)", or null for sessions without a theme
  const theme = (it) => { const L = (it.h || []).map((id) => APP.T.find((t) => t.id === id)).filter(Boolean).map((t) => t.vi); return L.length ? L.slice(0, 3).join("; ") + (L.length > 3 ? ` và ${L.length - 3} chủ đề khác` : "") + (it.n && it.n[1] > 1 ? ` (${it.n[0]}/${it.n[1]})` : "") : null; };
  const words = (it) => it.u.length ? theme(it) || it.u.length + " từ và cấu trúc" : null;
  const st = (it) => C.state(store.fav, store.plan, it), cup = (p) => C.cups(store.fav, store.plan, p);
  const real = () => C.dated(store.fav, store.plan, today());
  const view = { mode: "grid", y: 0 };
  const save = (p) => { store.plan = p; store.planT = Date.now(); store.touch("plan"); };
  const Cup = () => h("svg", { className: "cup", viewBox: "0 0 24 24", width: 18, height: 18, "aria-hidden": "true" }, h("path", { d: "M6 3h12v2h3v3a4 4 0 0 1-4 4h-.4A5 5 0 0 1 13 14.9V18h3v3H8v-3h3v-3.100A5 5 0 0 1 7.400 12H7a4 4 0 0 1-4-4V5h3zM5 7v1a2 2 0 0 0 1.500 1.900L6 7zm14 0h-1l-.5 2.900A2 2 0 0 0 19 8z", fill: "currentColor" }));
  const Cups = ({ n, max }) => h("span", { className: "cups", "aria-label": `${n} trên ${max} cúp` }, h(Cup), n, "/", max);
  // the session to do now: first unfinished one
  const current = (p) => p.items.find((it) => !st(it).done) || null;

  function award(part, ratio) {
    const p = store.plan; if (!p) return;
    if (!p.items.some((it) => C.parts(it).includes(part))) return;
    const n = C.worth(ratio), had = cup(part);
    for (let k = had + 1; k <= n; k++) store.fav[`lp:${p.id}:${part}:${k}`] = Date.now();
    if (part.startsWith("g:") && n >= 2 && !(store.fav["gl:" + part.slice(2)] > 0)) store.fav["gl:" + part.slice(2)] = Date.now();
    if (n > had) store.touch("fav");
  }

  function Days({ wd, set }) {
    return h(React.Fragment, null,
      h("div", { className: "fg" }, h("label", null, "Số buổi mỗi tuần"), h(Chips, { multi: false, opts: WEEK.map((x, i) => [i + 1, i + 1 + " buổi"]), val: wd.length, set: (n) => n && set(WEEK[n - 1]) })),
      h("div", { className: "fg" }, h("label", null, "Học vào các ngày (chạm để đổi)"), h(Chips, { opts: WD, val: wd, set })));
  }
  const SPAN = [30, 60, 90, 120, 180];
  function Span({ n, set, best }) {
    const [txt, setTxt] = useState(null);
    return h("div", { className: "fg" }, h("label", null, "Học trong bao nhiêu ngày"),
      h(Chips, { multi: false, opts: SPAN.map((x) => [x, x + " ngày"]), val: n, set: (x) => { setTxt(null); set(x || n); } }),
      h("div", { className: "lpspan" }, h("label", null, "Số ngày khác ", h("input", { type: "number", inputMode: "numeric", min: 1, max: 730, value: txt === null ? n : txt, onChange: (e) => { setTxt(e.target.value); const v = Math.round(+e.target.value); if (v >= 1) set(Math.min(730, v)); }, onBlur: () => setTxt(null) })),
        best !== n && h("button", { type: "button", className: "link", onClick: () => { setTxt(null); set(null); } }, "Gợi ý vừa sức: ", best, " ngày")));
  }
  function Fit({ n, load, end, short, best, use }) {
    const heavy = load.w > 25 || load.t > 2;
    return h("div", { className: heavy ? "warn" : "go", role: "status" },
      h("p", null, h("b", null, n, " buổi"), ", học xong ngày ", h("b", null, day(end, { day: "numeric", month: "numeric", year: "numeric" })), "."),
      h("p", null, "Mỗi buổi nhiều nhất ", load.t, " chủ điểm ngữ pháp và ", load.w, " từ hoặc cấu trúc."),
      short && h("p", null, "Bạn xong sớm hơn số ngày đã chọn, vì phần nội dung này chỉ đủ cho ", n, " buổi. Muốn học lâu hơn, hãy thêm trình độ hoặc giảm số buổi mỗi tuần."),
      heavy && h("p", null, "Lịch này khá dày. Muốn vừa sức hơn, hãy học trong ", best, " ngày. ", h("button", { type: "button", className: "link", onClick: use }, "Dùng ", best, " ngày")));
  }

  function Create({ cancel }) {
    const [lv, setLv] = useState(["A1", "A2", "B1"]), [none, setNone] = useState("1"), [src, setSrc] = useState("a"), [wd, setWd] = useState(WEEK[4]), [start, setStart] = useState(today()), [len, setLen] = useState(null);
    const c = useMemo(() => C.content(APP.L, APP.E.units, lv, none === "1" && src !== "w", src), [lv, none, src]);
    const any = c.t.length + c.u.length > 0, from = start || today();
    const best = wd.length && any ? C.gap(from, C.nth(from, wd, C.comfy(c.t.length, c.u.length))) + 1 : 30, n = len || best, to = C.add(from, n - 1);
    const days = C.dates(from, to, wd), plan = any && days.length ? C.split(c.t, c.u, days, 1, M()) : null, short = plan && plan.items.length < days.length;
    const make = () => { save({ v: 2, id: Date.now().toString(36), lv, none: none === "1", wd, start: from, end: short ? plan.items[plan.items.length - 1].d : to, next: plan.next, items: plan.items }); window.scrollTo(0, 0); cancel && cancel(); };
    return h("section", { className: "page lpnew" }, h("h1", null, "Tạo Lernplan"),
      h("p", { className: "lead" }, "Chọn trình độ, số buổi mỗi tuần và số ngày muốn học. App chia ngữ pháp và từ vựng thành từng buổi, mỗi buổi học từ theo một chủ đề, cứ sáu buổi học có một buổi kiểm tra."),
      h("div", { className: "fg" }, h("label", null, "Trình độ"), h(Chips, { opts: C.LEVELS.map((l) => [l, l]), val: lv, set: (x) => setLv(C.LEVELS.filter((l) => x.includes(l))) })),
      h("div", { className: "fg" }, h("label", null, "Phần từ vựng"), h(Chips, { multi: false, opts: [["a", "Tất cả"], ["w", "Từ vựng theo trình độ"], ["v", "Động từ và cấu trúc"]], val: src, set: setSrc })),
      src !== "w" && h("div", { className: "fg" }, h("label", null, "Thẻ không ghi cấp độ (chia đuôi, nhóm dễ nhầm, từ loại khác)"), h(Chips, { multi: false, opts: [["1", "Học cùng"], ["0", "Bỏ qua"]], val: none, set: setNone })),
      h(Days, { wd, set: setWd }),
      h(Span, { n, set: setLen, best }),
      h("div", { className: "lpdates" }, h("label", null, "Bắt đầu từ ngày", h("input", { type: "date", value: from, min: today(), onChange: (e) => setStart(e.target.value) }))),
      h("p", { className: "muted" }, "Nội dung: ", c.t.length, " chủ điểm ngữ pháp, ", c.u.length, " từ và cấu trúc.", lv.some((l) => l[0] === "C") && " Phần ngữ pháp có từ A1 đến B2."),
      plan ? h(Fit, { n: plan.items.length, load: C.load(plan.items), end: plan.items[plan.items.length - 1].d, short, best, use: () => setLen(null) }) : h("p", { className: "warn" }, !any ? "Hãy chọn ít nhất một trình độ." : !wd.length ? "Hãy chọn ít nhất một ngày trong tuần." : "Không có ngày học nào trong khoảng này."),
      h("div", { className: "row" }, h("button", { type: "button", className: "btn", disabled: !plan, onClick: make }, "Tạo plan"), cancel && h("button", { type: "button", className: "btn ghost", onClick: cancel }, "Huỷ")));
  }

  function Again({ close }) {
    const [p] = useState(real), [wd, setWd] = useState(p.wd), [len, setLen] = useState(p.end > today() ? C.gap(today(), p.end) + 1 : null);
    const probe = C.again(store.fav, p, today(), C.add(today(), 3), [0, 1, 2, 3, 4, 5, 6], M());
    const best = wd.length ? C.gap(today(), C.nth(probe.from, wd, Math.max(1, probe.begun + (probe.T + probe.U ? C.comfy(probe.T, probe.U) : 0)))) + 1 : 30, n = len || best, to = C.add(today(), n - 1);
    const r = C.again(store.fav, p, today(), to, wd, M()), last = r.items.length ? r.items.reduce((a, x) => x.d > a ? x.d : a, "") : to, short = r.ok && C.dates(C.add(last, 1), to, wd).length > 0;
    return h(Modal, { title: "Đổi lịch học", close },
      h("p", { className: "muted" }, "Các buổi đã học và số cúp được giữ nguyên. Phần chưa học được chia lại từ hôm nay."),
      h(Days, { wd, set: setWd }), h(Span, { n, set: setLen, best }),
      r.ok ? h(Fit, { n: r.items.filter((x) => !st(x).done).length, load: C.load(r.fresh), end: last, short, best, use: () => setLen(null) }) : h("p", { className: "warn" }, "Không đủ ngày học trong khoảng này. Hãy tăng số ngày hoặc số buổi mỗi tuần."),
      h("div", { className: "row" }, h("button", { type: "button", className: "btn", disabled: !r.ok, onClick: () => { save({ ...p, wd, end: short ? last : to, next: r.next, items: r.items }); close(); } }, "Lưu lịch mới"), h("button", { type: "button", className: "btn ghost", onClick: close }, "Huỷ")));
  }

  // one multiple-choice question per word, recorded like an exam answer
  const ask = (id) => {
    const E = APP.E, u = E.by[id]; if (!u) return null;
    for (const c of E.cards.filter((x) => x.u.id === id && !Eng.NOCHOICE.has(x.f))) { const o = E.choices(c); if (o && o.length > 1) return { c, o }; }
    return null;
  };
  function WordQuiz({ units, onEnd, again, done }) {
    const Q = useMemo(() => Eng.shuffle(units.map(ask).filter(Boolean)).slice(0, 15), [units]), E = APP.E;
    const [i, setI] = useState(0), [pick, setPick] = useState(null), [ok, setOk] = useState(0), [log, setLog] = useState([]);
    const gap = (q) => q.main.split("___").flatMap((x, k) => k ? [h("span", { key: k, className: "gap" }), x] : [x]);
    const show = (c, x) => c.f === "e" ? "-" + x : x;
    const tr = (u) => u.ex && (u.exvi || u.exv) ? { de: u.ex, vi: u.exvi || u.exv, pic: u.id } : { de: E.full(u), vi: u.vi, label: "Nghĩa của từ", pic: u.id };
    useEffect(() => { if (Q.length && i === Q.length) onEnd(ok / Q.length); }, [i]);
    if (!Q.length) return h("p", { className: "warn" }, "Phần này không có câu trắc nghiệm.");
    if (i >= Q.length) return h(React.Fragment, null, h(End, { ok, n: Q.length, again, done }), h(Review, { rows: log.map(({ c, p }) => { const q = E.cue(c); return { q: gap(q), ql: q.lang, pick: show(c, p), a: show(c, E.answer(c)), note: [Eng.F[c.f].vi, q.sub].filter(Boolean).join(" · "), tr: tr(c.u) }; }) }));
    const { c, o } = Q[i], q = E.cue(c), a = E.answer(c);
    const choose = (x) => { if (pick !== null) return; setPick(x); setLog([...log, { c, p: x }]); if (x === a) setOk(ok + 1); store.record(c, x === a ? 3 : 1, { exam: true, err: x === a ? void 0 : Eng.F[c.f].err }); };
    return h("div", { className: "gquiz" }, h("p", { className: "muted" }, "Câu ", i + 1, "/", Q.length, " · ", Eng.F[c.f].vi),
      h("p", { className: "gq", lang: q.lang || "de" }, gap(q)),
      q.sub && h("p", { className: "muted" }, q.sub), q.ctx && h("p", { lang: "de" }, q.ctx.replace("___", "＿＿＿")), q.tr && h("p", { className: "muted" }, q.tr), c.f !== "m" && q.ask && h("p", { className: "muted" }, q.ask.join(" · ")),
      h("div", { className: "gopts" }, o.map((x) => h("button", { key: x, type: "button", disabled: pick !== null && x !== a && x !== pick, className: pick === null ? "" : x === a ? "right" : x === pick ? "false" : "", onClick: () => choose(x) }, show(c, x)))),
      pick !== null && h("div", { className: "verdict " + (pick === a ? "yes" : "no"), role: "status" }, h("b", null, pick === a ? "Đúng" : "Chưa đúng")),
      pick !== null && h(Trans, tr(c.u)),
      pick !== null && h(Ask, { key: i, ok: pick === a, about: () => aboutCard(c, { pick: show(c, pick), opts: o.map((x) => show(c, x)) }) }),
      pick !== null && h("button", { type: "button", className: "btn", onClick: () => { setPick(null); setI(i + 1); } }, i + 1 < Q.length ? "Câu tiếp" : "Xem kết quả"));
  }
  const End = ({ ok, n, again, done }) => { const w = C.worth(ok / n); return h("div", { className: "end gend" }, h("p", { className: "big" }, ok, "/", n, h("small", null, "câu đúng")), h("p", null, "Lần này được ", w, " cúp. ", w < 2 ? "Đúng từ 60% để được 2 cúp và hoàn thành phần này." : w < 3 ? "Đúng từ 90% để được 3 cúp." : "Bạn đạt số cúp cao nhất."), h("div", { className: "row" }, h("button", { type: "button", className: "btn" + (w > 1 ? " ghost" : ""), onClick: again }, "Làm lại"), h("button", { type: "button", className: "btn" + (w > 1 ? "" : " ghost"), onClick: done }, "Về buổi học"))); };

  const count = (it) => { const n = it.h ? it.u.filter((id) => M()[id] && it.h.includes(M()[id].th)).length : 0, m = it.u.length - n; return n ? n + " từ theo chủ đề" + (m ? ", " + m + " từ và cấu trúc khác" : "") + (it.l ? " · " + it.l : "") : it.u.length + " từ và cấu trúc"; };
  const NAME = { w: "Từ vựng của buổi", x: "Kiểm tra ngữ pháp", y: "Kiểm tra từ vựng" };
  const title = (p) => p[0] === "g" ? topic(p.slice(2)).de : NAME[p[0]];
  const note = (p, it) => p[0] === "g" ? topic(p.slice(2)).vi : p[0] === "w" ? count(it) : p[0] === "x" ? "10 câu từ " + it.t.length + " chủ điểm vừa học" : "tối đa 15 câu về từ của các buổi trước";

  function Day({ it, go, start }) {
    useStore();
    const p = real(), no = p.items.findIndex((x) => x.i === it.i) + 1, s = st(it), [run, setRun] = useState(null);
    const E = APP.E, due = dueCount();
    useEffect(() => { window.scrollTo(0, 0); }, [run && run.p]);
    if (run) {
      const end = (r) => award(run.p, r), again = () => setRun({ p: run.p, k: run.k + 1 }), done = () => setRun(null);
      const G = run.p[0] === "g" ? [run.p.slice(2)] : it.t;
      return h("section", { className: "page gtopic", key: run.k }, h("div", { className: "gbar" }, h("button", { type: "button", className: "link", onClick: done }, "← Buổi ", no)), h("h1", null, title(run.p)),
        run.p[0] === "g" || run.p[0] === "x" ? h(GQuiz, { ids: G, all: run.p[0] === "g", onEnd: end, again, done }) : h(WordQuiz, { units: it.u, onEnd: end, again, done }));
    }
    const learn = () => {
      const cards = it.u.flatMap((id) => { const L = E.cards.filter((c) => c.u.id === id), m = L.find((c) => ["m", "wc"].includes(c.f)) || L[0]; return m ? [m] : []; });
      start({ cards, style: "flip", free: true, review: true, size: cards.length, title: "Buổi " + no, from: "lernplan", arg: String(it.i) });
    };
    const next = p.items[no];
    return h("section", { className: "page gtopic" }, h("div", { className: "gbar" }, h("button", { type: "button", className: "link", onClick: () => go("lernplan") }, "← Lernplan"), h(Cups, { n: s.got, max: s.max })),
      h("p", { className: "muted" }, day(it.d, { weekday: "long", day: "numeric", month: "numeric", year: "numeric" }), s.done && " · Đã hoàn thành"), h("h1", null, "Buổi ", no, it.x ? ": Kiểm tra" : ""),
      h("p", { className: "lead" }, s.done ? "Buổi này đã xong. Bạn vẫn làm lại được để lấy đủ cúp." : "Mỗi phần cần ít nhất 2 cúp (đúng từ 60%) để xong buổi học."),
      h("ul", { className: "lpparts" }, C.parts(it).map((x) => h("li", { key: x, className: cup(x) >= 2 ? "ok" : "" }, h("div", null, h("b", { lang: x[0] === "g" ? "de" : "vi" }, x[0] === "w" && theme(it) ? "Từ vựng: " + theme(it) : title(x)), h("small", null, note(x, it))), h(Cups, { n: cup(x), max: 3 }),
        h("div", { className: "row" }, x[0] === "g" && h("button", { type: "button", className: "btn ghost", onClick: () => { location.hash = "grammatik/" + x.slice(2); } }, "Đọc bài"), x[0] === "w" && h("button", { type: "button", className: "btn ghost", onClick: learn }, "Học thẻ"),
          h("button", { type: "button", className: "btn" + (cup(x) >= 2 ? " ghost" : ""), onClick: () => setRun({ p: x, k: 0 }) }, "Kiểm tra lấy cúp"))))),
      due > 0 && h("p", null, "Ngoài ra có ", due, " thẻ cũ đến hạn ôn. ", h("button", { type: "button", className: "link", onClick: () => go("wiederholen") }, "Ôn ngay")),
      s.done && next && h("div", { className: "row" }, h("button", { type: "button", className: "btn", onClick: () => { location.hash = "lernplan/" + next.i; } }, "Buổi tiếp theo")));
  }
  function GQuiz({ ids, all, onEnd, again, done }) {
    const items = useMemo(() => { const L = ids.map(topic).filter(Boolean).flatMap((t) => t.q.map((q) => ({ t, q }))); return all ? L : Eng.shuffle(L).slice(0, 10); }, []);
    return h(Quiz, { items, onEnd, end: (ok, n) => h(End, { ok, n, again, done }) });
  }

  function Tile({ it, no, now }) {
    const s = st(it), late = !s.done && it.d < today();
    return h("li", null, h("button", { type: "button", id: "lp-" + it.i, className: "lpt" + (s.done ? " done" : late ? " late" : "") + (now ? " now" : ""), onClick: () => { view.y = window.scrollY; location.hash = "lernplan/" + it.i; } },
      h("span", { className: "lph" }, h("b", null, "Buổi ", no, s.done ? " ✓" : ""), h(Cups, { n: s.got, max: s.max })),
      it.x ? h("span", null, "Kiểm tra tổng hợp") : it.t.map((t) => h("span", { key: t, lang: "de" }, topic(t).de)), !it.x && words(it) && h("span", { className: "lpth" }, words(it)),
      h("small", null, day(it.d), s.done ? " · Đã hoàn thành" : late ? " · Trễ" : it.d === today() ? " · Hôm nay" : s.begun ? " · Đang học" : "")));
  }
  function Month({ m, L, open }) {
    const by = {}; L.forEach((x) => { (by[x.it.d] = by[x.it.d] || []).push(x); });
    const a = m + "-01", pad = (C.at(a).getDay() + 6) % 7, n = new Date(+m.slice(0, 4), +m.slice(5), 0).getDate();
    return h("div", { className: "lpcal" }, WD.map(([, l]) => h("span", { key: l, className: "wd" }, l)), Array.from({ length: pad }, (_, i) => h("span", { key: "p" + i })),
      Array.from({ length: n }, (_, i) => { const d = `${m}-${String(i + 1).padStart(2, "0")}`, X = by[d] || [], x = X.find((y) => !st(y.it).done) || X[0], s = x && st(x.it); return x ? h("button", { key: d, type: "button", className: (s.done ? "done" : d < today() ? "late" : "") + (d === today() ? " now" : ""), "aria-label": `${day(d)}, buổi ${X.map((y) => y.no).join(", ")}`, onClick: () => { if (X.length > 1) return open(X[0].it.i); view.y = window.scrollY; location.hash = "lernplan/" + x.it.i; } }, i + 1, h("small", null, X.length > 1 ? X.length + " buổi" : "B" + x.no)) : h("span", { key: d, className: d === today() ? "now" : "" }, i + 1); }));
  }

  function Overview({ go }) {
    useStore();
    const p = real(), base = store.plan.items, [mode, setMode] = useState(view.mode), [dlg, setDlg] = useState(null);
    view.mode = mode;
    useEffect(() => { window.scrollTo(0, view.y); view.y = 0; }, []);
    if (dlg === "new") return h(Create, { cancel: () => setDlg(null) });
    const L = p.items.map((it, i) => ({ it, no: i + 1 })), S = L.map((x) => st(x.it)), cur = current(p), T = today();
    const done = S.filter((s) => s.done).length, plan = base.filter((it) => it.d < T).length + base.filter((it) => it.d === T && st(it).done).length, n = p.items.length;
    const got = S.reduce((a, s) => a + s.got, 0), max = S.reduce((a, s) => a + s.max, 0), left = Math.max(0, C.gap(T, p.end) + 1), all = C.gap(p.start, p.end) + 1;
    const months = [...new Set(L.map((x) => x.it.d.slice(0, 7)))].sort(), diff = done - plan, no = cur && p.items.indexOf(cur) + 1;
    // a day with several sessions opens as tiles, so each of them can be reached
    const open = (i) => { setMode("grid"); setTimeout(() => { const e = document.getElementById("lp-" + i); if (e) { e.scrollIntoView({ block: "center" }); e.focus({ preventScroll: true }); } }, 0); };
    const jump = () => { if (mode === "cal") return; const e = document.getElementById("lp-" + cur.i); if (e) e.scrollIntoView({ block: "center" }); };
    return h("section", { className: "page lp" }, h("div", { className: "lptop" }, h("h1", null, "Lernplan"), h("p", { className: "lead" }, p.lv.join(", "), ", ", p.wd.length, " buổi mỗi tuần, đến ", day(p.end, { day: "numeric", month: "numeric", year: "numeric" }))),
      h("aside", null,
        h("div", { className: "lpnow" }, cur ? h(React.Fragment, null, h("p", null, h("b", null, cur.d > T ? "Hôm nay không còn buổi nào. Buổi tới: " + day(cur.d) : cur.d < T ? "Bạn còn buổi chưa xong từ " + day(cur.d) : "Buổi học hôm nay")), h("p", null, "Buổi ", no, ": ", cur.x ? "Kiểm tra tổng hợp" : [...cur.t.map((t) => topic(t).de), words(cur)].filter(Boolean).join(" · ")), h("button", { type: "button", className: "btn", onClick: () => { view.y = window.scrollY; location.hash = "lernplan/" + cur.i; } }, cur.d > T ? "Học trước" : "Vào học")) : h("p", null, h("b", null, "Bạn đã học xong toàn bộ plan."))),
        h("div", { className: "lpstat" }, h("h2", null, "Tiến độ học", h("button", { type: "button", className: "link", onClick: () => setDlg("again"), disabled: !cur }, "Đổi lịch học")),
          h("p", null, "Số ngày còn lại", h("span", null, left, "/", all, " ngày")), h("p", null, "Số cúp đã đạt", h(Cups, { n: got, max })),
          h("span", { className: "bar", role: "img", "aria-label": `Đã xong ${done} trên ${n} buổi` }, h("b", { style: { width: pct(done, n) + "%" } })),
          h("p", null, "Đã xong", h("span", null, done, "/", n, " buổi")), h("p", null, "Theo kế hoạch", h("span", null, plan, "/", n, " buổi")),
          h("p", { className: "muted" }, diff < 0 ? `Bạn đang trễ ${-diff} buổi. Hãy học bù hoặc bấm „Đổi lịch học“.` : diff > 0 ? `Bạn đang nhanh hơn kế hoạch ${diff} buổi. Các buổi sau được dời sớm lên theo ngày bạn học.` : "Bạn đang học đúng kế hoạch."))),
      h("div", { className: "lpmain" }, h("div", { className: "row" }, h(Chips, { multi: false, opts: [["grid", "Ô"], ["cal", "Lịch"], ["list", "Danh sách"]], val: mode, set: setMode }), cur && mode !== "cal" && h("button", { type: "button", className: "link", onClick: jump }, cur.d === T ? "Tới hôm nay" : "Tới buổi hiện tại")),
        months.map((m) => { const X = L.filter((x) => x.it.d.startsWith(m)); return h("section", { key: m }, h("h2", { className: "lpm" }, month(m)), mode === "cal" ? h(Month, { m, L: X, open }) : h("ul", { className: mode === "grid" ? "lpgrid" : "lplist" }, X.map((x) => h(Tile, { key: x.it.i, ...x, now: x.it === cur })))); }),
        h("div", { className: "row" }, h("button", { type: "button", className: "btn ghost", onClick: () => setDlg("ask") }, "Tạo plan khác"))),
      dlg === "again" && h(Again, { close: () => setDlg(null) }),
      dlg === "ask" && h(Modal, { title: "Tạo plan khác?", close: () => setDlg(null) }, h("p", null, "Plan mới sẽ thay plan hiện tại và số cúp bắt đầu lại từ 0. Tiến độ thẻ và ngữ pháp vẫn giữ nguyên. Plan cũ chỉ mất khi bạn bấm „Tạo plan“ ở bước sau."), h("div", { className: "row" }, h("button", { type: "button", className: "btn", onClick: () => { setDlg("new"); window.scrollTo(0, 0); } }, "Tiếp tục"), h("button", { type: "button", className: "btn ghost", onClick: () => setDlg(null) }, "Huỷ"))));
  }

  const Page = (props) => { useStore(); if (!store.plan) return h(Create, {}); const p = real(), it = props.focus && p.items.find((x) => String(x.i) === props.focus); return it ? h(Day, { key: p.id + it.i, it, ...props }) : h(Overview, { key: p.id, ...props }); };
  Page.award = award;
  // once per plan; planT + 1, so a plan that was really changed on another device always wins
  Page.upgrade = () => {
    const p = store.plan; if (!p || p.v) return;
    const cur = current(p), seen = cur && cur.u.some((id) => APP.E.cards.some((c) => c.u.id === id && store.P[c.id]));
    store.plan = C.byTheme(store.fav, p, M(), (it) => seen && it === cur); store.planT = (store.planT || 0) + 1; store.touch("plan");
  };
  Page.today = () => {
    if (!store.plan) return null;
    const p = real(), it = current(p), T = today(), done = p.items.filter((x) => st(x).done).length;
    return !it ? { n: p.items.length, done } : { it, no: p.items.indexOf(it) + 1, n: p.items.length, done, future: it.d > T, when: it.d > T ? "Buổi tới: " + day(it.d) : it.d < T ? "Buổi chưa xong từ " + day(it.d) : "Buổi học hôm nay", text: it.x ? "Kiểm tra tổng hợp" : [...it.t.map((t) => topic(t).de), words(it)].filter(Boolean).join(" · ") };
  };
  Page.now = () => { const c = store.plan && current(store.plan); return c ? String(c.i) : null; };
  return Page;
};
