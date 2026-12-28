/* Grammatik section: topic overview, lesson pages, self tests.
   Data: lessons.json, built by scripts/build-grammar.py from content/*.txt.
   State is kept in store.fav as signed timestamps (positive = on, negative = off), so saving,
   merging, backup and export work without a new storage format:
     g:<topic>            bookmarked
     gl:<topic>           learned
     gq:<topic>:<question> last answer right (+) or wrong (-) */
window.Grammatik = function (ui) {
  "use strict";
  const { Ask, Pic, store, useStore, APP, Say, Star, Chips, Bar, rich, pct } = ui;
  const { useState, useEffect, useMemo } = React, h = React.createElement;
  const LEVELS = ["A1", "A2", "B1", "B2"], KASUS = { N: "kN", A: "kA", D: "kD", G: "kG" }, GENUS = { m: "der", f: "die", n: "das" };
  const D = () => APP.L, byId = (id) => D().topics.find((t) => t.id === id);
  const on = (k) => store.fav[k] > 0;
  const mark = (k, v) => { store.fav[k] = v ? Date.now() : -Date.now(); store.touch("fav"); };
  const learned = (t) => on("gl:" + t.id), qk = (t, q) => `gq:${t.id}:${q.id}`;
  const wrongs = (L) => L.flatMap((t) => t.q.filter((q) => store.fav[qk(t, q)] < 0).map((q) => ({ t, q })));
  const score = (t) => { const a = t.q.filter((q) => store.fav[qk(t, q)]); return a.length ? [a.filter((q) => on(qk(t, q))).length, t.q.length] : null; };
  // survives leaving and reopening a topic
  const view = { tab: "thema", q: "", lv: [], st: [], y: 0 };

  // keeps endings such as "-en" on one line
  const glue = (s) => s.replace(/(^|[\s(\/*])-(?=[\p{L}(])/gu, "$1-\u2060");
  const text = (s) => glue(s).split(/(\{[NADGmfn]:[^}]+\})/).map((x, i) => {
    const m = x.match(/^\{(.):(.+)\}$/);
    return m ? h("span", { key: i, className: KASUS[m[1]] ? "in " + KASUS[m[1]] : "art " + GENUS[m[1]] }, m[2]) : h(React.Fragment, { key: i }, rich(x));
  });
  const gap = (s) => s.split("___").flatMap((x, i) => i ? [h("span", { key: i, className: "gap", "aria-label": "chỗ trống" }), x] : [x]);
  const plain = (s) => s.replace(/\*\*|\{.:|\}/g, "");
  let index;
  const find = (q) => {
    index = index || Object.fromEntries(D().topics.map((t) => [t.id, Eng.fold([t.de, t.vi, t.core, ...t.sec.flatMap((s) => [s.t, ...s.b.flatMap((b) => b.p || b.tab.flat())]), ...t.ex.flat(), ...t.err.flat()].map(plain).join(" "))]));
    const w = Eng.fold(q).split(/\s+/).filter(Boolean);
    const inTitle = (t) => w.every((x) => Eng.fold(t.de + " " + t.vi).includes(x));
    // whole phrase first: single Vietnamese syllables such as "động" match almost everywhere
    const phrase = D().topics.filter((t) => index[t.id].includes(w.join(" ")));
    return (phrase.length ? phrase : D().topics.filter((t) => w.every((x) => index[t.id].includes(x)))).sort((a, b) => inTitle(b) - inTitle(a));
  };
  const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const open = (id) => { view.y = window.scrollY; location.hash = "grammatik/" + id; };

  const Row = ({ t }) => {
    const s = score(t);
    return h("li", null, h("button", { type: "button", onClick: () => open(t.id) },
      h("span", { className: "tick" + (learned(t) ? " on" : ""), "aria-label": learned(t) ? "đã học" : "chưa học" }, learned(t) ? "✓" : ""),
      h("span", { className: "gt" }, h("b", { lang: "de" }, t.de), h("small", null, t.vi)),
      h("em", null, t.lv.join(" "), s && h("small", null, s[0], "/", s[1], " câu đúng"))));
  };

  // shown after an answer: the whole German sentence and its Vietnamese translation
  const Trans = ({ de, vi, pic, label = "Dịch câu" }) => de && vi ? h("div", { className: "trans" }, pic && h(Pic, { id: pic }), h("small", null, label), h("p", { lang: "de" }, de), h("p", { className: "tv" }, vi)) : null;

  const Review = ({ rows }) => h("section", { className: "review" }, h("h2", null, "Xem lại đáp án"), h("ol", null, rows.map((r, i) => {
    const ok = r.pick === r.a;
    return h("li", { key: i, className: ok ? "ok" : "no" },
      h("p", { className: "muted" }, "Câu ", i + 1, r.note && " · " + r.note),
      h("p", { className: "gq", lang: r.ql || "de" }, r.q),
      h("p", { className: "mine" }, h("span", null, "Bạn chọn: "), h("b", { lang: r.al }, r.pick), h("span", { className: "tag" }, ok ? "✓ Đúng" : "✗ Chưa đúng")),
      !ok && h("p", { className: "right" }, h("span", null, "Đáp án đúng: "), h("b", { lang: r.al }, r.a)),
      r.y && h("p", { className: "muted" }, r.y), h(Trans, r.tr));
  })));

  function Quiz({ items, done, again, onEnd, end }) {
    const Q = useMemo(() => items.map((x) => ({ ...x, o: shuffle([x.q.a, ...x.q.w]) })), [items]);
    const [i, setI] = useState(0), [pick, setPick] = useState(null), [ok, setOk] = useState(0), [log, setLog] = useState([]);
    useEffect(() => { if (onEnd && Q.length && i === Q.length) onEnd(ok / Q.length); }, [i]);
    const review = i >= Q.length && log.length > 0 && h(Review, { rows: log.map(({ t, q, p }) => { return { q: gap(q.q), pick: p, a: q.a, al: "de", y: q.y, note: (done || end) && t.de, tr: { de: q.d, vi: q.v } }; }) });
    if (i >= Q.length && end) return h(React.Fragment, null, end(ok, Q.length), review);
    if (i >= Q.length) return h(React.Fragment, null, h("div", { className: "end gend" },
      h("p", { className: "big" }, ok, "/", Q.length, h("small", null, "câu đúng")),
      h("p", null, ok === Q.length ? "Bạn trả lời đúng tất cả." : "Các câu sai được lưu ở nút „Ôn câu sai“ của trang Grammatik."),
      h("div", { className: "row" }, h("button", { type: "button", className: "btn", onClick: again }, "Làm lại"), done && h("button", { type: "button", className: "btn ghost", onClick: done }, "Xong"))), review);
    const { t, q, o } = Q[i];
    const choose = (x) => { if (pick !== null) return; setPick(x); setLog([...log, { t, q, p: x }]); if (x === q.a) setOk(ok + 1); mark(qk(t, q), x === q.a); };
    return h("div", { className: "gquiz" },
      h("p", { className: "muted" }, "Câu ", i + 1, "/", Q.length, done && " · " + t.de),
      h("p", { className: "gq" }, gap(q.q)),
      h("div", { className: "gopts" }, o.map((x) => h("button", { key: x, type: "button", lang: "de", disabled: pick !== null && x !== q.a && x !== pick,
        className: pick === null ? "" : x === q.a ? "right" : x === pick ? "false" : "", onClick: () => choose(x) }, x))),
      pick !== null && h("div", { className: "verdict " + (pick === q.a ? "yes" : "no"), role: "status" }, h("b", null, pick === q.a ? "Đúng" : "Chưa đúng"), h("span", null, q.y)),
      pick !== null && h(Trans, { de: q.d, vi: q.v }),
      pick !== null && h(Ask, { key: i, ok: pick === q.a, about: () => `Bài ngữ pháp: ${t.de} (${t.vi}), trình độ ${t.lv.join(", ")}.\nQuy tắc trong app: ${plain(t.core)}\nCâu hỏi: ${q.q}\nCác lựa chọn: ${o.join(" | ")}\nĐáp án đúng: ${q.a}\nNgười học chọn: ${pick}\nCâu đầy đủ: ${q.d}\nNghĩa: ${q.v}\nGiải thích trong app: ${q.y}` }),
      pick !== null && h("button", { type: "button", className: "btn", onClick: () => { setPick(null); setI(i + 1); } }, i + 1 < Q.length ? "Câu tiếp" : "Xem kết quả"));
  }

  const Table = ({ tab }) => h("div", { className: "scroll" }, h("table", { className: tab[0].length > 4 ? "wide" : "", style: tab[0].length > 4 ? { minWidth: tab[0].length * 84 } : null },
    h("thead", null, h("tr", null, tab[0].map((c, i) => h("th", { key: i }, text(c))))),
    h("tbody", null, tab.slice(1).map((r, i) => h("tr", { key: i }, r.map((c, j) => h("td", { key: j }, text(c))))))));

  function Topic({ t, go }) {
    useStore();
    const [run, setRun] = useState(0), items = useMemo(() => t.q.map((q) => ({ t, q })), [t, run]);
    const L = D().topics, at = L.indexOf(t), cat = D().cats.find((c) => c.id === t.c);
    const refs = t.src.map((n) => D().lessons[n - 1]), is = learned(t);
    return h("section", { className: "page gtopic" },
      h("div", { className: "gbar" }, h("button", { type: "button", className: "link", onClick: () => go("grammatik") }, "← Tất cả chủ điểm"), h(Star, { id: "g:" + t.id })),
      h("p", { className: "muted" }, cat.vi, " · ", t.lv.join(", ")),
      h("h1", { lang: "de" }, t.de), h("p", { className: "lead" }, t.vi),
      h("p", { className: "core" }, text(t.core)),
      t.sec.map((s, i) => h(React.Fragment, { key: i },
        h("h2", null, s.t, t.lv.length > 1 && h("span", { className: "lv" }, s.lv)),
        s.b.map((b, j) => b.tab ? h(Table, { key: j, tab: b.tab }) : h("p", { key: j, className: "li" }, text(b.p))))),
      h("h2", null, "Ví dụ"),
      t.ex.map(([de, vi]) => h("div", { className: "ex", key: de }, h(Say, { t: de, label: "câu ví dụ" }), h("div", null, h("p", { lang: "de" }, de), h("p", { className: "vi" }, vi)))),
      h("h2", null, "Lỗi hay gặp"),
      h("ul", { className: "wrong" }, t.err.map(([a, b, c]) => h("li", { key: a }, h("p", { lang: "de" }, h("s", null, a)), h("p", { lang: "de" }, h("b", null, b)), h("small", null, c)))),
      h("h2", null, "Tự kiểm tra"),
      h(Quiz, { key: run, items, again: () => setRun(run + 1), onEnd: (r) => ui.award && ui.award("g:" + t.id, r) }),
      h("div", { className: "row" }, h("button", { type: "button", className: "btn" + (is ? " ghost" : ""), "aria-pressed": is, onClick: () => mark("gl:" + t.id, !is) }, is ? "✓ Đã học (bấm để bỏ)" : "Đánh dấu đã học"),
        at < L.length - 1 && h("button", { type: "button", className: "btn ghost", onClick: () => { location.hash = "grammatik/" + L[at + 1].id; } }, "Tiếp: ", L[at + 1].de)),
      t.decks && h(React.Fragment, null, h("h2", null, "Luyện bằng thẻ"),
        h("div", { className: "row" }, t.decks.map((d) => APP.E.DECKS.find((x) => x.id === d)).map((d) => h("button", { key: d.id, type: "button", className: "btn ghost", onClick: () => go("karten", d.id) }, d.de)))),
      h("h2", null, "Chủ điểm liên quan"),
      h("div", { className: "chips" }, t.rel.map(byId).map((r) => h("button", { key: r.id, type: "button", className: "chip", lang: "de", onClick: () => { location.hash = "grammatik/" + r.id; } }, r.de))),
      h("p", { className: "src" }, "Dựa trên: Ngữ pháp tiếng Đức A1–B2, deutsch.vn, ", refs.map((r) => `Bài ${r.n} (trang ${r.p})`).join(", "), ". Phần tóm tắt, ví dụ và câu hỏi do ứng dụng biên soạn mới."));
  }

  function Home({ go }) {
    useStore();
    const [tab, setTab] = useState(view.tab), [q, setQ] = useState(view.q), [lv, setLv] = useState(view.lv), [st, setSt] = useState(view.st), [quiz, setQuiz] = useState(null);
    Object.assign(view, { tab, q, lv, st });
    useEffect(() => { window.scrollTo(0, view.y); view.y = 0; }, []);
    const { topics, cats, lessons } = D(), bad = wrongs(topics), nl = topics.filter(learned).length;
    const okSt = (t) => !st.length || st.some((s) => s === "new" ? !learned(t) : s === "done" ? learned(t) : s === "fav" ? on("g:" + t.id) : wrongs([t]).length > 0);
    const L = (q.trim() ? find(q) : topics).filter((t) => okSt(t) && (!lv.length || lv.some((l) => t.lv.includes(l))));
    const test = (items) => { if (items.length) { setQuiz({ k: Date.now(), items: shuffle(items).slice(0, 10) }); window.scrollTo(0, 0); } };
    if (quiz) return h("section", { className: "page gtopic" }, h("div", { className: "gbar" }, h("button", { type: "button", className: "link", onClick: () => setQuiz(null) }, "← Grammatik")), h("h1", null, "Kiểm tra ngữ pháp"),
      h(Quiz, { key: quiz.k, items: quiz.items, done: () => setQuiz(null), again: () => setQuiz({ k: Date.now(), items: shuffle(quiz.items) }) }));
    const group = (id, title, sub, T) => T.length > 0 && h("section", { key: id, className: "ggroup" }, h("header", null, h("h2", null, title, sub && h("small", null, sub)), h("span", { className: "muted" }, T.filter(learned).length, "/", T.length)), h("ul", null, T.map((t) => h(Row, { key: t.id, t }))));
    const groups = q.trim() ? group("q", "Kết quả", null, L)
      : tab === "thema" ? cats.map((c) => group(c.id, c.vi, c.de, L.filter((t) => t.c === c.id)))
      : tab === "niveau" ? LEVELS.filter((l) => !lv.length || lv.includes(l)).map((l) => group(l, l, null, L.filter((t) => t.lv.includes(l))))
      : tab === "kern" ? cats.map((c) => { const T = L.filter((t) => t.c === c.id); return T.length > 0 && h("section", { key: c.id, className: "ggroup" }, h("header", null, h("h2", null, c.vi, h("small", null, c.de))), h("dl", { className: "kern" }, T.map((t) => h("div", { key: t.id }, h("dt", null, h("button", { type: "button", className: "link", lang: "de", onClick: () => open(t.id) }, t.de)), h("dd", null, text(t.core)))))); })
      : LEVELS.filter((l) => !lv.length || lv.includes(l)).map((l) => h("section", { key: l, className: "ggroup" }, h("header", null, h("h2", null, l)), h("ul", null, lessons.filter((x) => x.lv === l && x.to.some((id) => L.includes(byId(id)))).map((x) => h("li", { key: x.n, className: "gles" }, h("span", null, h("b", { lang: "de" }, x.n, ". ", x.t), h("small", null, "trang ", x.p)), h("span", null, x.to.map(byId).map((t) => h("button", { key: t.id, type: "button", className: "link", lang: "de", onClick: () => open(t.id) }, t.de))))))));
    return h("section", { className: "page" }, h("h1", null, "Grammatik"),
      h("p", { className: "lead" }, `Ngữ pháp A1–B2 gom thành ${topics.length} chủ điểm. Mỗi chủ điểm có quy tắc, bảng, ví dụ, lỗi hay gặp và câu tự kiểm tra.`),
      h("div", { className: "gprog" }, h("span", null, "Đã học ", h("b", null, nl, "/", topics.length)), h(Bar, { a: nl, b: nl, n: topics.length })),
      h("div", { className: "row" }, h("button", { type: "button", className: "btn", disabled: !L.length, onClick: () => test(L.flatMap((t) => t.q.map((x) => ({ t, q: x })))) }, "Kiểm tra 10 câu"),
        bad.length > 0 && h("button", { type: "button", className: "btn ghost", onClick: () => test(bad) }, "Ôn câu sai (", bad.length, ")")),
      h("div", { className: "sbox" }, h("input", { id: "suche-g", type: "search", placeholder: "Tìm: Dativ, bị động, weil…", "aria-label": "Tìm trong ngữ pháp", value: q, onChange: (e) => setQ(e.target.value) })),
      h("details", { className: "fwrap" }, h("summary", null, "Bộ lọc", lv.length + st.length ? ` (${lv.length + st.length})` : ""),
      h("div", { className: "fg" }, h("label", null, "Trình độ"), h(Chips, { opts: LEVELS.map((l) => [l, l]), val: lv, set: setLv })),
      h("div", { className: "fg" }, h("label", null, "Trạng thái"), h(Chips, { opts: [["new", "Chưa học"], ["done", "Đã học"], ["fav", "Đã đánh dấu"], ["bad", "Có câu sai"]], val: st, set: setSt }))),
      !q.trim() && h("div", { className: "tabs", role: "tablist" }, [["thema", "Theo chủ đề"], ["niveau", "Theo trình độ"], ["kern", "Tra nhanh"], ["buch", "Theo bài sách"]].map(([k, l]) => h("button", { key: k, role: "tab", type: "button", "aria-selected": tab === k, onClick: () => setTab(k) }, l))),
      L.length ? groups : h("p", { className: "muted" }, "Không có chủ điểm nào khớp. Hãy bỏ bớt bộ lọc hoặc tìm bằng từ khác."),
      h("p", { className: "src" }, "Dựa trên cấu trúc 64 bài của sách „Ngữ pháp tiếng Đức A1–B2“ (deutsch.vn). Nội dung được tóm tắt lại bằng lời riêng, ví dụ và câu hỏi được soạn mới."));
  }

  const Page = ({ go, focus }) => { const t = focus && byId(focus); return t ? h(Topic, { key: t.id, t, go }) : h(Home, { go }); };
  Page.Quiz = Quiz;
  Page.Trans = Trans;
  Page.Review = Review;
  Page.progress = () => [D().topics.filter(learned).length, D().topics.length];
  return Page;
};
