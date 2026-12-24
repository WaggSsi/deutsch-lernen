/* Vocabulary sets: overview (word lists by level, topics, verb structures) and one page per set.
   Set ids in the address: a deck number ("09"), "t-<topic>", "s-<status>" or "fav".
   The set studied last is kept in store.fav as "ls:<id>" = time, so it follows the user to other devices. */
window.Karten = function (ui) {
  "use strict";
  const { store, useStore, APP, Chips, Bar, Row, MODES, facOf, unitState, SRS, fmt, pct } = ui;
  const { useState, useEffect, useMemo } = React, h = React.createElement;
  const STATES = [["learning", "Đang học", "Từ đã bắt đầu học"], ["hard", "Khó thuộc", "Từ hay sai hoặc sai mà chưa sửa"], ["known", "Đã thuộc", "Từ nhớ được lâu, 21 ngày mới cần ôn lại"], ["new", "Chưa học", "Từ chưa học lần nào"]];
  const LISTS = ["09", "10", "11", "12"], LEVELS = ["A1", "A2", "B1", "B2"];
  const view = { lv: "all", y: 0 };

  const stateOf = (u) => {
    const s = unitState(u); if (s === "new") return s;
    return APP.E.facets(u).some((f) => { const r = store.P[u.id + ":" + f]; return SRS.weak(r) || SRS.open(r); }) ? "hard" : s;
  };
  const useStates = () => useMemo(() => { const m = {}; APP.E.units.forEach((u) => { m[u.id] = stateOf(u); }); return m; }, [store.ver]);
  const count = (U, S) => { const c = { new: 0, learning: 0, hard: 0, known: 0 }; U.forEach((u) => { c[S[u.id]]++; }); return { ...c, n: U.length, a: U.length - c.new }; };

  function find(id, S) {
    if (!id) return null;
    if (id === "fav") return { id, de: "Favoriten", vi: "Từ yêu thích", u: APP.E.units.filter((u) => store.fav[u.id] > 0) };
    if (id.startsWith("t-")) { const t = APP.T.find((x) => x.id === id.slice(2)); return t && { id, de: t.de, vi: t.vi, u: t.u }; }
    if (id.startsWith("s-")) { const s = STATES.find((x) => x[0] === id.slice(2)); return s && { id, st: s[0], de: s[2], vi: s[1], u: APP.E.units.filter((u) => S[u.id] === s[0]) }; }
    const d = APP.E.DECKS.find((x) => x.id === id);
    return d ? { id, de: d.de, vi: d.vi, src: d.src, u: d.units, subs: d.subs } : null;
  }
  const lastId = () => { let id = null, t = 0; for (const k in store.fav) if (k.startsWith("ls:") && store.fav[k] > t) { t = store.fav[k]; id = k.slice(3); } return id; };
  const open = (id) => { view.y = window.scrollY; location.hash = "karten/" + id; };

  function Tile({ s, S, lv, last }) {
    const U = lv && lv !== "all" ? s.u.filter((u) => u.lvl === lv) : s.u, c = count(U, S);
    if (!c.n) return null;
    return h("li", null, h("button", { type: "button", id: "set-" + s.id, onClick: () => open(s.id) },
      h("b", null, s.vi), h("small", { lang: "de" }, s.de), h(Bar, { a: c.a, b: c.known, n: c.n }),
      h("span", { className: "kn" }, c.a ? `${fmt(c.a)} / ${fmt(c.n)} từ` : `${fmt(c.n)} từ`, last && h("em", null, "Đang học"))));
  }

  function Ring({ c }) {
    let at = 0;
    const part = (n, col) => { const a = at; at += c.a ? 100 * n / c.a : 0; return `${col} ${a}% ${at}%`; };
    const bg = c.a ? `conic-gradient(${part(c.learning, "var(--acc)")},${part(c.hard, "var(--bad)")},${part(c.known, "var(--ok)")})` : "var(--kn)";
    return h("div", { className: "kring", style: { background: bg }, role: "img", "aria-label": `Đã học ${c.a} từ: ${c.learning} đang học, ${c.hard} khó thuộc, ${c.known} đã thuộc` }, h("div", null, h("b", null, fmt(c.a)), h("small", null, "từ đã học")));
  }

  function Overview() {
    useStore();
    const S = useStates(), E = APP.E, [lv, setLv] = useState(view.lv), last = lastId(), cur = find(last, S), all = count(E.units, S);
    view.lv = lv;
    useEffect(() => { window.scrollTo(0, view.y); view.y = 0; }, []);
    const tile = (id, l) => { const s = find(id, S); return h(Tile, { key: id, s, S, lv: l, last: id === last }); };
    const cc = cur && cur.u.length > 0 && count(cur.u, S);
    return h("section", { className: "page lp kset" }, h("div", { className: "lptop" }, h("h1", null, "Meine Karteikarten"), h("p", { className: "lead" }, "Chọn một bộ từ để xem danh sách và học.")),
      h("aside", null,
        cc && h("div", { className: "lpnow" }, h("p", null, "Học gần đây"), h("p", null, h("b", null, cur.vi)), h("p", null, fmt(cc.a), " / ", fmt(cc.n), " từ"), h("button", { type: "button", className: "btn", onClick: () => open(cur.id) }, "Tiếp tục")),
        h("div", { className: "lpstat" }, h(Ring, { c: all }), h("ul", { className: "kst" }, STATES.map(([k, n, tip]) => h("li", { key: k }, h("button", { type: "button", title: tip, disabled: !all[k], onClick: () => open("s-" + k) }, h("i", { className: "dot " + k }), h("span", null, n), h("b", null, fmt(all[k])))))))),
      h("div", { className: "lpmain" },
        h("h2", null, "Theo trình độ"), h("ul", { className: "ktiles" }, LISTS.map((id) => tile(id))),
        h("h2", null, "Theo chủ đề"), h(Chips, { multi: false, opts: [["all", "Tất cả"], ...LEVELS.map((l) => [l, l])], val: lv, set: setLv }),
        h("ul", { className: "ktiles" }, APP.T.map((t) => tile("t-" + t.id, lv))),
        h("h2", null, "Cấu trúc và chia đuôi"), h("ul", { className: "ktiles" }, E.DECKS.filter((d) => !LISTS.includes(d.id)).map((d) => tile(d.id)), tile("fav"))));
  }

  function One({ id, start, show }) {
    useStore();
    const S = useStates(), E = APP.E, set = find(id, S);
    const [lv, setLv] = useState(id.startsWith("t-") && set.u.some((u) => u.lvl === view.lv) ? view.lv : "all"), [st, setSt] = useState("all"), [sub, setSub] = useState("all"), [mode, setMode] = useState("mix"), [lim, setLim] = useState(60);
    useEffect(() => { window.scrollTo(0, 0); }, []);
    useEffect(() => setLim(60), [lv, st, sub]);
    const lvs = LEVELS.filter((l) => set.u.some((u) => u.lvl === l)), one = set.subs && set.subs.find((x) => x.id === sub);
    const base = (one ? one.units : set.u).filter((u) => lv === "all" || u.lvl === lv), c = count(base, S);
    const U = st === "all" || set.st ? base : base.filter((u) => S[u.id] === st), ids = new Set(U.map((u) => u.id)), cards = E.cards.filter((x) => ids.has(x.u.id));
    const M = MODES.map((m) => ({ m, L: cards.filter(facOf(m)) })).filter((x) => x.L.length), cur = M.find((x) => x.m.id === mode) || M[0];
    const go = () => { store.fav["ls:" + id] = Date.now(); store.touch("fav"); start({ cards: cur.L, mode: cur.m.id, title: one ? one.de : set.vi, from: "karten", arg: id }); };
    return h("section", { className: "page" }, h("div", { className: "gbar" }, h("button", { type: "button", className: "link", onClick: () => { location.hash = "karten"; } }, "← Tất cả bộ từ")),
      h("h1", null, set.vi), h("p", { className: "lead", lang: set.st ? "vi" : "de" }, set.de, set.src && " · " + set.src),
      !set.st && h("div", { className: "kbar" }, h(Bar, { a: c.a, b: c.known, n: c.n }), h("p", { className: "muted" }, "Đã học ", fmt(c.a), " / ", fmt(c.n), " từ (", pct(c.a, c.n), "%)")),
      cur ? h("div", { className: "row" }, h("button", { type: "button", className: "btn xl", onClick: go }, c.a && !set.st ? "Học tiếp" : "Bắt đầu học"), h("span", { className: "muted" }, fmt(cur.L.length), " thẻ của ", fmt(U.length), " từ")) : h("p", { className: "muted" }, "Không có từ nào ở mục này."),
      lvs.length > 1 && !LISTS.includes(id) && h("div", { className: "fg" }, h("label", null, "Trình độ"), h(Chips, { multi: false, opts: [["all", "Tất cả"], ...lvs.map((l) => [l, l])], val: lv, set: setLv })),
      set.subs && h("div", { className: "fg" }, h("label", null, "Bộ nhỏ"), h(Chips, { multi: false, opts: [["all", "Tất cả"], ...set.subs.filter((x) => x.units.length).map((x) => [x.id, `${x.vi || x.de} (${x.units.length})`, x.de])], val: sub, set: setSub })),
      !set.st && c.a > 0 && h("div", { className: "fg" }, h("label", null, "Mức độ nhớ"), h(Chips, { multi: false, opts: [["all", `Tất cả (${fmt(c.n)})`], ...STATES.filter((x) => c[x[0]] || x[0] === st).map(([k, n, tip]) => [k, `${n} (${fmt(c[k])})`, tip])], val: st, set: setSt })),
      cur && h("div", { className: "fg" }, h("label", null, "Cách học"), h(Chips, { multi: false, opts: M.map(({ m }) => [m.id, m.vi, m.de]), val: cur.m.id, set: setMode })),
      h("ul", { className: "words" }, U.slice(0, lim).map((u) => h(Row, { key: u.id, u, show }))),
      U.length > lim && h("button", { type: "button", className: "btn ghost", onClick: () => setLim(lim + 100) }, "Xem thêm (", fmt(U.length - lim), ")"));
  }

  return ({ focus, start, show }) => focus && find(focus, {}) ? h(One, { key: focus, id: focus, start, show }) : h(Overview);
};
