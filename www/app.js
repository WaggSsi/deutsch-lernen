(function() {
  "use strict";
  const { useState, useEffect, useMemo, useRef, useCallback, useSyncExternalStore } = React;
  const { F, ERR, MODES: M8, KN, KS, GN, LV, DTN, NOCHOICE, NOTYPE, SRS, fold, uniq } = Eng;
  const MIX = { id: "mix", de: "Gemischt", vi: "Trộn mọi dạng", fac: null, style: "flip" }, MODES = [...M8, MIX];
  const TODAY = (d = /* @__PURE__ */ new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const fmt = (n) => n.toLocaleString("vi-VN");
  const pct = (a, b) => b ? Math.round(100 * a / b) : 0;
  const mins = (ms) => {
    const m = Math.round(ms / 6e4);
    return m < 60 ? m + " phút" : Math.floor(m / 60) + " giờ " + m % 60 + " phút";
  };
  const DEF = { newPerDay: 20, levels: ["A1", "A2", "B1", "–"], size: 20, theme: "auto", rate: 1, voice: "auto", autoSpeak: false, order: "mix", style: "auto" };
  const SH = 16, KEY = "dlsf.v1";
  const shard = (id) => {
    let h2 = 0;
    for (const c of id) h2 = h2 * 31 + c.charCodeAt(0) >>> 0;
    return h2 % SH;
  };
  const store = {
    P: {},
    fav: {},
    logs: {},
    set: { ...DEF },
    setT: 0,
    plan: null,
    planT: 0,
    ep: 1,
    dev: "x",
    uid: null,
    ver: 0,
    cloud: "wait",
    local: false,
    saved: 0,
    err: null,
    subs: /* @__PURE__ */ new Set(),
    dirty: /* @__PURE__ */ new Set(),
    db: null,
    ready: false,
    remote: {},
    emit() {
      this.ver++;
      this.subs.forEach((f) => f());
    },
    boot() {
      try {
        const t = KEY + ".t";
        localStorage.setItem(t, "1");
        localStorage.removeItem(t);
        this.local = true;
        let d = localStorage.getItem(KEY + ".dev");
        if (!d) {
          d = Math.random().toString(36).slice(2, 8);
          localStorage.setItem(KEY + ".dev", d);
        }
        this.dev = d;
        const j = JSON.parse(localStorage.getItem(KEY) || "null");
        if (j) this.load(j);
      } catch (e) {
        this.local = this.local && false;
      }
      this.logs[this.dev] = this.logs[this.dev] || {};
      this.connect();
    },
    load(j) {
      this.P = j.P || {};
      this.fav = j.fav || {};
      this.logs = j.logs || {};
      this.set = { ...DEF, ...j.set || {} };
      this.setT = j.setT || 0;
      this.plan = j.plan || null;
      this.planT = j.planT || 0;
      this.ep = j.ep || 1;
      this.uid = j.uid || null;
    },
    /* đồng bộ qua Firebase: gọi lại mỗi khi đăng nhập hoặc đăng xuất */
    follow(S) {
      S.onUser((user) => {
        if (this.stop) this.stop();
        this.stop = null;
        this.ready = false;
        this.db = null;
        this.mail = user ? user.email : null;
        this.cloud = user ? "wait" : "none";
        this.err = null;
        if (user) {
          if (this.uid && this.uid !== user.uid) {
            try {
              localStorage.setItem(KEY + ".bk-auto", JSON.stringify({ ts: Date.now(), s: JSON.stringify(this.dump()) }));
            } catch (e) {
            }
          }
          this.owner(user.uid);
          this.db = S.db;
          this.base = S.path(user.uid);
          this.stop = this.db.collection(this.base).onSnapshot((s) => {
            this.merge(s);
            if (this.ready) {
              this.cloud = "ok";
              this.err = null;
              if (!this.dirty.size) this.saved = Date.now();
            }
            this.emit();
          }, (e) => {
            this.err = e && e.code;
            this.cloud = this.err === "unavailable" ? "retry" : "none";
            this.emit();
          });
        }
        this.emit();
      });
    },
    owner(id) {
      if (this.uid && this.uid !== id) {
        this.P = {};
        this.fav = {};
        this.logs = { [this.dev]: {} };
        this.set = { ...DEF };
        this.setT = 0;
        this.plan = null;
        this.planT = 0;
        this.ep = 1;
      }
      this.uid = id;
    },
    async connect() {
      if (window.SYNC) return this.follow(window.SYNC);
      const C = window.claude;
      if (!C || !C.use) {
        this.cloud = "none";
        this.emit();
        return;
      }
      const slow = setTimeout(() => {
        if (this.cloud === "wait") {
          this.cloud = "slow";
          this.emit();
        }
      }, 1e4);
      try {
        const [db, user] = await Promise.all([C.use("db"), C.use("user")]);
        const id = user && await user.id();
        if (!db || !id) {
          this.cloud = "none";
          this.emit();
          return;
        }
        this.owner(id);
        this.db = db;
        this.base = "data/users/" + id;
        db.collection(this.base).onSnapshot((s) => {
          clearTimeout(slow);
          this.merge(s);
        }, (e) => {
          this.cloud = "none";
          this.err = e && e.code;
          this.emit();
        });
      } catch (e) {
        this.cloud = "none";
        this.err = String(e && (e.code || e.message));
        this.emit();
      }
    },
    merge(s) {
      const docs = {};
      s.docs.forEach((d) => {
        docs[d.id] = d.data();
      });
      const fin = !s.metadata.fromCache;
      const top = Math.max(this.ep, ...Object.entries(docs).filter(([k]) => !k.startsWith("bk")).map(([, d]) => d.ep || 1));
      if (top > this.ep) {
        this.ep = top;
        this.P = {};
        this.fav = {};
        this.logs = { [this.dev]: {} };
        this.plan = null;
        this.planT = 0;
      }
      const seen = {};
      for (const [k, d] of Object.entries(docs)) {
        if ((d.ep || 1) !== this.ep) continue;
        if (/^p\d+$/.test(k)) for (const [id, r] of Object.entries(d.c || {})) {
          seen[id] = r.t;
          const l = this.P[id];
          if (!l || (r.t || 0) > (l.t || 0)) this.P[id] = { ...r, e: r.e && { ...r.e } };
        }
        else if (k === "fav") for (const [id, t] of Object.entries(d.u || {})) {
          const l = this.fav[id];
          if (l === void 0 || Math.abs(t) > Math.abs(l)) this.fav[id] = t;
        }
        else if (k === "set") {
          if ((d.t || 0) > this.setT) {
            this.set = { ...DEF, ...d.v };
            this.setT = d.t;
          }
        } else if (k === "plan") {
          if ((d.t || 0) > this.planT) {
            this.plan = d.v || null;
            this.planT = d.t;
          }
        } else if (k.startsWith("log-")) {
          const dv = k.slice(4), cur = this.logs[dv] = this.logs[dv] || {};
          for (const [day, x] of Object.entries(d.days || {})) if (!cur[day] || x.n > cur[day].n) cur[day] = { ...x };
        }
      }
      this.bk = Object.fromEntries(Object.entries(docs).filter(([k]) => k.startsWith("bk")));
      if (fin && !this.ready) {
        this.ready = true;
        this.cloud = "ok";
        for (const [id, r] of Object.entries(this.P)) if (seen[id] === void 0 || seen[id] < r.t) this.dirty.add("p" + shard(id));
        const own = docs["log-" + this.dev];
        if (Object.entries(this.logs[this.dev] || {}).some(([k, x]) => !own || !own.days || !own.days[k] || own.days[k].n < x.n)) this.dirty.add("log");
        const rf = docs.fav && docs.fav.u || {};
        if (Object.entries(this.fav).some(([k, t]) => Math.abs(rf[k] || 0) < Math.abs(t))) this.dirty.add("fav");
        if (this.setT && (!docs.set || docs.set.t < this.setT)) this.dirty.add("set");
        if (this.planT && (!docs.plan || (docs.plan.ep || 1) !== this.ep || docs.plan.t < this.planT)) this.dirty.add("plan");
        if (this.dirty.size) this.later();
      }
      this.saveLocal();
      this.emit();
    },
    body(k) {
      if (k === "plan") return { ep: this.ep, v: this.plan, t: this.planT };
      if (k[0] === "p") {
        const n = +k.slice(1), c = {};
        for (const [id, r] of Object.entries(this.P)) if (shard(id) === n) c[id] = r;
        return { ep: this.ep, c };
      }
      if (k === "fav") return { ep: this.ep, u: this.fav };
      if (k === "set") return { ep: this.ep, v: this.set, t: this.setT };
      return { ep: this.ep, days: this.logs[this.dev] || {} };
    },
    later(ms = 1200) {
      clearTimeout(this.tm);
      this.tm = setTimeout(() => this.flush(), ms);
    },
    async flush() {
      if (!this.ready || this.busy) return;
      this.busy = true;
      try {
        while (this.dirty.size) {
          const k = [...this.dirty][0];
          this.dirty.delete(k);
          try {
            await this.db.doc(this.base + "/" + (k === "log" ? "log-" + this.dev : k)).set(JSON.parse(JSON.stringify(this.body(k))));
            this.saved = Date.now();
            this.cloud = "ok";
            this.err = null;
          } catch (e) {
            this.dirty.add(k);
            this.err = e && e.code;
            if (["unavailable", "resource_exhausted"].includes(this.err)) {
              this.cloud = "retry";
              this.later(6e3 + Math.random() * 4e3);
            } else {
              this.cloud = "none";
              this.ready = false;
            }
            break;
          }
        }
      } finally {
        this.busy = false;
        this.emit();
      }
    },
    saveLocal() {
      clearTimeout(this.lt);
      this.lt = setTimeout(() => this.localNow(), 250);
    },
    localNow() {
      if (!this.local) return;
      try {
        localStorage.setItem(KEY, JSON.stringify({ P: this.P, fav: this.fav, logs: this.logs, set: this.set, setT: this.setT, plan: this.plan, planT: this.planT, ep: this.ep, uid: this.uid }));
      } catch (e) {
        this.local = false;
      }
    },
    touch(...k) {
      k.forEach((x) => this.dirty.add(x));
      this.saveLocal();
      if (this.ready) this.later();
      this.emit();
    },
    day() {
      const L = this.logs[this.dev] = this.logs[this.dev] || {}, t = TODAY();
      return L[t] = L[t] || { n: 0, c: 0, nu: 0, ms: 0 };
    },
    days() {
      const o = {};
      Object.values(this.logs).forEach((L) => Object.entries(L).forEach(([d, x]) => {
        const y = o[d] = o[d] || { n: 0, c: 0, nu: 0, ms: 0 };
        for (const k in y) y[k] += x[k] || 0;
      }));
      return o;
    },
    record(card, g, opt = {}) {
      const now = Date.now(), r0 = this.P[card.id], isNewUnit = !APP.E.facets(card.u).some((f) => this.P[card.u.id + ":" + f]);
      let r;
      if (opt.exam && g > 1) {
        r = { ...SRS.fresh(), ...r0, t: now };
        r.n++;
        r.c++;
        if (!r0) {
          r.s = "l";
          r.d = now;
        }
      } else r = SRS.grade(r0, g, now);
      if (g === 1) {
        r.e = { ...r.e || {} };
        const k = opt.err || F[card.f].err;
        r.e[k] = (r.e[k] || 0) + 1;
      }
      r.f = g === 1 ? 0 : 1;
      this.P[card.id] = r;
      const d = this.day();
      d.n++;
      if (g > 1) d.c++;
      if (isNewUnit) d.nu++;
      d.ms += Math.min(6e4, Math.max(0, opt.ms || 0));
      this.touch("p" + shard(card.id), "log");
      return r;
    },
    star(id) {
      const on = this.fav[id] > 0;
      this.fav[id] = on ? -Date.now() : Date.now();
      this.touch("fav");
    },
    setting(v) {
      this.set = { ...this.set, ...v };
      this.setT = Date.now();
      this.touch("set");
    },
    dump() {
      return { app: "DEUTSCH LERNEN", format: 1, exported: (/* @__PURE__ */ new Date()).toISOString(), progress: this.P, favorites: this.fav, logs: this.logs, settings: this.set, plan: this.plan };
    },
    restore(j, replace) {
      if (!j || typeof j.progress !== "object") throw new Error("Tệp không đúng định dạng tiến độ của ứng dụng.");
      const good = {};
      let skip = 0;
      for (const [id, r] of Object.entries(j.progress)) {
        if (r && typeof r.n === "number" && "nlrx".includes(r.s)) good[id] = r;
        else skip++;
      }
      if (replace) {
        this.ep++;
        this.P = good;
        this.fav = { ...j.favorites || {} };
        const days = {};
        Object.values(j.logs || {}).forEach((L) => Object.entries(L).forEach(([d, x]) => {
          const y = days[d] = days[d] || { n: 0, c: 0, nu: 0, ms: 0 };
          for (const k in y) y[k] += x[k] || 0;
        }));
        this.logs = { [this.dev]: days };
        this.plan = j.plan || null;
        this.planT = Date.now();
        if (j.settings) {
          this.set = { ...DEF, ...j.settings };
          this.setT = Date.now();
        }
      } else {
        for (const [id, r] of Object.entries(good)) if (!this.P[id] || r.t > this.P[id].t) this.P[id] = r;
        for (const [id, t] of Object.entries(j.favorites || {})) if (Math.abs(t) > Math.abs(this.fav[id] || 0)) this.fav[id] = t;
        if (j.plan && !this.plan) {
          this.plan = j.plan;
          this.planT = Date.now();
        }
        for (const [dv, L] of Object.entries(j.logs || {})) {
          const cur = this.logs[dv] = this.logs[dv] || {};
          for (const [d, x] of Object.entries(L)) if (!cur[d] || x.n > cur[d].n) cur[d] = x;
        }
      }
      this.touch(...Array.from({ length: SH }, (_, i) => "p" + i), "fav", "set", "plan", "log");
      return { n: Object.keys(good).length, skip };
    },
    /* điểm sao lưu trong vùng riêng của người dùng */
    async backup(slot) {
      const s = JSON.stringify(this.dump()), ts = Date.now();
      if (this.ready && !window.SYNC) {
        const N = 1e5, parts = [];
        for (let i = 0; i < s.length; i += N) parts.push(s.slice(i, i + N));
        for (let i = 0; i < parts.length; i++) await this.db.doc(`${this.base}/bk-${slot}-${i}`).set({ i, n: parts.length, ts, s: parts[i] });
        return ts;
      }
      if (this.local) {
        localStorage.setItem(KEY + ".bk-" + slot, JSON.stringify({ ts, s }));
        return ts;
      }
      throw new Error("Không có nơi lưu bền vững. Hãy dùng „Export Progress JSON“.");
    },
    getBackup(slot) {
      const a = this.bk && this.bk[`bk-${slot}-0`];
      if (a) {
        let s = "";
        for (let i = 0; i < a.n; i++) {
          const p = this.bk[`bk-${slot}-${i}`];
          if (!p || p.ts !== a.ts) return null;
          s += p.s;
        }
        return { ts: a.ts, data: JSON.parse(s) };
      }
      if (this.local) try {
        const j = JSON.parse(localStorage.getItem(KEY + ".bk-" + slot));
        if (j) return { ts: j.ts, data: JSON.parse(j.s) };
      } catch (e) {
      }
      return null;
    }
  };
  const useStore = () => useSyncExternalStore((f) => {
    store.subs.add(f);
    return () => store.subs.delete(f);
  }, () => store.ver);
  const voice = {
    web: null,
    cl: null,
    checked: false,
    subs: /* @__PURE__ */ new Set(),
    emit() {
      this.subs.forEach((f) => f());
    },
    boot() {
      const sy = window.speechSynthesis;
      const look = () => {
        try {
          const v = sy.getVoices().filter((x) => /^de([-_]|$)/i.test(x.lang));
          if (v.length) {
            this.web = v.find((x) => /de[-_]DE/i.test(x.lang)) || v[0];
            this.checked = true;
            this.emit();
          }
        } catch (e) {
        }
      };
      if (sy) {
        look();
        try {
          sy.addEventListener("voiceschanged", look);
        } catch (e) {
          sy.onvoiceschanged = look;
        }
      }
      setTimeout(() => {
        look();
        this.checked = true;
        this.emit();
      }, 2500);
      if (window.claude && window.claude.use) window.claude.use("tts").then((t) => {
        this.cl = t;
        this.emit();
      }).catch(() => {
      });
    },
    kind() {
      const p = store.set.voice;
      if (p === "web") return this.web ? "web" : null;
      if (p === "claude") return this.cl ? "claude" : null;
      return this.web ? "web" : this.cl ? "claude" : null;
    },
    say(t) {
      if (!t) return;
      const k = this.kind(), rate = store.set.rate;
      const cl = () => {
        if (this.cl) this.cl.speak(t, { language: "de", rate }).catch((e) => {
          if (e && e.code === "not_granted") {
            this.cl = null;
            this.emit();
          }
        });
      };
      if (k === "web") {
        const u = new SpeechSynthesisUtterance(t);
        u.lang = "de-DE";
        u.voice = this.web;
        u.rate = rate;
        u.onerror = (e) => {
          if (!["interrupted", "canceled"].includes(e.error)) {
            this.web = null;
            this.emit();
            cl();
          }
        };
        speechSynthesis.cancel();
        speechSynthesis.speak(u);
      } else if (k === "claude") cl();
    }
  };
  const useVoice = () => {
    const [, s] = useState(0);
    useEffect(() => {
      const f = () => s((x) => x + 1);
      voice.subs.add(f);
      return () => voice.subs.delete(f);
    }, []);
    return voice.kind();
  };
  const APP = { E: null, G: null, L: null };
  const Ic = ({ n }) => /* @__PURE__ */ React.createElement("svg", { viewBox: "0 0 24 24", width: "20", height: "20", fill: "none", stroke: "currentColor", strokeWidth: "1.9", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, { dash: /* @__PURE__ */ React.createElement("path", { d: "M4 13h6V4H4zM14 20h6v-9h-6zM4 20h6v-3H4zM14 7h6V4h-6z" }), cards: /* @__PURE__ */ React.createElement("path", { d: "M4 8h12v12H4zM8 8V4h12v12h-4" }), plan: /* @__PURE__ */ React.createElement("path", { d: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M9 15l2 2 4-4" }), gram: /* @__PURE__ */ React.createElement("path", { d: "M4 5h16M4 10h10M4 15h16M4 20h7" }), learn: /* @__PURE__ */ React.createElement("path", { d: "M5 4l14 8-14 8z" }), rep: /* @__PURE__ */ React.createElement("path", { d: "M4 12a8 8 0 0 1 14-5l2 2M20 4v5h-5M20 12a8 8 0 0 1-14 5l-2-2M4 20v-5h5" }), exam: /* @__PURE__ */ React.createElement("path", { d: "M6 3h12v18H6zM9 8h6M9 12h6M9 16h3" }), err: /* @__PURE__ */ React.createElement("path", { d: "M12 4l9 16H3zM12 10v4M12 17v.1" }), book: /* @__PURE__ */ React.createElement("path", { d: "M4 5a2 2 0 0 1 2-2h14v16H6a2 2 0 0 0-2 2zM4 19V5" }), set: /* @__PURE__ */ React.createElement("path", { d: "M4 7h10M18 7h2M4 17h2M10 17h10M14 4v6M6 14v6" }), say: /* @__PURE__ */ React.createElement("path", { d: "M4 9v6h4l5 4V5L8 9zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" }), star: /* @__PURE__ */ React.createElement("path", { d: "M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.500 9.700l5.900-.8z" }), left: /* @__PURE__ */ React.createElement("path", { d: "M15 5l-7 7 7 7" }), right: /* @__PURE__ */ React.createElement("path", { d: "M9 5l7 7-7 7" }) }[n]);
  const Say = ({ t, label }) => {
    const k = useVoice();
    return /* @__PURE__ */ React.createElement("button", { className: "ic", type: "button", disabled: !k || !t, title: k ? "Phát âm" + (label ? " " + label : "") : "Thiết bị này không có giọng đọc tiếng Đức", "aria-label": "Phát âm " + (label || t || ""), onClick: (e) => {
      e.stopPropagation();
      voice.say(Eng.speakText(t));
    } }, /* @__PURE__ */ React.createElement(Ic, { n: "say" }));
  };
  const Star = ({ id }) => {
    useStore();
    const on = store.fav[id] > 0;
    return /* @__PURE__ */ React.createElement("button", { type: "button", className: "ic star" + (on ? " on" : ""), "aria-pressed": on, "aria-label": "Yêu thích", title: "Yêu thích (F)", onClick: (e) => {
      e.stopPropagation();
      store.star(id);
    } }, /* @__PURE__ */ React.createElement(Ic, { n: "star" }));
  };
  const Kas = ({ k, t }) => k ? /* @__PURE__ */ React.createElement("span", { className: "kas k" + k }, t ? /* @__PURE__ */ React.createElement("small", null, t) : null, KN[k]) : null;
  const Lv = ({ u }) => u.lvl ? /* @__PURE__ */ React.createElement("span", { className: "lv", title: u.inh ? "Suy ra từ cấu trúc có giới từ của cùng động từ ở Phần 3" : u.est ? "Cấp độ tham khảo" : "Cấp độ ghi trong tài liệu" }, u.lvl, u.est ? "*" : "", u.inh ? " (Phần 3)" : "") : null;
  const Art = ({ u }) => /* @__PURE__ */ React.createElement("span", { className: "art " + u.art }, u.art);
  const Bar = ({ a, b, n }) => /* @__PURE__ */ React.createElement("span", { className: "bar", role: "img", "aria-label": `${pct(a, n)}% đã học, ${pct(b, n)}% đã thuộc` }, /* @__PURE__ */ React.createElement("i", { style: { width: pct(a, n) + "%" } }), /* @__PURE__ */ React.createElement("b", { style: { width: pct(b, n) + "%" } }));
  const Chips = ({ opts, val, set, multi = true }) => /* @__PURE__ */ React.createElement("div", { className: "chips" }, opts.map(([v, l, t]) => {
    const on = multi ? val.includes(v) : val === v;
    return /* @__PURE__ */ React.createElement("button", { key: v, type: "button", title: t, className: "chip" + (on ? " on" : ""), "aria-pressed": on, onClick: () => set(multi ? on ? val.filter((x) => x !== v) : [...val, v] : v) }, l);
  }));
  const Modal = ({ title, close, children }) => {
    const r = useRef();
    useEffect(() => {
      const p = document.activeElement;
      r.current.focus();
      const k = (e) => {
        if (e.key === "Escape") close();
      };
      document.addEventListener("keydown", k);
      return () => {
        document.removeEventListener("keydown", k);
        if (p && p.focus) p.focus();
      };
    }, []);
    return /* @__PURE__ */ React.createElement("div", { className: "ov", onMouseDown: (e) => {
      if (e.target === e.currentTarget) close();
    } }, /* @__PURE__ */ React.createElement("div", { className: "modal", role: "dialog", "aria-modal": "true", "aria-label": title, tabIndex: -1, ref: r }, /* @__PURE__ */ React.createElement("header", null, /* @__PURE__ */ React.createElement("h2", null, title), /* @__PURE__ */ React.createElement("button", { type: "button", className: "ic", onClick: close, "aria-label": "Đóng" }, "✕")), children));
  };
  const hi = (s, w) => {
    if (!w || !s) return s;
    const m = s.match(new RegExp("(?<![\\wäöüß])" + w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?![\\wäöüß])"));
    return m ? /* @__PURE__ */ React.createElement(React.Fragment, null, s.slice(0, m.index), /* @__PURE__ */ React.createElement("mark", null, w), s.slice(m.index + w.length)) : s;
  };
  const rich = (s) => s.split(/(\*\*.+?\*\*)/).map((x, i) => x.startsWith("**") ? /* @__PURE__ */ React.createElement("b", { key: i }, x.slice(2, -2)) : x);
  const unitState = (u) => {
    const L = APP.E.facets(u).map((f) => store.P[u.id + ":" + f]).filter((r) => r && r.n);
    if (!L.length) return "new";
    return L.every(SRS.known) ? "known" : "learning";
  };
  const isDue = (r, now = Date.now()) => r && r.s !== "n" && r.d <= now;
  const cardWeak = (r) => SRS.weak(r);
  const ST = { n: ["Neu", "Mới"], l: ["Lernen", "Đang học"], r: ["Wiederholen", "Ôn tập"], x: ["Neu lernen", "Học lại"] };
  const F0 = { q: "", decks: [], subs: [], lv: [], prep: [], kas: [], rk: [], ok: [], rt: [], sep: [], gen: [], dt: [], st: [], fac: [] };
  const PREPS = ["an", "auf", "aus", "bei", "durch", "für", "gegen", "in", "mit", "nach", "über", "um", "unter", "von", "vor", "zu", "wegen", "als"];
  const STL = [["seen", "Đã học"], ["new", "Chưa học"], ["known", "Đã thuộc"], ["weak", "Hay sai"], ["due", "Đến hạn"], ["fav", "Yêu thích"]];
  function unitPred(f) {
    const E = APP.E, T = [];
    const any = (L, t) => {
      if (L.length) T.push(t);
    };
    any(f.decks, (u) => f.decks.some((d) => E.DECKS.find((x) => x.id === d).ids.has(u.id)));
    if (f.subs.length) {
      const S = E.DECKS.flatMap((d) => d.subs).filter((s) => f.subs.includes(s.id));
      T.push((u) => S.some((s) => s.t(u)));
    }
    any(f.lv, (u) => f.lv.includes(u.lvl || "–"));
    any(f.prep, (u) => f.prep.includes(u.prep) || u.prep2 && u.prep2.split("/").some((p) => f.prep.includes(p)));
    any(f.kas, (u) => f.kas.includes(u.pc) || f.kas.includes(u.pc2) || f.kas.includes(u.ck));
    any(f.rk, (u) => f.rk.includes(u.rc));
    any(f.ok, (u) => f.ok.includes(u.oc));
    any(f.rt, (u) => f.rt.includes(u.rt));
    any(f.sep, (u) => !!u.verb && f.sep.includes(u.sep ? "y" : "n"));
    any(f.gen, (u) => f.gen.includes(u.plonly ? "pl" : u.art));
    any(f.dt, (u) => f.dt.includes(u.dt));
    if (f.q.trim()) T.push(E.find(f.q));
    return (u) => T.every((t) => t(u));
  }
  const cardStatus = (c, s, now) => {
    const r = store.P[c.id];
    switch (s) {
      case "seen":
        return unitState(c.u) !== "new";
      case "new":
        return unitState(c.u) === "new";
      case "known":
        return unitState(c.u) === "known";
      case "weak":
        return cardWeak(r);
      case "due":
        return isDue(r, now);
      case "fav":
        return store.fav[c.u.id] > 0;
    }
  };
  const filterCards = (f, fac) => {
    const p = unitPred(f), now = Date.now(), ok = /* @__PURE__ */ new Map();
    return APP.E.cards.filter((c) => {
      if (fac && !fac(c)) return false;
      if (f.fac.length && !f.fac.includes(c.f)) return false;
      let v = ok.get(c.u.id);
      if (v === void 0) {
        v = p(c.u);
        ok.set(c.u.id, v);
      }
      return v && (!f.st.length || f.st.some((s) => cardStatus(c, s, now)));
    });
  };
  const active = (f) => Object.entries(f).reduce((n, [k, v]) => n + (k === "q" ? v.trim() ? 1 : 0 : v.length), 0);
  function Filters({ f, set, fac, openDecks }) {
    const E = APP.E, S = (k) => (v) => set({ ...f, [k]: v });
    const subs = E.DECKS.filter((d) => f.decks.includes(d.id));
    const G = ({ t, v, k, o }) => /* @__PURE__ */ React.createElement("div", { className: "fg" }, /* @__PURE__ */ React.createElement("label", null, t), /* @__PURE__ */ React.createElement(Chips, { opts: o, val: v, set: S(k) }));
    return /* @__PURE__ */ React.createElement("div", { className: "filters" }, openDecks !== false && G({ t: "Deck", v: f.decks, k: "decks", o: E.DECKS.map((d) => [d.id, d.id + " " + d.vi, d.de]) }), subs.length > 0 && subs.length < 4 && subs.map((d) => /* @__PURE__ */ React.createElement("div", { className: "fg", key: d.id }, /* @__PURE__ */ React.createElement("label", null, "Bộ nhỏ của Deck ", d.id), /* @__PURE__ */ React.createElement(Chips, { opts: d.subs.map((s) => [s.id, `${s.de} (${s.units.length})`, s.vi]), val: f.subs, set: S("subs") }))), G({ t: "Trình độ", v: f.lv, k: "lv", o: [...LV.map((l) => [l, l]), ["–", "Không ghi cấp độ", "Chia đuôi và một số danh từ, tính từ: tài liệu không ghi cấp độ"]] }), G({ t: "Trạng thái", v: f.st, k: "st", o: STL }), /* @__PURE__ */ React.createElement("details", null, /* @__PURE__ */ React.createElement("summary", null, "Lọc theo ngữ pháp"), G({ t: "Giới từ", v: f.prep, k: "prep", o: PREPS.map((p) => [p, p]) }), G({ t: "Cách sau giới từ hoặc của cụm tính từ", v: f.kas, k: "kas", o: ["A", "D", "G", "N"].map((k) => [k, KN[k]]) }), G({ t: "Cách của sich", v: f.rk, k: "rk", o: ["A", "D"].map((k) => [k, KN[k]]) }), G({ t: "Cách của tân ngữ (jmdn., jmdm., etw.)", v: f.ok, k: "ok", o: ["A", "D"].map((k) => [k, KN[k]]) }), G({ t: "Loại động từ phản thân", v: f.rt, k: "rt", o: [["E", "Echt"], ["R", "Reflexiv verwendet"]] }), G({ t: "Động từ tách", v: f.sep, k: "sep", o: [["y", "Trennbar"], ["n", "Không tách"]] }), G({ t: "Giống danh từ", v: f.gen, k: "gen", o: [["der", "der"], ["die", "die"], ["das", "das"], ["pl", "Nur Plural"]] }), G({ t: "Loại chia đuôi", v: f.dt, k: "dt", o: [["schwach", "Schwach"], ["gemischt", "Gemischt"], ["stark", "Stark"]] }), fac && G({ t: "Dạng câu hỏi", v: f.fac, k: "fac", o: fac.map((x) => [x, F[x].vi]) })), active(f) > 0 && /* @__PURE__ */ React.createElement("button", { type: "button", className: "link", onClick: () => set({ ...F0 }) }, "Bỏ ", active(f), " bộ lọc"));
  }
  const rank = (l) => l ? LV.indexOf(l) : 1;
  const seedSort = (id) => {
    let h2 = 7;
    const s = id + TODAY();
    for (const c of s) h2 = h2 * 33 + c.charCodeAt(0) >>> 0;
    h2 ^= h2 >>> 13;
    return Math.imul(h2, 2654435761) >>> 0;
  };
  function buildQueue(cards, { size = 20, newLeft: newLeft2 = 20, order = "mix", facOrder = null, ahead = false }) {
    const now = Date.now(), due = [], nu = [], rest = [];
    cards.forEach((c, i) => {
      const r = store.P[c.id];
      if (!r || r.s === "n") nu.push([c, i]);
      else if (r.d <= now) due.push([c, r]);
      else rest.push([c, r]);
    });
    const pr = (r) => (r.s === "x" ? 4 : r.s === "l" ? 3 : 0) + (cardWeak(r) ? 2 : 0) + Math.min(1, (now - r.d) / SRS.DAY / Math.max(1, r.i));
    due.sort((a, b) => pr(b[1]) - pr(a[1]));
    const q = due.slice(0, size).map((x) => x[0]);
    const fo = facOrder || Object.keys(F);
    nu.sort((a, b) => fo.indexOf(a[0].f) - fo.indexOf(b[0].f) || rank(a[0].u.lvl) - rank(b[0].u.lvl) || (order === "mix" ? seedSort(a[0].u.id) - seedSort(b[0].u.id) : a[1] - b[1]));
    let left = newLeft2;
    const intro = /* @__PURE__ */ new Set();
    for (const [c] of nu) {
      if (q.length >= size) break;
      const isNew = unitState(c.u) === "new" && !intro.has(c.u.id);
      if (isNew) {
        if (left <= 0) continue;
        left--;
        intro.add(c.u.id);
      } else if (intro.has(c.u.id) && q.some((x) => x.u.id === c.u.id)) continue;
      q.push(c);
    }
    if (ahead) {
      rest.sort((a, b) => a[1].d - b[1].d);
      for (const [c] of rest) {
        if (q.length >= size) break;
        q.push(c);
      }
    }
    return { q, due: due.length, fresh: nu.length, rest: rest.length };
  }
  const newLeft = () => Math.max(0, store.set.newPerDay - ((store.days()[TODAY()] || {}).nu || 0));
  const explain = (c) => {
    const u = c.u;
    switch (c.f) {
      case "s":
      case "gs":
        return u.rc === "D" ? u.oc === "A" ? `Câu đã có tân ngữ Akkusativ (etw.), nên đại từ phản thân đứng ở Dativ: ${u.struct || u.de}.` : "Cấu trúc này dùng sich ở Dativ." : "Không có tân ngữ Akkusativ nào khác, nên sich đứng ở Akkusativ. Đây là cách của đại từ, không phải cách sau giới từ.";
      case "k":
        return u.prep === "als" ? u.pc === "N" ? "Danh từ sau als cùng cách với chủ ngữ." : "Danh từ sau als cùng cách với sich (Akkusativ)." : u.rc ? `Cách sau ${u.prep} là ${KN[u.pc]}; còn sich ở ${KN[u.rc]}.` : `${u.prep} + ${KN[u.pc]} trong cấu trúc này.`;
      case "o":
        return u.person === "D" ? "Người được ghi là jmdm. (jemandem), tức là Dativ." : "Người được ghi là jmdn. (jemanden), tức là Akkusativ.";
      case "ga":
        return `${u.prep} + ${KN[u.pc]} trong cấu trúc này.`;
      case "gp":
        return `${APP.E.full(u)}${Eng.CON[u.hl.toLowerCase()] ? ` (${u.hl} = ${Eng.CON[u.hl.toLowerCase()]})` : ""}`;
      case "gv":
        return u.vg.length === 2 ? `Động từ tách: tiền tố „${u.vg[1]}“ đứng cuối câu.` : u.sep ? "Động từ tách, ở dạng này viết liền." : null;
      case "e":
        return [KN[u.ck], GN[u.g], u.dt ? DTN[u.dt] : u.note, "đuôi -" + u.hl].join(" · ");
      case "kd":
        return [KN[u.ck], GN[u.g], DTN[u.dt]].join(" · ");
      case "f":
        return `${u.de}: ${u.ans} (${KN[u.rc]})`;
    }
    return null;
  };
  const Src = ({ u }) => /* @__PURE__ */ React.createElement("p", { className: "src" }, "Mã ", u.id, " · Trang ", u.page || "–", u.stt && u.stt !== u.id && !/^V?\d+$/.test(u.stt) ? " · mục " + u.stt : "", u.src ? " · Nguồn " + u.src : "", u.srcex ? " · " + u.srcex : "", u.sup_ex ? " · ví dụ bổ sung, ngoài tài liệu" : "", u.nw ? " · nghĩa tiếng Việt do Claude dịch" : "");
  const Ex = ({ de, vi, w }) => /* @__PURE__ */ React.createElement("div", { className: "ex" }, /* @__PURE__ */ React.createElement(Say, { t: de.replace(/…/g, ""), label: "câu ví dụ" }), /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("p", { lang: "de" }, hi(de, w)), vi && /* @__PURE__ */ React.createElement("p", { className: "vi" }, vi)));
  const Struct = ({ u }) => u.kind === "verb" ? /* @__PURE__ */ React.createElement(React.Fragment, null, u.de, " ", /* @__PURE__ */ React.createElement("b", null, u.prep), u.prep !== "als" && /* @__PURE__ */ React.createElement(React.Fragment, null, " ", /* @__PURE__ */ React.createElement("span", { className: "in k" + u.pc }, "+ ", KS[u.pc]))) : u.kind === "noun" ? /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement(Art, { u }), " ", u.de) : u.kind === "combo" ? /* @__PURE__ */ React.createElement(React.Fragment, null, u.de, " ", /* @__PURE__ */ React.createElement("b", null, u.prep), " ", /* @__PURE__ */ React.createElement("span", { className: "in k" + u.pc }, "+ ", KS[u.pc]), " ", /* @__PURE__ */ React.createElement("b", null, u.prep2), " ", /* @__PURE__ */ React.createElement("span", { className: "in k" + u.pc2 }, "+ ", KS[u.pc2])) : u.kind === "contrast" ? u.struct : u.de || u.ex;
  function Rows({ refs, diff }) {
    return /* @__PURE__ */ React.createElement("div", { className: "cmp" }, refs.map((id, i) => {
      const z = APP.E.by[id];
      return /* @__PURE__ */ React.createElement("div", { key: i }, /* @__PURE__ */ React.createElement("p", { className: "h", lang: "de" }, z.kind === "refl" ? z.struct : /* @__PURE__ */ React.createElement(Struct, { u: z })), /* @__PURE__ */ React.createElement("p", null, z.vi), diff && /* @__PURE__ */ React.createElement("p", { className: "df" }, diff[i]), /* @__PURE__ */ React.createElement("p", { className: "vi", lang: "de" }, z.ex));
    }));
  }
  function Detail({ u, c }) {
    const E = APP.E, g = E.usesOf(u), r = u.rid && E.by[u.rid];
    if (u.kind === "multi") return /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement(Rows, { refs: u.refs }), /* @__PURE__ */ React.createElement(Src, { u }));
    if (u.kind === "group") return /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("p", { className: "tip" }, u.tip), /* @__PURE__ */ React.createElement(Rows, { refs: u.rows.map((x) => x.ref), diff: u.rows.map((x) => x.diff) }), /* @__PURE__ */ React.createElement(Src, { u }));
    const ex = c && explain(c);
    return /* @__PURE__ */ React.createElement(React.Fragment, null, u.vi && /* @__PURE__ */ React.createElement("p", { className: "mean" }, u.vi), u.kind === "noun" && /* @__PURE__ */ React.createElement("p", { className: "forms" }, /* @__PURE__ */ React.createElement("span", null, "Plural: ", /* @__PURE__ */ React.createElement("b", null, u.plural ? u.plonly || u.plural[0] === "(" ? u.plural : "die " + u.plural : "không có hoặc không dùng")), u.ndekl && /* @__PURE__ */ React.createElement("span", null, "N-Deklination: den ", u.plural), u.fem && React.createElement("span", null, "Nữ: ", React.createElement("b", null, "die ", u.fem))), u.pf && React.createElement("p", { className: "forms", lang: "de" }, ["Präsens", "Präteritum", "Perfekt"].map((x, i) => React.createElement("span", { key: x }, x, ": ", React.createElement("b", null, u.pf[i])))), u.kind === "adj" && /* @__PURE__ */ React.createElement("p", { className: "forms" }, u.comp ? /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("span", null, "Komparativ: ", /* @__PURE__ */ React.createElement("b", null, u.comp)), /* @__PURE__ */ React.createElement("span", null, "Superlativ: ", /* @__PURE__ */ React.createElement("b", null, u.sup))) : /* @__PURE__ */ React.createElement("span", null, "Thường không dùng dạng so sánh")), (u.rc || u.pc || u.oc) && /* @__PURE__ */ React.createElement("p", { className: "kases" }, /* @__PURE__ */ React.createElement(Kas, { k: u.rc, t: "sich:" }), u.oc && /* @__PURE__ */ React.createElement(Kas, { k: u.oc, t: u.person ? "người (tân ngữ):" : "etw. (tân ngữ):" }), u.pc && /* @__PURE__ */ React.createElement(Kas, { k: u.pc, t: `sau ${u.prep}:` }), u.pc2 && /* @__PURE__ */ React.createElement(Kas, { k: u.pc2, t: `sau ${u.prep2}:` })), ex && /* @__PURE__ */ React.createElement("p", { className: "why" }, ex), u.kind === "fix" && /* @__PURE__ */ React.createElement("p", { className: "why" }, u.note), u.ex && !["decl", "time"].includes(u.kind) && /* @__PURE__ */ React.createElement(Ex, { de: u.ex, vi: u.exvi, w: u.kind === "verb" || u.kind === "refl" || u.kind === "contrast" ? u.hl : u.word }), u.ex2 && /* @__PURE__ */ React.createElement(Ex, { de: u.ex2, vi: u.ex2vi, w: u.hl }), /* @__PURE__ */ React.createElement("div", { className: "meta" }, u.rt && /* @__PURE__ */ React.createElement("span", null, u.rt === "E" ? "Echt reflexiv" : "Reflexiv verwendet", (u.dag || r && r.dag) && "‡"), u.verb && u.sep && /* @__PURE__ */ React.createElement("span", null, "Trennbar"), /* @__PURE__ */ React.createElement(Lv, { u })), (u.nonrefl || r && r.nonrefl) && /* @__PURE__ */ React.createElement("p", { className: "note" }, "≠ ", u.nonrefl || r.nonrefl), u.note && !["fix", "sent", "time"].includes(u.kind) && /* @__PURE__ */ React.createElement("p", { className: "note" }, u.note), g.length > 0 && /* @__PURE__ */ React.createElement("details", { className: "more" }, /* @__PURE__ */ React.createElement("summary", null, "So sánh: ", g.map((x) => x.de).join("; ")), g.map((x) => /* @__PURE__ */ React.createElement("div", { key: x.id }, /* @__PURE__ */ React.createElement("p", { className: "tip" }, x.tip), /* @__PURE__ */ React.createElement(Rows, { refs: x.rows.map((y) => y.ref), diff: x.rows.map((y) => y.diff) })))), /* @__PURE__ */ React.createElement(Src, { u }));
  }
  const Front = ({ c, q, hint }) => /* @__PURE__ */ React.createElement("div", { className: "front" }, /* @__PURE__ */ React.createElement("p", { className: "main" + (q.main.length > 34 ? " long" : ""), lang: q.lang || "de" }, q.main.split(/(___)/).map((x, i) => x === "___" ? /* @__PURE__ */ React.createElement("span", { key: i, className: "gap", "aria-label": "chỗ trống" }) : x)), q.sub && /* @__PURE__ */ React.createElement("p", { className: "sub" }, q.sub), q.ctx && /* @__PURE__ */ React.createElement("p", { className: "ctx", lang: "de" }, q.ctx.replace("___", "＿＿＿")), q.tr && /* @__PURE__ */ React.createElement("p", { className: "sub" }, q.tr), q.extra && /* @__PURE__ */ React.createElement("p", { className: "src" }, "Ví dụ bổ sung"), /* @__PURE__ */ React.createElement("p", { className: "ask" }, q.ask.map((a, i) => /* @__PURE__ */ React.createElement("span", { key: i }, a))), hint && q.hint && /* @__PURE__ */ React.createElement("p", { className: "hint" }, q.hint));
  function BackHead({ c }) {
    const u = c.u, A = APP.E.answer(c);
    let col = "";
    if (["k", "s", "o", "kd"].includes(c.f)) col = { k: "k" + u.pc, s: "k" + u.rc, o: "k" + u.person, kd: "k" + u.ck }[c.f];
    const filled = { gp: u.ex, gs: u.ex, ga: u.ex, gv: u.ex, c2: u.ex, e: u.ex }[c.f];
    const main = c.f === "m" || c.f === "r" ? /* @__PURE__ */ React.createElement(Struct, { u }) : c.f === "d" ? u.de : c.f === "p" ? /* @__PURE__ */ React.createElement(Struct, { u }) : c.f === "e" ? u.word : c.f === "a" ? /* @__PURE__ */ React.createElement(Struct, { u }) : c.f === "pl" ? "die " + A : c.f === "k" ? /* @__PURE__ */ React.createElement(React.Fragment, null, u.de, " ", /* @__PURE__ */ React.createElement("b", null, u.prep), " + ", /* @__PURE__ */ React.createElement("span", { className: "in " + col }, A)) : col ? /* @__PURE__ */ React.createElement("span", { className: "in " + col }, A) : A;
    return /* @__PURE__ */ React.createElement("div", { className: "bh" }, /* @__PURE__ */ React.createElement("p", { className: "main" + (String(A).length > 34 ? " long" : ""), lang: "de" }, main), /* @__PURE__ */ React.createElement(Say, { t: APP.E.say(c, true) }), filled && c.f !== "e" && c.f !== "c2" ? /* @__PURE__ */ React.createElement("p", { className: "of", lang: "de" }, /* @__PURE__ */ React.createElement(Struct, { u })) : c.f === "e" ? /* @__PURE__ */ React.createElement("p", { className: "of", lang: "de" }, u.ex, " ", /* @__PURE__ */ React.createElement(Say, { t: u.ex })) : c.f === "s" ? /* @__PURE__ */ React.createElement("p", { className: "of", lang: "de" }, u.struct) : c.f === "o" ? /* @__PURE__ */ React.createElement("p", { className: "of", lang: "de" }, /* @__PURE__ */ React.createElement(Struct, { u })) : c.f === "c2" ? /* @__PURE__ */ React.createElement("p", { className: "of", lang: "de" }, /* @__PURE__ */ React.createElement(Struct, { u })) : c.f === "fx" ? /* @__PURE__ */ React.createElement("p", { className: "of wrongline", lang: "de" }, u.de) : null);
  }
  const UML = ["ä", "ö", "ü", "ß"];
  function TypeBox({ onSubmit, disabled, id }) {
    const [v, s] = useState("");
    const r = useRef();
    useEffect(() => {
      s("");
      if (r.current && !disabled) r.current.focus();
    }, [id]);
    const ins = (ch) => {
      const e = r.current, a = e.selectionStart, b = e.selectionEnd;
      s(v.slice(0, a) + ch + v.slice(b));
      requestAnimationFrame(() => {
        e.focus();
        e.setSelectionRange(a + 1, a + 1);
      });
    };
    return /* @__PURE__ */ React.createElement("form", { className: "type", onSubmit: (e) => {
      e.preventDefault();
      if (!disabled) {
        r.current.blur();
        onSubmit(v);
      }
    } }, /* @__PURE__ */ React.createElement("input", { id: "antwort", ref: r, value: v, disabled, onChange: (e) => s(e.target.value), placeholder: "Gõ đáp án", "aria-label": "Đáp án", autoComplete: "off", autoCorrect: "off", autoCapitalize: "none", spellCheck: false, lang: "de" }), !disabled && /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("div", { className: "uml" }, UML.map((c) => /* @__PURE__ */ React.createElement("button", { key: c, type: "button", onMouseDown: (e) => e.preventDefault(), onClick: () => ins(c) }, c))), /* @__PURE__ */ React.createElement("button", { className: "btn", type: "submit" }, "Kiểm tra")));
  }
  const styleFor = (c, st) => {
    if (st === "type") return NOTYPE.has(c.f) ? NOCHOICE.has(c.f) ? "flip" : "choice" : "type";
    if (st === "choice") return NOCHOICE.has(c.f) ? "flip" : "choice";
    return "flip";
  };
  function Session({ title, queue, style, done, restart, home }) {
    const E = APP.E;
    useStore();
    const [list] = useState(() => ({ q: queue.slice(), wait: [], i: 0 }));
    const [cur, setCur] = useState(queue[0] || null);
    const [view, setView] = useState(null);
    const [rev, setRev] = useState(false), [res, setRes] = useState(null), [pick, setPick] = useState(null), [hint, setHint] = useState(false), [n, setN] = useState(0);
    const t0 = useRef(Date.now());
    const stat = useRef({ ok: 0, bad: 0, seen: /* @__PURE__ */ new Set(), hist: [], again: {}, t: Date.now() });
    const c = view !== null ? stat.current.hist[view] : cur;
    const st = c && styleFor(c, style);
    const opts = useMemo(() => c && st === "choice" ? E.choices(c) : null, [c && c.id, n]);
    const real = st === "choice" && !opts ? "flip" : st;
    const back = view !== null || rev;
    const q = c && E.cue(c);
    const rec = c && store.P[c.id];
    useEffect(() => {
      if (store.set.autoSpeak && rev && c && view === null) voice.say(E.say(c, true));
    }, [rev]);
    const next = () => {
      const now2 = Date.now(), L = list;
      let k = L.wait.findIndex((w) => w.at <= now2), nx = null;
      if (k >= 0) nx = L.wait.splice(k, 1)[0].c;
      else if (++L.i < L.q.length) nx = L.q[L.i];
      else if (L.wait.length) {
        L.wait.sort((a, b) => a.at - b.at);
        nx = L.wait.shift().c;
      }
      setRev(false);
      setRes(null);
      setPick(null);
      setHint(false);
      setN((x) => x + 1);
      setCur(nx);
      t0.current = Date.now();
    };
    const rate = (g) => {
      const s = stat.current;
      const r = store.record(cur, g, { ms: Date.now() - t0.current, err: res && !res.ok ? res.err : void 0 });
      s.seen.add(cur.id);
      g === 1 ? s.bad++ : s.ok++;
      s.hist.push(cur);
      s.again[cur.id] = (s.again[cur.id] || 0) + 1;
      if (g === 1 || g === 2 && r.s !== "r" && s.again[cur.id] < 2) list.wait.push({ c: cur, at: r.d });
      next();
    };
    const skip = () => {
      stat.current.hist.push(cur);
      next();
    };
    const answer = (r) => {
      setRes(r);
      setRev(true);
    };
    const choose = (o) => {
      if (rev) return;
      setPick(o);
      const A = E.answer(c);
      answer(o === A ? { ok: true } : { ok: false, err: F[c.f].err });
    };
    const key = useRef();
    key.current = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector(".ov")) return;
      const t = e.target;
      if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable) && !t.disabled) return;
      if (!c) return;
      const k = e.key;
      const ctl = t && /^(BUTTON|SUMMARY|A)$/.test(t.tagName);
      if ((k === " " || k === "Enter") && ctl && !t.closest(".stage")) return;
      if (k === "ArrowLeft") {
        e.preventDefault();
        goPrev();
      } else if (k === "ArrowRight") {
        e.preventDefault();
        goNext();
      } else if (k === "p" || k === "P") {
        if (back || E.canSayFront(c)) voice.say(E.say(c, back));
      } else if (k === "f" || k === "F") store.star(c.u.id);
      else if (view !== null) return;
      else if (k === " ") {
        e.preventDefault();
        if (!rev && real === "flip") setRev(true);
        else if (rev) rate(res && !res.ok ? 1 : 3);
      } else if (k === "Enter") {
        e.preventDefault();
        if (!rev) {
          if (real === "flip") setRev(true);
        } else rate(res && !res.ok ? 1 : 3);
      } else if ("1234".includes(k)) {
        const g = +k;
        if (rev) {
          if (res && !res.ok) rate(1);
          else if (!(res && res.ok && g === 1)) rate(g);
        } else if (real === "choice" && opts[g - 1]) choose(opts[g - 1]);
      }
    };
    useEffect(() => {
      const h2 = (e) => key.current(e);
      window.addEventListener("keydown", h2);
      return () => window.removeEventListener("keydown", h2);
    }, []);
    const goPrev = () => {
      const H = stat.current.hist;
      if (!H.length) return;
      setView(view === null ? H.length - 1 : Math.max(0, view - 1));
    };
    const goNext = () => {
      if (view !== null) {
        setView(view + 1 >= stat.current.hist.length ? null : view + 1);
        t0.current = Date.now();
      } else skip();
    };
    if (!c) {
      const s = stat.current;
      const soon = [...s.seen].filter((id) => {
        const r = store.P[id];
        return r && r.s !== "r";
      }).length;
      return /* @__PURE__ */ React.createElement("section", { className: "page" }, /* @__PURE__ */ React.createElement("div", { className: "end" }, /* @__PURE__ */ React.createElement("h1", null, "Phiên học đã xong"), /* @__PURE__ */ React.createElement("p", { className: "big" }, pct(s.ok, s.ok + s.bad), /* @__PURE__ */ React.createElement("small", null, "% nhớ được")), /* @__PURE__ */ React.createElement("p", null, s.seen.size, " thẻ khác nhau, ", s.ok + s.bad, " lượt trả lời, ", s.bad, " lượt chưa nhớ, ", mins(Date.now() - s.t), "."), soon > 0 && /* @__PURE__ */ React.createElement("p", null, soon, " thẻ sẽ quay lại trong vòng 10 phút nữa."), /* @__PURE__ */ React.createElement("div", { className: "row" }, /* @__PURE__ */ React.createElement("button", { type: "button", className: "btn", onClick: restart }, "Học tiếp"), /* @__PURE__ */ React.createElement("button", { type: "button", className: "btn ghost", onClick: done }, home || "Về Dashboard"))));
    }
    const total = list.q.length, pos = Math.min(list.i + 1, total);
    const now = Date.now();
    return /* @__PURE__ */ React.createElement("section", { className: "page sess" }, /* @__PURE__ */ React.createElement("div", { className: "sbar" }, /* @__PURE__ */ React.createElement("button", { type: "button", className: "link", onClick: done }, "← Kết thúc"), /* @__PURE__ */ React.createElement("span", { className: "ttl" }, title), /* @__PURE__ */ React.createElement("span", { className: "num" }, view !== null ? "Xem lại" : `${pos} / ${total}`, list.wait.length && view === null ? ` + ${list.wait.length} học lại` : "")), /* @__PURE__ */ React.createElement("span", { className: "prog", role: "progressbar", "aria-valuenow": pos, "aria-valuemax": total }, /* @__PURE__ */ React.createElement("i", { style: { width: 100 * (view !== null ? 1 : (list.i + (rev ? 1 : 0)) / total) + "%" } })), /* @__PURE__ */ React.createElement("div", { className: "stage" + (back ? " back" : "") + (real === "flip" && !back ? " tap" : ""), key: c.id + n + view, onClick: () => {
      if (real === "flip" && !back && !String(window.getSelection())) setRev(true);
    } }, /* @__PURE__ */ React.createElement("div", { className: "top" }, /* @__PURE__ */ React.createElement("span", { className: "fac" }, F[c.f].de, /* @__PURE__ */ React.createElement("small", null, F[c.f].vi)), /* @__PURE__ */ React.createElement("span", { className: "stt s" + (rec ? rec.s : "n") }, ST[rec ? rec.s : "n"][0]), /* @__PURE__ */ React.createElement(Star, { id: c.u.id }), !back && /* @__PURE__ */ React.createElement(Say, { t: E.canSayFront(c) ? E.say(c, false) : "" })), !back ? /* @__PURE__ */ React.createElement(Front, { c, q: real === "choice" && c.f === "m" ? { ...q, ask: ["Bedeutung?"] } : q, hint: hint || real === "type" }) : /* @__PURE__ */ React.createElement("div", { className: "rear" }, res && /* @__PURE__ */ React.createElement("p", { className: "verdict " + (res.ok ? "yes" : "no"), role: "status" }, /* @__PURE__ */ React.createElement("b", null, res.ok ? "Đúng" : "Chưa đúng"), !res.ok && /* @__PURE__ */ React.createElement("span", null, ERR[res.err], (pick || res.raw) && /* @__PURE__ */ React.createElement(React.Fragment, null, " · bạn trả lời „", pick || res.raw, "“")), res.note && /* @__PURE__ */ React.createElement("span", null, res.note)), !res && /* @__PURE__ */ React.createElement("p", { className: "qline", lang: q.lang || "de" }, q.main.replace(/___/g, "＿＿")), /* @__PURE__ */ React.createElement(BackHead, { c }), /* @__PURE__ */ React.createElement(Detail, { u: c.u, c })), !back && real === "flip" && /* @__PURE__ */ React.createElement("div", { className: "acts" }, q.hint && !hint && /* @__PURE__ */ React.createElement("button", { type: "button", className: "btn ghost", onClick: (e) => {
      e.stopPropagation();
      setHint(true);
    } }, "Gợi ý"), /* @__PURE__ */ React.createElement("button", { type: "button", className: "btn", onClick: (e) => {
      e.stopPropagation();
      setRev(true);
    } }, "Lật thẻ")), !back && real === "choice" && /* @__PURE__ */ React.createElement("div", { className: "opts" }, opts.map((o, i) => /* @__PURE__ */ React.createElement("button", { key: o, type: "button", onClick: () => choose(o) }, /* @__PURE__ */ React.createElement("kbd", null, i + 1), /* @__PURE__ */ React.createElement("span", { lang: c.f === "m" || c.f === "wc" ? "vi" : "de" }, c.f === "e" ? "-" + o : o)))), !back && real === "type" && /* @__PURE__ */ React.createElement(TypeBox, { id: c.id + n, onSubmit: (v) => answer({ ...E.check(c, v), raw: v }) })), /* @__PURE__ */ React.createElement("div", { className: "foot" }, /* @__PURE__ */ React.createElement("button", { type: "button", className: "ic", onClick: goPrev, disabled: !stat.current.hist.length || view === 0, "aria-label": "Thẻ trước", title: "Thẻ trước (←)" }, /* @__PURE__ */ React.createElement(Ic, { n: "left" })), view === null && rev ? /* @__PURE__ */ React.createElement("div", { className: "rate" }, [[1, "Again", "Chưa nhớ"], [2, "Hard", "Khó nhớ"], [3, "Good", "Đã nhớ"], [4, "Easy", "Rất dễ"]].map(([g, a, b]) => {
      const off = res && (res.ok ? g === 1 : g > 1);
      return /* @__PURE__ */ React.createElement("button", { key: g, type: "button", className: "g" + g, disabled: off, onClick: () => rate(g) }, /* @__PURE__ */ React.createElement("b", null, a), /* @__PURE__ */ React.createElement("span", null, b), /* @__PURE__ */ React.createElement("small", null, SRS.ivlText(SRS.grade(rec, g, now), now)));
    })) : /* @__PURE__ */ React.createElement("p", { className: "keys" }, view !== null ? "Đang xem lại, không chấm điểm. Bấm → để quay về." : "Space lật thẻ · ← → chuyển thẻ · 1–4 đánh giá · P phát âm · F yêu thích"), /* @__PURE__ */ React.createElement("button", { type: "button", className: "ic", onClick: goNext, "aria-label": "Thẻ tiếp theo", title: "Thẻ tiếp theo, không chấm (→)" }, /* @__PURE__ */ React.createElement(Ic, { n: "right" }))));
  }
  const facOf = (m) => m.fac ? (c) => m.fac.includes(c.f) : m.id === "mix" ? () => true : m.id === "mc" ? (c) => !NOCHOICE.has(c.f) : m.id === "write" ? (c) => !NOTYPE.has(c.f) : (c) => !NOCHOICE.has(c.f);
  const facList = (m) => Object.keys(F).filter((f) => facOf(m)({ f }));
  function Dashboard({ go, start }) {
    useStore();
    const E = APP.E, now = Date.now(), P = store.P;
    const days = store.days(), t = days[TODAY()] || { n: 0, c: 0, nu: 0, ms: 0 };
    const S = useMemo(() => {
      const st = {};
      E.units.forEach((u) => {
        st[u.id] = unitState(u);
      });
      const due = E.cards.filter((c2) => isDue(P[c2.id], now)).length, weak = E.cards.filter((c2) => cardWeak(P[c2.id])).length;
      const cnt = (L) => ({ n: L.length, a: L.filter((u) => st[u.id] !== "new").length, b: L.filter((u) => st[u.id] === "known").length });
      return { due, weak, all: cnt(E.units), started: E.cards.filter((c2) => P[c2.id]).length, dk: E.DECKS.map((d) => ({ d, ...cnt(d.units) })), lv: [...LV, null].map((l) => ({ l, ...cnt(E.units.filter((u) => (u.lvl || null) === l)) })) };
    }, [store.ver]);
    let n = 0, c = 0, ms = 0;
    Object.values(days).forEach((x) => {
      n += x.n;
      c += x.c;
      ms += x.ms;
    });
    const hist = Array.from({ length: 14 }, (_, i) => {
      const d = /* @__PURE__ */ new Date();
      d.setDate(d.getDate() - 13 + i);
      return { d, ...days[TODAY(d)] || { n: 0, c: 0, nu: 0, ms: 0 } };
    });
    const mx = Math.max(10, ...hist.map((x) => x.n));
    let streak = 0;
    for (let i = days[TODAY()] ? 0 : 1; ; i++) {
      const d = /* @__PURE__ */ new Date();
      d.setDate(d.getDate() - i);
      if (days[TODAY(d)] && days[TODAY(d)].n) streak++;
      else break;
    }
    const h = React.createElement, plan = Lernplan.today(), left = newLeft(), [gd, gn] = Grammatik.progress(), wrong = E.cards.filter((x) => P[x.id] && P[x.id].w > 0), open = wrong.filter((x) => SRS.open(P[x.id])).length;
    const Task = ({ ok, name, note, label, run }) => h("li", { className: ok ? "ok" : "" }, h("span", { className: "tick" + (ok ? " on" : ""), "aria-hidden": "true" }, ok ? "✓" : ""), h("span", null, h("b", null, name), h("small", null, note)), label && h("button", { type: "button", className: "btn ghost", onClick: run }, label));
    const Area = ({ ic, name, note, a, n: m, run }) => h("li", null, h("button", { type: "button", onClick: run }, h("i", null, h(Ic, { n: ic })), h("b", null, name), h("small", null, note), m > 0 && h("span", { className: "bar", "aria-hidden": "true" }, h("i", { style: { width: 100 * a / m + "%" } }))));
    return h("section", { className: "page home" },
      h("header", { className: "hello" }, h("div", null, h("p", { className: "muted" }, (/* @__PURE__ */ new Date()).toLocaleDateString("vi-VN", { weekday: "long", day: "numeric", month: "numeric" })), h("h1", { lang: "de" }, "Guten Tag!")), h("p", { className: "streak" }, h("b", null, streak), " ngày liên tiếp")),
      h("div", { className: "today" }, plan === null ? h(React.Fragment, null, h("p", null, "Lernplan"), h("h2", null, "Học theo kế hoạch của bạn"), h("p", null, "Chọn số buổi mỗi tuần và số ngày muốn học. App chia ngữ pháp và từ vựng thành từng buổi."), h("button", { type: "button", className: "btn", onClick: () => go("lernplan") }, "Tạo kế hoạch học"))
        : !plan.it ? h(React.Fragment, null, h("p", null, "Lernplan"), h("h2", null, "Bạn đã học xong toàn bộ plan"), h("button", { type: "button", className: "btn", onClick: () => go("lernplan") }, "Xem lại plan"))
        : h(React.Fragment, null, h("p", null, plan.when), h("h2", null, "Buổi ", plan.no, " / ", plan.n), h("p", { lang: "de" }, plan.text), h("span", { className: "bar", role: "img", "aria-label": `Đã xong ${plan.done} trên ${plan.n} buổi` }, h("i", { style: { width: 100 * plan.done / plan.n + "%" } })), h("div", { className: "row" }, h("button", { type: "button", className: "btn", onClick: () => { location.hash = "lernplan/" + plan.it.i; } }, plan.future ? "Học trước" : "Vào học"), h("button", { type: "button", className: "btn ghost", onClick: () => go("lernplan") }, "Xem cả plan")))),
      h("h2", null, "Việc hôm nay"),
      h("ul", { className: "tasks" },
        h(Task, { ok: !S.due, name: "Ôn từ đến hạn", note: S.due ? `${fmt(S.due)} thẻ cần ôn` : n ? "Không còn thẻ nào đến hạn" : "Chưa có thẻ nào cần ôn", label: S.due ? "Ôn tập" : null, run: () => go("wiederholen") }),
        h(Task, { ok: !left, name: "Học từ mới", note: left ? `Còn ${left} trong mục tiêu ${store.set.newPerDay} từ` : `Đã đủ mục tiêu ${store.set.newPerDay} từ`, label: left ? "Học từ" : null, run: () => start({ mode: "devi" }) }),
        wrong.length > 0 && h(Task, { ok: !open, name: "Sửa lỗi sai", note: open ? `${fmt(open)} thẻ cần sửa` : "Đã sửa hết lỗi", label: open ? "Sửa lỗi" : null, run: () => go("fehler") })),
      h("h2", null, "Bạn muốn học gì?"),
      h("ul", { className: "areas" },
        h(Area, { ic: "gram", name: "Ngữ pháp", note: `${gd}/${gn} chủ điểm`, a: gd, n: gn, run: () => go("grammatik") }),
        h(Area, { ic: "cards", name: "Từ vựng", note: `${fmt(S.all.a)}/${fmt(S.all.n)} đơn vị`, a: S.all.a, n: S.all.n, run: () => go("karten") }),
        h(Area, { ic: "exam", name: "Kiểm tra", note: "Tự chọn phần và số câu", run: () => go("pruefung") }),
        h(Area, { ic: "book", name: "Tra cứu", note: "Tìm từ, nghĩa, giới từ", run: () => go("wortschatz") })),
      h("dl", { className: "figs" }, [["Đã học", fmt(S.all.a)], ["Đã thuộc", fmt(S.all.b), "Mọi thẻ đã học của đơn vị có khoảng cách ôn từ 21 ngày"], ["Trả lời đúng", n ? pct(c, n) + "%" : "–"], ["Thời gian học", mins(ms)]].map(([k, v, tip]) => h("div", { key: k }, h("dt", { title: tip }, k), h("dd", { className: k === "Thời gian học" ? "sm" : "" }, v)))),
      h("div", { className: "two" },
        h("div", null, h("h2", null, "14 ngày gần đây"), h("div", { className: "hist", role: "img", "aria-label": "Số lượt trả lời mỗi ngày: " + hist.map((x) => x.n).join(", ") }, hist.map((x, i) => h("div", { key: i, title: `${x.d.toLocaleDateString("vi-VN")}: ${x.n} lượt, đúng ${pct(x.c, x.n)}%, ${mins(x.ms)}` }, h("em", null, x.n || ""), h("i", { style: { height: 100 * x.n / mx + "%" } }), h("small", null, x.d.getDate())))), h("p", { className: "muted" }, "Hôm nay: ", t.n, " lượt trả lời, ", t.nu, " từ mới, ", mins(t.ms), "."),
          h("h2", null, "Từ vựng theo cấp độ"), h("ul", { className: "plist lv2" }, S.lv.map((x) => h("li", { key: x.l || "-" }, h("span", null, x.l || "Không ghi cấp độ"), h("em", null, x.a, " / ", x.n), h(Bar, { ...x }))))),
        h("div", null, h("h2", null, "Từ vựng theo nhóm"), h("ul", { className: "plist" }, S.dk.map((x) => h("li", { key: x.d.id }, h("button", { type: "button", onClick: () => go("karten", x.d.id) }, h("span", null, x.d.de, h("small", null, x.d.vi)), h("em", null, x.a, " / ", x.n), h(Bar, { ...x }))))), h("p", { className: "legend" }, h("i", null), " đã học ", h("b", null), " đã thuộc"))));
  }
  function Decks({ go, start, focus }) {
    useStore();
    const E = APP.E;
    const [open, setOpen] = useState(focus || null);
    const [mode, setMode] = useState("mix");
    const favs = E.units.filter((u) => store.fav[u.id] > 0);
    const m = MODES.find((x) => x.id === mode);
    const nCards = (U) => {
      const s = new Set(U.map((u) => u.id));
      return E.cards.filter((c) => s.has(c.u.id) && facOf(m)(c)).length;
    };
    useEffect(() => {
      if (focus) {
        const e = document.getElementById("deck-" + focus);
        if (e) e.scrollIntoView({ block: "start" });
      }
    }, [focus]);
    return /* @__PURE__ */ React.createElement("section", { className: "page" }, /* @__PURE__ */ React.createElement("h1", null, "Meine Karteikarten"), /* @__PURE__ */ React.createElement("p", { className: "lead" }, "Chọn chế độ, rồi bấm vào cả Deck hoặc một bộ nhỏ để học."), /* @__PURE__ */ React.createElement("div", { className: "fg" }, /* @__PURE__ */ React.createElement("label", null, "Chế độ"), /* @__PURE__ */ React.createElement(Chips, { multi: false, opts: [MIX, ...M8].filter((x) => x.id !== "exam").map((x) => [x.id, x.vi, x.de]), val: mode, set: setMode })), /* @__PURE__ */ React.createElement("div", { className: "decks" }, favs.length > 0 && /* @__PURE__ */ React.createElement("article", null, /* @__PURE__ */ React.createElement("header", null, /* @__PURE__ */ React.createElement("h2", null, "Favoriten", /* @__PURE__ */ React.createElement("small", null, "Từ yêu thích")), /* @__PURE__ */ React.createElement("span", null, favs.length, " đơn vị")), /* @__PURE__ */ React.createElement("div", { className: "row" }, /* @__PURE__ */ React.createElement("button", { type: "button", className: "btn", disabled: !nCards(favs), onClick: () => start({ mode, f: { ...F0, st: ["fav"] }, title: "Favoriten" }) }, "Học ", nCards(favs), " thẻ"))), E.DECKS.map((d) => {
      const k = nCards(d.units), a = d.units.filter((u) => unitState(u) !== "new").length, b = d.units.filter((u) => unitState(u) === "known").length;
      return /* @__PURE__ */ React.createElement("article", { key: d.id, id: "deck-" + d.id }, /* @__PURE__ */ React.createElement("header", null, /* @__PURE__ */ React.createElement("h2", null, d.id, " ", d.de, /* @__PURE__ */ React.createElement("small", null, d.vi)), /* @__PURE__ */ React.createElement("span", null, d.units.length, " đơn vị · ", d.src)), /* @__PURE__ */ React.createElement(Bar, { a, b, n: d.units.length }), /* @__PURE__ */ React.createElement("div", { className: "row" }, /* @__PURE__ */ React.createElement("button", { type: "button", className: "btn", disabled: !k, onClick: () => start({ mode, f: { ...F0, decks: [d.id] }, title: d.de }) }, k ? `Học Deck (${k} thẻ)` : "Không có thẻ cho chế độ này"), /* @__PURE__ */ React.createElement("button", { type: "button", className: "btn ghost", "aria-expanded": open === d.id, onClick: () => setOpen(open === d.id ? null : d.id) }, d.subs.length, " bộ nhỏ"), /* @__PURE__ */ React.createElement("button", { type: "button", className: "link", onClick: () => go("wortschatz", d.id) }, "Xem danh sách")), open === d.id && /* @__PURE__ */ React.createElement("ul", { className: "subs" }, d.subs.map((s) => {
        const q = nCards(s.units);
        return /* @__PURE__ */ React.createElement("li", { key: s.id }, /* @__PURE__ */ React.createElement("button", { type: "button", disabled: !q, onClick: () => start({ mode, f: { ...F0, decks: [d.id], subs: [s.id] }, title: s.de }) }, /* @__PURE__ */ React.createElement("span", { lang: "de" }, s.de), s.vi && /* @__PURE__ */ React.createElement("small", null, s.vi), /* @__PURE__ */ React.createElement("em", null, s.units.length, " đơn vị, ", q, " thẻ")));
      })));
    })));
  }
  const STY = [["auto", "Theo chế độ"], ["flip", "Lật thẻ"], ["choice", "Trắc nghiệm"], ["type", "Gõ đáp án"]];
  function Learn({ start }) {
    useStore();
    const S = store.set;
    const [mode, setMode] = useState("devi");
    const [f, setF] = useState(() => ({ ...F0, lv: S.levels }));
    const m = MODES.find((x) => x.id === mode);
    const cards = useMemo(() => filterCards(f, facOf(m)), [f, mode, store.ver]);
    const { due, fresh } = useMemo(() => buildQueue(cards, { size: S.size, newLeft: newLeft() }), [cards, S.size]);
    return /* @__PURE__ */ React.createElement("section", { className: "page" }, /* @__PURE__ */ React.createElement("h1", null, "Lernen"), /* @__PURE__ */ React.createElement("ul", { className: "modes" }, M8.map((x) => /* @__PURE__ */ React.createElement("li", { key: x.id }, /* @__PURE__ */ React.createElement("button", { type: "button", "aria-pressed": mode === x.id, className: mode === x.id ? "on" : "", onClick: () => x.id === "exam" ? location.hash = "pruefung" : (setMode(x.id), setF({ ...f, fac: [] })) }, /* @__PURE__ */ React.createElement("b", { lang: "de" }, x.de), /* @__PURE__ */ React.createElement("small", null, x.vi))))), /* @__PURE__ */ React.createElement("div", { className: "sbox" }, /* @__PURE__ */ React.createElement("input", { id: "suche-l", type: "search", placeholder: "Tìm bằng tiếng Đức hoặc tiếng Việt", "aria-label": "Tìm kiếm", value: f.q, onChange: (e) => setF({ ...f, q: e.target.value }) })), /* @__PURE__ */ React.createElement(Filters, { f, set: setF, fac: facList(m) }), /* @__PURE__ */ React.createElement("div", { className: "go" }, /* @__PURE__ */ React.createElement("p", null, /* @__PURE__ */ React.createElement("b", null, fmt(cards.length)), " thẻ khớp: ", fmt(due), " đến hạn, ", fmt(fresh), " mới. Hôm nay còn ", newLeft(), " từ mới."), /* @__PURE__ */ React.createElement("div", { className: "fg" }, /* @__PURE__ */ React.createElement("label", null, "Cách trả lời"), /* @__PURE__ */ React.createElement(Chips, { multi: false, opts: STY, val: S.style, set: (v) => store.setting({ style: v }) })), /* @__PURE__ */ React.createElement("div", { className: "fg" }, /* @__PURE__ */ React.createElement("label", null, "Số thẻ mỗi phiên"), /* @__PURE__ */ React.createElement(Chips, { multi: false, opts: [10, 20, 30, 50, 100].map((x) => [x, x]), val: S.size, set: (v) => store.setting({ size: v }) })), /* @__PURE__ */ React.createElement("button", { type: "button", className: "btn xl", disabled: !cards.length, onClick: () => start({ mode, f }) }, "Bắt đầu")));
  }
  function Review({ start }) {
    useStore();
    const E = APP.E, now = Date.now();
    const [st, setSt] = useState("flip");
    const due = E.cards.filter((c) => isDue(store.P[c.id], now)), weak = E.cards.filter((c) => cardWeak(store.P[c.id]));
    const by = Object.keys(F).map((f) => [f, due.filter((c) => c.f === f).length]).filter((x) => x[1]);
    const up = E.cards.map((c) => store.P[c.id]).filter((r) => r && r.d > now).map((r) => r.d).sort((a, b) => a - b);
    const fut = Array.from({ length: 7 }, (_, i) => {
      const a = /* @__PURE__ */ new Date();
      a.setHours(24 * (i + 1), 0, 0, 0);
      const b = new Date(a);
      b.setDate(b.getDate() + 1);
      return [a, up.filter((d) => d >= +a && d < +b).length];
    });
    const run = (cards, title) => start({ cards, title, style: st, size: store.set.size, review: true });
    return /* @__PURE__ */ React.createElement("section", { className: "page" }, /* @__PURE__ */ React.createElement("h1", null, "Wiederholen"), /* @__PURE__ */ React.createElement("p", { className: "lead" }, due.length ? `${fmt(due.length)} thẻ đến hạn. Thẻ học lại, thẻ hay sai và thẻ quá hạn lâu nhất được đưa lên trước.` : up.length ? `Chưa có thẻ đến hạn. Thẻ tiếp theo sau ${SRS.ivlText({ d: up[0] }, now)}.` : "Chưa có gì để ôn. Học vài thẻ trước, lịch ôn sẽ tự lập."), /* @__PURE__ */ React.createElement("div", { className: "fg" }, /* @__PURE__ */ React.createElement("label", null, "Cách trả lời"), /* @__PURE__ */ React.createElement(Chips, { multi: false, opts: STY.slice(1), val: st, set: setSt })), /* @__PURE__ */ React.createElement("div", { className: "row" }, /* @__PURE__ */ React.createElement("button", { type: "button", className: "btn xl", disabled: !due.length, onClick: () => run(due, "Wiederholen") }, "Ôn ", Math.min(due.length, store.set.size), " thẻ"), weak.length > 0 && /* @__PURE__ */ React.createElement("button", { type: "button", className: "btn ghost", onClick: () => run(weak, "Schwierige Karten") }, "Luyện ", weak.length, " thẻ hay sai"), !due.length && up.length > 0 && /* @__PURE__ */ React.createElement("button", { type: "button", className: "btn ghost", onClick: () => run(E.cards.filter((c) => store.P[c.id]), "Vorzeitig wiederholen") }, "Ôn trước hạn")), by.length > 0 && /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("h2", null, "Đến hạn theo dạng câu hỏi"), /* @__PURE__ */ React.createElement("ul", { className: "tiles" }, by.map(([f, n]) => /* @__PURE__ */ React.createElement("li", { key: f }, /* @__PURE__ */ React.createElement("button", { type: "button", onClick: () => run(due.filter((c) => c.f === f), F[f].de) }, /* @__PURE__ */ React.createElement("b", null, n), /* @__PURE__ */ React.createElement("span", { lang: "de" }, F[f].de), /* @__PURE__ */ React.createElement("small", null, F[f].vi)))))), up.length > 0 && /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("h2", null, "Bảy ngày tới"), /* @__PURE__ */ React.createElement("ul", { className: "fut" }, fut.map(([d, n]) => /* @__PURE__ */ React.createElement("li", { key: +d }, /* @__PURE__ */ React.createElement("span", null, d.toLocaleDateString("vi-VN", { weekday: "short", day: "numeric", month: "numeric" })), /* @__PURE__ */ React.createElement("i", { style: { width: 100 * n / Math.max(1, ...fut.map((x) => x[1])) + "%" } }), /* @__PURE__ */ React.createElement("em", null, n))))));
  }
  function Exam({ start, go }) {
    useStore();
    const E = APP.E;
    const [cfg, setC] = useState({ n: 20, type: "both", seen: false });
    const [f, setF] = useState(() => ({ ...F0, lv: store.set.levels }));
    const [run, setRun] = useState(null);
    const cards = useMemo(() => filterCards(f, (c) => !NOCHOICE.has(c.f) && (cfg.type !== "type" || !NOTYPE.has(c.f)) && (!cfg.seen || store.P[c.id])), [f, cfg, run ? 0 : store.ver]);
    const begin = () => {
      const pool = Eng.shuffle(cards), seen = /* @__PURE__ */ new Set(), q = [];
      const byF = {};
      pool.forEach((c) => (byF[c.f] = byF[c.f] || []).push(c));
      const keys = Eng.shuffle(Object.keys(byF));
      let k = 0;
      while (q.length < cfg.n && keys.some((x) => byF[x].length)) {
        const L = byF[keys[k++ % keys.length]];
        let c;
        while ((c = L.pop()) && seen.has(c.u.id)) if (!L.some((z) => !seen.has(z.u.id))) break;
        if (c) {
          seen.add(c.u.id);
          q.push(c);
        }
      }
      setRun({ q: Eng.shuffle(q).map((c, i) => {
        const ty = cfg.type === "mc" || NOTYPE.has(c.f) ? "choice" : cfg.type === "type" ? "type" : i % 2 ? "type" : "choice";
        return { c, ty, o: ty === "choice" ? E.choices(c) : null };
      }), i: 0, ans: [], t: Date.now() });
    };
    if (run && run.i < run.q.length) return /* @__PURE__ */ React.createElement(ExamRun, { run, set: setRun });
    if (run) {
      const A = run.ans, ok = A.filter((x) => x.ok).length, bad = A.filter((x) => !x.ok), cat = {};
      bad.forEach((x) => {
        cat[x.err] = (cat[x.err] || 0) + 1;
      });
      return /* @__PURE__ */ React.createElement("section", { className: "page" }, /* @__PURE__ */ React.createElement("h1", null, "Ergebnis"), /* @__PURE__ */ React.createElement("div", { className: "exr" }, /* @__PURE__ */ React.createElement("p", { className: "big" }, pct(ok, A.length), /* @__PURE__ */ React.createElement("small", null, "% chính xác")), /* @__PURE__ */ React.createElement("dl", { className: "figs" }, /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("dt", null, "Câu đúng"), /* @__PURE__ */ React.createElement("dd", null, ok)), /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("dt", null, "Câu sai"), /* @__PURE__ */ React.createElement("dd", null, bad.length)), /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("dt", null, "Thời gian"), /* @__PURE__ */ React.createElement("dd", { className: "sm" }, mins(run.end - run.t))))), bad.length > 0 ? /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("h2", null, "Lỗi thường gặp"), /* @__PURE__ */ React.createElement("ul", { className: "fut" }, Object.entries(cat).sort((a, b) => b[1] - a[1]).map(([k, n]) => /* @__PURE__ */ React.createElement("li", { key: k }, /* @__PURE__ */ React.createElement("span", null, ERR[k]), /* @__PURE__ */ React.createElement("i", { style: { width: 100 * n / bad.length + "%" } }), /* @__PURE__ */ React.createElement("em", null, n)))), /* @__PURE__ */ React.createElement("h2", null, "Kiến thức cần ôn lại"), /* @__PURE__ */ React.createElement("ul", { className: "wrong" }, bad.map((x, i) => /* @__PURE__ */ React.createElement("li", { key: i }, /* @__PURE__ */ React.createElement("p", { className: "h", lang: x.q.lang || "de" }, x.q.main.replace(/___/g, "＿＿")), /* @__PURE__ */ React.createElement("p", null, x.q.sub || x.q.tr), /* @__PURE__ */ React.createElement("p", null, /* @__PURE__ */ React.createElement("s", null, x.raw || "bỏ trống"), " ", /* @__PURE__ */ React.createElement("b", { lang: "de" }, E.answer(x.c)), x.note && /* @__PURE__ */ React.createElement("small", null, x.note)))))) : /* @__PURE__ */ React.createElement("p", { className: "lead" }, "Không có câu sai."), /* @__PURE__ */ React.createElement("div", { className: "row" }, bad.length > 0 && /* @__PURE__ */ React.createElement("button", { type: "button", className: "btn", onClick: () => start({ cards: bad.map((x) => x.c), title: "Prüfung: falsche Antworten", style: "flip", size: 100, review: true }) }, "Ôn ", bad.length, " câu sai"), /* @__PURE__ */ React.createElement("button", { type: "button", className: "btn ghost", onClick: () => setRun(null) }, "Làm bài khác")));
    }
    const can = new Set(cards.map((c) => c.u.id)).size;
    return /* @__PURE__ */ React.createElement("section", { className: "page" }, /* @__PURE__ */ React.createElement("h1", null, "Prüfung"), /* @__PURE__ */ React.createElement("p", { className: "lead" }, "Bài kiểm tra trộn nhiều dạng câu hỏi. Đáp án và phân tích lỗi hiện sau câu cuối."), /* @__PURE__ */ React.createElement("div", { className: "fg" }, /* @__PURE__ */ React.createElement("label", null, "Số câu"), /* @__PURE__ */ React.createElement(Chips, { multi: false, opts: [10, 20, 30, 50, 100].map((x) => [x, x]), val: cfg.n, set: (n) => setC({ ...cfg, n }) })), /* @__PURE__ */ React.createElement("div", { className: "fg" }, /* @__PURE__ */ React.createElement("label", null, "Kiểu câu hỏi"), /* @__PURE__ */ React.createElement(Chips, { multi: false, opts: [["both", "Trắc nghiệm và gõ"], ["mc", "Chỉ trắc nghiệm"], ["type", "Chỉ gõ"]], val: cfg.type, set: (type) => setC({ ...cfg, type }) })), /* @__PURE__ */ React.createElement("div", { className: "fg" }, /* @__PURE__ */ React.createElement("label", null, "Phạm vi"), /* @__PURE__ */ React.createElement(Chips, { multi: false, opts: [["0", "Mọi kiến thức khớp bộ lọc"], ["1", "Chỉ thẻ đã học"]], val: cfg.seen ? "1" : "0", set: (v) => setC({ ...cfg, seen: v === "1" }) })), /* @__PURE__ */ React.createElement(Filters, { f, set: setF }), /* @__PURE__ */ React.createElement("div", { className: "go" }, /* @__PURE__ */ React.createElement("p", null, /* @__PURE__ */ React.createElement("b", null, fmt(cards.length)), " câu hỏi từ ", fmt(can), " đơn vị.", cards.length < cfg.n && cards.length > 0 && ` Bài sẽ có ${cards.length} câu.`), /* @__PURE__ */ React.createElement("button", { type: "button", className: "btn xl", disabled: !cards.length, onClick: begin }, "Bắt đầu kiểm tra")));
  }
  function ExamRun({ run, set }) {
    const E = APP.E, { c, ty, o } = run.q[run.i], q = E.cue(c);
    const t0 = useRef(Date.now());
    useEffect(() => {
      t0.current = Date.now();
    }, [run.i]);
    const put = (raw) => {
      const r = o ? raw === E.answer(c) ? { ok: true } : { ok: false, err: F[c.f].err } : E.check(c, raw);
      store.record(c, r.ok ? 3 : 1, { exam: true, err: r.err, ms: Date.now() - t0.current });
      set({ ...run, i: run.i + 1, ans: [...run.ans, { c, q, raw, ...r }], end: Date.now() });
    };
    const k = useRef();
    k.current = (e) => {
      if (/^(INPUT|TEXTAREA)$/.test(e.target.tagName) || e.ctrlKey || e.metaKey) return;
      if (o && "1234".includes(e.key) && o[+e.key - 1]) put(o[+e.key - 1]);
    };
    useEffect(() => {
      const h2 = (e) => k.current(e);
      window.addEventListener("keydown", h2);
      return () => window.removeEventListener("keydown", h2);
    }, []);
    return /* @__PURE__ */ React.createElement("section", { className: "page sess" }, /* @__PURE__ */ React.createElement("div", { className: "sbar" }, /* @__PURE__ */ React.createElement("button", { type: "button", className: "link", onClick: () => set(run.ans.length ? { ...run, q: run.q.slice(0, run.i) } : null) }, "← Nộp bài sớm"), /* @__PURE__ */ React.createElement("span", { className: "ttl" }, "Prüfung"), /* @__PURE__ */ React.createElement("span", { className: "num" }, run.i + 1, " / ", run.q.length)), /* @__PURE__ */ React.createElement("span", { className: "prog" }, /* @__PURE__ */ React.createElement("i", { style: { width: 100 * run.i / run.q.length + "%" } })), /* @__PURE__ */ React.createElement("div", { className: "stage", key: run.i }, /* @__PURE__ */ React.createElement("div", { className: "top" }, /* @__PURE__ */ React.createElement("span", { className: "fac" }, F[c.f].de, /* @__PURE__ */ React.createElement("small", null, F[c.f].vi))), /* @__PURE__ */ React.createElement(Front, { c, q: c.f === "m" ? { ...q, ask: ["Bedeutung?"] } : q, hint: ty === "type" }), o ? /* @__PURE__ */ React.createElement("div", { className: "opts" }, o.map((x, i) => /* @__PURE__ */ React.createElement("button", { key: x, type: "button", onClick: () => put(x) }, /* @__PURE__ */ React.createElement("kbd", null, i + 1), /* @__PURE__ */ React.createElement("span", null, c.f === "e" ? "-" + x : x)))) : /* @__PURE__ */ React.createElement(TypeBox, { id: run.i, onSubmit: put })));
  }
  function Errors({ start, show }) {
    useStore();
    const E = APP.E;
    const [cat, setCat] = useState(null), [tab, setTab] = useState("open");
    const all = E.cards.map((c) => ({ c, r: store.P[c.id] })).filter((x) => x.r && x.r.w > 0), todo = all.filter((x) => SRS.open(x.r)), fixed = all.filter((x) => !SRS.open(x.r)), L = tab === "open" ? todo : fixed;
    const n = (k) => L.filter((x) => x.r.e && x.r.e[k]);
    const cur = (cat ? n(cat) : [...L]).sort((a, b) => b.r.w - a.r.w || b.r.t - a.r.t);
    return /* @__PURE__ */ React.createElement("section", { className: "page" }, /* @__PURE__ */ React.createElement("h1", null, "Fehlerliste"), /* @__PURE__ */ React.createElement("p", { className: "lead" }, todo.length ? "Học lại và trả lời đúng một lần thì thẻ chuyển sang „Đã sửa“. Nếu sau này sai lại, thẻ quay về „Cần sửa“." : all.length ? "Bạn đã sửa hết lỗi. Thẻ trả lời sai lần sau sẽ lại vào „Cần sửa“." : "Sổ tay lỗi sai còn trống. Thẻ bạn trả lời sai sẽ tự vào đây, kèm loại lỗi."), all.length > 0 && React.createElement(Chips, { multi: false, opts: [["open", `Cần sửa (${fmt(todo.length)})`], ["fixed", `Đã sửa (${fmt(fixed.length)})`]], val: tab, set: (x) => { setTab(x); setCat(null); } }), L.length > 0 && /* @__PURE__ */ React.createElement("ul", { className: "tiles" }, Object.keys(ERR).map((k) => {
      const m = n(k).length;
      return /* @__PURE__ */ React.createElement("li", { key: k }, /* @__PURE__ */ React.createElement("button", { type: "button", "aria-pressed": cat === k, className: cat === k ? "on" : "", disabled: !m, onClick: () => setCat(cat === k ? null : k) }, /* @__PURE__ */ React.createElement("b", null, m), /* @__PURE__ */ React.createElement("span", null, ERR[k])));
    })), cur.length > 0 && /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("div", { className: "row" }, /* @__PURE__ */ React.createElement("button", { type: "button", className: "btn", onClick: () => start({ cards: cur.map((x) => x.c), title: "Fehler: " + (cat ? ERR[cat] : tab === "open" ? "cần sửa" : "đã sửa"), style: "flip", size: 50, review: true }) }, "Học lại ", Math.min(50, cur.length), " thẻ"), /* @__PURE__ */ React.createElement("button", { type: "button", className: "btn ghost", onClick: () => start({ cards: cur.map((x) => x.c), title: "Fehler: " + (cat ? ERR[cat] : tab === "open" ? "cần sửa" : "đã sửa"), style: "type", size: 50, review: true }) }, "Học lại bằng cách gõ")), /* @__PURE__ */ React.createElement("ul", { className: "words" }, cur.slice(0, 80).map(({ c, r }) => /* @__PURE__ */ React.createElement("li", { key: c.id }, /* @__PURE__ */ React.createElement("button", { type: "button", onClick: () => show(c.u) }, /* @__PURE__ */ React.createElement("span", { className: "h", lang: "de" }, /* @__PURE__ */ React.createElement(Struct, { u: c.u })), /* @__PURE__ */ React.createElement("span", null, c.u.vi || c.u.exvi || c.u.tip || ""), /* @__PURE__ */ React.createElement("small", null, F[c.f].vi, " · sai ", r.w, ", đúng ", r.c, " · ", Object.entries(r.e || {}).map(([k, v]) => `${ERR[k].toLowerCase()} ${v}`).join(", "))))))));
  }
  const KIND = { word: "Từ vựng", verb: "Động từ + giới từ", refl: "Động từ phản thân", noun: "Danh từ", adj: "Tính từ", multi: "Nhiều giới từ", group: "Nhóm so sánh", combo: "Hai giới từ", decl: "Bảng chia đuôi", time: "Cụm thời gian", sent: "Câu luyện đuôi", contrast: "Đối chiếu", wclass: "Từ loại", fix: "Lỗi dễ sai", pron: "Đại từ phản thân" };
  function Words({ show, focus, start }) {
    useStore();
    const [tab, setTab] = useState("w");
    const [f, setF] = useState({ ...F0, decks: focus ? [focus] : [] });
    const [lim, setLim] = useState(60);
    const E = APP.E, now = Date.now();
    const L = useMemo(() => {
      const p = unitPred(f);
      const U = E.units.filter((u) => p(u) && (!f.st.length || f.st.some((s) => E.facets(u).some((x) => cardStatus(E.cby[u.id + ":" + x], s, now)))));
      const q = Eng.fold(f.q).trim();
      if (!q) return U;
      // the word itself first, then words that start with the search text, then the rest
      const best = (u) => { const L = [u.de, u.verb, u.fem, u.art && u.art + " " + u.de].filter(Boolean).map((x) => Eng.fold(x).replace(/\|/g, "").replace(/^\(?sich\)? /, "")), V = Eng.fold(u.vi || "").split(/[,;]/).map((x) => x.trim()); return L.includes(q) ? 0 : V.includes(q) ? 1 : L.some((x) => x.startsWith(q)) ? 2 : 3; };
      return U.map((u, i) => [u, best(u), i]).sort((x, y) => x[1] - y[1] || x[2] - y[2]).map((x) => x[0]);
    }, [f, store.ver]);
    useEffect(() => setLim(60), [f]);
    return /* @__PURE__ */ React.createElement("section", { className: "page" }, /* @__PURE__ */ React.createElement("h1", null, "Wortschatz"), /* @__PURE__ */ React.createElement("div", { className: "tabs", role: "tablist" }, [["w", "Từ và cấu trúc"], ["g", "Ngữ pháp trong tài liệu"]].map(([k, l]) => /* @__PURE__ */ React.createElement("button", { key: k, role: "tab", "aria-selected": tab === k, type: "button", onClick: () => setTab(k) }, l))), tab === "g" ? /* @__PURE__ */ React.createElement(Grammar, null) : /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("div", { className: "sbox" }, /* @__PURE__ */ React.createElement("input", { id: "suche-w", type: "search", placeholder: "Tìm bằng tiếng Đức hoặc tiếng Việt, có dấu hay không dấu", "aria-label": "Tìm kiếm", value: f.q, onChange: (e) => setF({ ...f, q: e.target.value }) })), /* @__PURE__ */ React.createElement("details", { className: "fwrap" }, /* @__PURE__ */ React.createElement("summary", null, "Bộ lọc", active({ ...f, q: "" }) ? ` (${active({ ...f, q: "" })})` : ""), /* @__PURE__ */ React.createElement(Filters, { f, set: setF })), /* @__PURE__ */ React.createElement("p", { className: "muted" }, fmt(L.length), " đơn vị ", L.length > 0 && /* @__PURE__ */ React.createElement("button", { type: "button", className: "link", onClick: () => start({ mode: "devi", cards: ((S) => E.cards.filter((c) => S.has(c.u)))(new Set(L)), title: "Wortschatz", style: "flip", size: store.set.size }) }, "Học danh sách này")), /* @__PURE__ */ React.createElement("ul", { className: "words" }, L.slice(0, lim).map((u) => /* @__PURE__ */ React.createElement("li", { key: u.id }, /* @__PURE__ */ React.createElement("button", { type: "button", onClick: () => show(u) }, /* @__PURE__ */ React.createElement("span", { className: "h", lang: "de" }, /* @__PURE__ */ React.createElement(Struct, { u })), /* @__PURE__ */ React.createElement("span", null, u.vi || u.tip || u.exvi || (u.kind === "multi" ? u.refs.map((x) => E.by[x].prep).join(", ") : u.kind === "fix" ? u.right : u.kind === "pron" ? u.ans : u.ck ? KN[u.ck] + ", " + GN[u.g] : "")), /* @__PURE__ */ React.createElement("small", null, KIND[u.kind], " · trang ", u.page || "–", u.lvl && !u.inh ? ` · ${u.lvl}${u.est ? "*" : ""}` : "", " · ", { new: "chưa học", learning: "đang học", known: "đã thuộc" }[unitState(u)])), /* @__PURE__ */ React.createElement(Say, { t: u.kind === "noun" ? u.art + " " + u.de : u.kind === "verb" ? u.de + " " + u.prep : u.de || u.ex }), /* @__PURE__ */ React.createElement(Star, { id: u.id })))), L.length > lim && /* @__PURE__ */ React.createElement("button", { type: "button", className: "btn ghost", onClick: () => setLim(lim + 100) }, "Xem thêm (", fmt(L.length - lim), ")")));
  }
  function Grammar() {
    const G = APP.G;
    const parts = [];
    G.forEach((x) => {
      if (x.h === 1) parts.push({ t: x.t, L: [] });
      else parts[parts.length - 1].L.push(x);
    });
    return /* @__PURE__ */ React.createElement("div", { className: "gram" }, /* @__PURE__ */ React.createElement("p", { className: "lead" }, "Ghi chú, quy tắc và bảng trong file Word, giữ nguyên văn. Danh sách từ nằm ở thẻ bên cạnh."), parts.map((p, i) => /* @__PURE__ */ React.createElement("details", { key: i }, /* @__PURE__ */ React.createElement("summary", null, p.t), p.L.map((x, j) => x.h ? /* @__PURE__ */ React.createElement("h3", { key: j }, x.t) : x.tab ? /* @__PURE__ */ React.createElement("div", { className: "scroll", key: j }, /* @__PURE__ */ React.createElement("table", null, /* @__PURE__ */ React.createElement("thead", null, /* @__PURE__ */ React.createElement("tr", null, x.tab[0].map((c, k) => /* @__PURE__ */ React.createElement("th", { key: k }, c)))), /* @__PURE__ */ React.createElement("tbody", null, x.tab.slice(1).map((r, k) => /* @__PURE__ */ React.createElement("tr", { key: k }, r.map((c, l) => /* @__PURE__ */ React.createElement("td", { key: l }, c))))))) : /* @__PURE__ */ React.createElement("p", { key: j, className: x.li ? "li" : "" }, rich(x.p))))));
  }
  function UnitModal({ u, close, start }) {
    useStore();
    const E = APP.E, now = Date.now();
    const C = E.facets(u).map((f) => E.cby[u.id + ":" + f]);
    return /* @__PURE__ */ React.createElement(Modal, { title: KIND[u.kind], close }, /* @__PURE__ */ React.createElement("div", { className: "rear" }, /* @__PURE__ */ React.createElement("div", { className: "bh" }, /* @__PURE__ */ React.createElement("p", { className: "main", lang: "de" }, /* @__PURE__ */ React.createElement(Struct, { u })), /* @__PURE__ */ React.createElement(Say, { t: u.kind === "noun" ? u.art + " " + u.de : u.kind === "verb" ? u.de + " " + u.prep : u.de || u.ex }), /* @__PURE__ */ React.createElement(Star, { id: u.id })), u.right && /* @__PURE__ */ React.createElement("p", { className: "mean", lang: "de" }, u.right), u.ans && /* @__PURE__ */ React.createElement("p", { className: "mean" }, KN[u.rc], ": ", u.ans), u.ck && /* @__PURE__ */ React.createElement("p", { className: "mean" }, [KN[u.ck], GN[u.g], u.dt ? DTN[u.dt] : u.note].join(" · ")), u.links && /* @__PURE__ */ React.createElement("p", { className: "note" }, "Cấu trúc có giới từ: ", u.links.map((x) => E.full(E.by[x])).join("; ")), /* @__PURE__ */ React.createElement(Detail, { u })), /* @__PURE__ */ React.createElement("h3", null, "Tiến độ theo dạng câu hỏi"), /* @__PURE__ */ React.createElement("div", { className: "scroll" }, /* @__PURE__ */ React.createElement("table", null, /* @__PURE__ */ React.createElement("thead", null, /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("th", null, "Dạng"), /* @__PURE__ */ React.createElement("th", null, "Trạng thái"), /* @__PURE__ */ React.createElement("th", null, "Đúng / sai"), /* @__PURE__ */ React.createElement("th", null, "Ôn tiếp"))), /* @__PURE__ */ React.createElement("tbody", null, C.map((c) => {
      const r = store.P[c.id];
      return /* @__PURE__ */ React.createElement("tr", { key: c.id }, /* @__PURE__ */ React.createElement("td", null, F[c.f].vi), /* @__PURE__ */ React.createElement("td", null, ST[r ? r.s : "n"][1]), /* @__PURE__ */ React.createElement("td", null, r ? `${r.c} / ${r.w}` : "–"), /* @__PURE__ */ React.createElement("td", null, r && r.n ? r.d <= now ? "đến hạn" : SRS.ivlText(r, now) : "–"));
    })))), /* @__PURE__ */ React.createElement("div", { className: "row" }, /* @__PURE__ */ React.createElement("button", { type: "button", className: "btn", onClick: () => {
      close();
      start({ cards: C, title: E.full(u), style: "flip", size: 20, review: true, free: true });
    } }, "Học ", C.length, " thẻ này")));
  }
  const csvq = (s) => {
    s = s === void 0 || s === null ? "" : String(s);
    return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const COLS = [["ID", (u) => u.id], ["Source ID", (u) => u.stt], ["Deck", (u) => APP.E.DECKS.filter((d) => d.ids.has(u.id)).map((d) => d.id).join(" ")], ["Subdeck", (u) => APP.E.DECKS.filter((d) => d.ids.has(u.id)).flatMap((d) => d.subs).filter((s) => s.t(u)).map((s) => s.de).join(" | ")], ["Type", (u) => KIND[u.kind]], ["German", (u) => APP.E.full(u)], ["Vietnamese", (u) => u.vi], ["Infinitive", (u) => u.verb], ["Preposition", (u) => [u.prep, u.prep2].filter(Boolean).join(" + ")], ["Preposition Case", (u) => [u.pc, u.pc2].filter(Boolean).map((k) => KN[k]).join(" + ")], ["Reflexive Case", (u) => KN[u.rc]], ["Object Case", (u) => KN[u.oc]], ["Reflexive Type", (u) => ({ E: "echt", R: "reflexiv verwendet" })[u.rt]], ["Separable", (u) => u.verb ? u.sep ? "yes" : "no" : ""], ["CEFR Level", (u) => u.inh ? "" : u.lvl ? u.lvl + (u.est ? "*" : "") : ""], ["Estimated Level", (u) => u.est ? "yes" : ""], ["Article", (u) => u.art], ["Plural", (u) => u.plural], ["Feminine", (u) => u.fem], ["Verb Forms", (u) => u.pf && u.pf.join(", ")], ["Comparative", (u) => u.comp], ["Superlative", (u) => u.sup], ["Example", (u) => u.ex], ["Example Translation", (u) => u.exvi], ["Grammar Note", (u) => [u.note, u.tip, u.nonrefl && "≠ " + u.nonrefl, u.right].filter(Boolean).join(" ")], ["Source Page", (u) => u.page], ["Source", (u) => u.src || u.srcex || (u.sup_ex ? "Ví dụ bổ sung" : "")], ["Tags", (u) => [u.kind, u.sep && "trennbar", u.ndekl && "N-Deklination", u.irr && "unregelmäßig", u.dag && "‡"].filter(Boolean).join(" ")]];
  const csv = () => "\uFEFF" + [COLS.map((c) => c[0]).join(","), ...APP.E.units.map((u) => COLS.map((c) => csvq(c[1](u))).join(","))].join("\r\n");
  const h = (s) => String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/[\t\n]/g, " ");
  const anki = () => {
    const E = APP.E;
    return ["#separator:tab", "#html:true", "#tags column:4", ...E.cards.map((c) => {
      const q = E.cue(c), u = c.u;
      const fr = [`<b>${h(q.main)}</b>`, q.sub, q.ctx, q.tr, `<i>${h(q.ask.join(" "))}</i>`].filter(Boolean).map((x, i, a) => i === 0 || i === a.length - 1 ? x : h(x)).join("<br>");
      const rows = u.refs ? u.refs : u.rows ? u.rows.map((r) => r.ref) : null;
      const bk = [`<b>${h(E.answer(c))}</b>`, rows ? rows.map((x) => h(E.full(E.by[x]) + ": " + E.by[x].vi)).join("<br>") : null, c.f !== "r" && !rows ? h(E.full(u)) : null, c.f !== "m" ? h(u.vi) : null, h(u.ex), h(u.exvi), h(explain(c))].filter(Boolean).join("<br>");
      return [c.id, fr, bk, `Deck${E.DECKS.find((d) => d.ids.has(u.id)).id} ${c.f} ${u.lvl || ""}`.trim()].join("	");
    })].join("\n");
  };
  const SYT = { ok: "Đã đồng bộ. Tiến độ có trên mọi máy đăng nhập tài khoản này.", wait: "Đang kết nối…", retry: "Đang không có mạng. Tiến độ vẫn được lưu trên máy này và sẽ tự đồng bộ khi có mạng lại." };
  function Account() {
    useStore();
    const S = window.SYNC;
    const [mail, setMail] = useState(""), [pw, setPw] = useState(""), [busy, setBusy] = useState(false), [note, setNote] = useState(null);
    const h = React.createElement;
    const run = async (f, ok) => {
      setBusy(true);
      setNote(null);
      try {
        await f();
        setPw("");
        if (ok) setNote([true, ok]);
      } catch (e) {
        setNote([false, e.message]);
      }
      setBusy(false);
    };
    const out = async () => {
      if (store.dirty.size && store.ready) await store.flush();
      await S.signOut();
    };
    const tell = note && h("p", { className: note[0] ? "toast" : "warn", role: "status" }, note[1]);
    if (store.mail) return h("div", { className: "acc" }, h("p", null, "Đang đăng nhập: ", h("b", null, store.mail)),
      h("p", { className: store.cloud === "none" ? "warn" : "muted" }, store.cloud === "none" ? store.err === "permission-denied" ? "Firebase từ chối truy cập. Hãy kiểm tra tab Rules trong Firestore." : "Chưa đồng bộ được (" + (store.err || "lỗi không rõ") + "). Tiến độ vẫn lưu trên máy này." : SYT[store.cloud], store.cloud === "ok" && store.saved ? ` Lần gần nhất: ${new Date(store.saved).toLocaleTimeString("vi-VN")}.` : ""),
      tell, h("div", { className: "row" }, h("button", { type: "button", className: "btn ghost", disabled: busy || store.cloud === "wait", onClick: () => run(async () => {
        await S.db.pull();
        await store.flush();
      }) }, "Đồng bộ ngay"), h("button", { type: "button", className: "btn ghost", disabled: busy, onClick: () => run(out) }, "Đăng xuất")));
    return h("form", { className: "acc", onSubmit: (e) => {
      e.preventDefault();
      run(() => S.signIn(mail, pw));
    } }, h("p", { className: "muted" }, "Đăng nhập cùng một tài khoản trên các máy để dùng chung tiến độ. Tiến độ đang có trên máy này được giữ và gộp vào."),
      h("div", { className: "fg" }, h("label", { htmlFor: "acc-m" }, "Email"), h("input", { id: "acc-m", type: "email", autoComplete: "username", autoCapitalize: "none", value: mail, onChange: (e) => setMail(e.target.value) })),
      h("div", { className: "fg" }, h("label", { htmlFor: "acc-p" }, "Mật khẩu (ít nhất 6 ký tự)"), h("input", { id: "acc-p", type: "password", autoComplete: "current-password", value: pw, onChange: (e) => setPw(e.target.value) })),
      tell, h("div", { className: "row" }, h("button", { type: "submit", className: "btn", disabled: busy || !mail || !pw }, "Đăng nhập"), h("button", { type: "button", className: "btn ghost", disabled: busy || !mail || !pw, onClick: () => run(() => S.signUp(mail, pw)) }, "Tạo tài khoản mới"),
        h("button", { type: "button", className: "link", disabled: busy || !mail, onClick: () => run(() => S.reset(mail), "Đã gửi email đặt lại mật khẩu nếu tài khoản tồn tại. Hãy xem cả mục thư rác.") }, "Quên mật khẩu")));
  }
  function Settings({ theme }) {
    useStore();
    const S = store.set, v = useVoice();
    const [msg, setMsg] = useState(null), [txt, setTxt] = useState(null), [ask, setAsk] = useState(null), [dl, setDl] = useState(void 0);
    const file = useRef();
    const man = store.getBackup("manual"), aut = store.getBackup("auto");
    useEffect(() => {
      (async () => {
        try {
          setDl(window.claude && window.claude.use ? await window.claude.use("downloads") : null);
        } catch (e) {
          setDl(null);
        }
      })();
    }, []);
    const save = async (filename, data) => {
      if (!dl) {
        setTxt({ filename, data });
        return;
      }
      try {
        await dl.save({ filename, data });
        setMsg(window.NATIVE ? "Đã tạo " + filename + ". Chọn nơi lưu hoặc ứng dụng để gửi tệp." : "Đã lưu " + filename + ".");
      } catch (e) {
        if (e && e.code === "declined") setMsg("Bạn đã huỷ lưu tệp.");
        else if (e && e.code === "rate_limited") setMsg("Đang có một hộp lưu tệp khác. Đóng nó rồi thử lại.");
        else setTxt({ filename, data });
      }
    };
    const safe = async (fn) => {
      try {
        await store.backup("auto");
      } catch (e) {
      }
      try {
        const r = fn();
        setMsg(r || "Xong.");
      } catch (e) {
        setMsg(e.message);
      }
      setAsk(null);
    };
    const pickFile = async (e) => {
      const f = e.target.files[0];
      e.target.value = "";
      if (!f) return;
      try {
        const j = JSON.parse(await f.text());
        if (!j.progress) throw 0;
        setAsk({ j, name: f.name });
      } catch (x) {
        setMsg("Không đọc được tệp. Hãy chọn tệp JSON đã xuất từ ứng dụng này.");
      }
    };
    const when = (t) => new Date(t).toLocaleString("vi-VN");
    const cloud = { ok: "Đang lưu vào tài khoản Claude của bạn. Tiến độ theo bạn sang thiết bị khác.", wait: "Đang kết nối nơi lưu trữ…", slow: "Nơi lưu trữ phản hồi chậm. Tiến độ tạm giữ ở trình duyệt này và sẽ đồng bộ khi có kết nối.", retry: "Mất kết nối, đang thử lưu lại.", none: store.local && (window.NATIVE || window.SYNC) ? "Tiến độ được lưu ngay trên điện thoại này, kể cả khi tắt ứng dụng hoặc mất mạng. Nên xuất JSON định kỳ để sao lưu hoặc chuyển sang máy khác." : store.local ? "Không dùng được lưu trữ theo tài khoản ở đây. Tiến độ chỉ lưu trong trình duyệt này; nên xuất JSON định kỳ." : "Không có nơi lưu bền vững ở đây. Tiến độ sẽ mất khi đóng trang; hãy xuất JSON trước khi rời đi." }[window.SYNC ? "none" : store.cloud];
    return /* @__PURE__ */ React.createElement("section", { className: "page set" }, /* @__PURE__ */ React.createElement("h1", null, "Einstellungen"), msg && /* @__PURE__ */ React.createElement("p", { className: "toast", role: "status" }, msg, " ", /* @__PURE__ */ React.createElement("button", { type: "button", className: "link", onClick: () => setMsg(null) }, "Đóng")), window.SYNC && React.createElement("h2", null, "Tài khoản và đồng bộ"), window.SYNC && React.createElement(Account, null), /* @__PURE__ */ React.createElement("h2", null, "Học tập"), /* @__PURE__ */ React.createElement("div", { className: "fg" }, /* @__PURE__ */ React.createElement("label", null, "Từ mới mỗi ngày"), /* @__PURE__ */ React.createElement(Chips, { multi: false, opts: [10, 20, 30, 50].map((x) => [x, x]), val: S.newPerDay, set: (x) => store.setting({ newPerDay: x }) }), /* @__PURE__ */ React.createElement("label", { className: "inl", htmlFor: "neu" }, "Tuỳ chỉnh ", /* @__PURE__ */ React.createElement("input", { id: "neu", type: "number", min: "0", max: "500", value: S.newPerDay, onChange: (e) => store.setting({ newPerDay: Math.max(0, Math.min(500, +e.target.value || 0)) }) }))), /* @__PURE__ */ React.createElement("div", { className: "fg" }, /* @__PURE__ */ React.createElement("label", null, "Trình độ ưu tiên khi mở Lernen và Prüfung"), /* @__PURE__ */ React.createElement(Chips, { opts: [...LV.map((l) => [l, l]), ["–", "Không ghi cấp độ"]], val: S.levels, set: (x) => store.setting({ levels: x }) })), /* @__PURE__ */ React.createElement("div", { className: "fg" }, /* @__PURE__ */ React.createElement("label", null, "Thứ tự từ mới trong cùng cấp độ"), /* @__PURE__ */ React.createElement(Chips, { multi: false, opts: [["mix", "Trộn"], ["doc", "Theo tài liệu"]], val: S.order, set: (x) => store.setting({ order: x }) })), /* @__PURE__ */ React.createElement("h2", null, "Phát âm"), /* @__PURE__ */ React.createElement("p", { className: v ? "muted" : "warn" }, v === "web" ? "Dùng giọng đọc tiếng Đức của thiết bị (Web Speech API, de-DE)." : v === "claude" ? (window.NATIVE ? "Dùng giọng đọc tiếng Đức của điện thoại (Text-to-Speech, de-DE)." : "Thiết bị không có giọng tiếng Đức, nên dùng giọng đọc của Claude.") : voice.checked ? "Môi trường này không hỗ trợ phát âm tiếng Đức. Các nút phát âm đã bị vô hiệu hoá." : "Đang tìm giọng đọc…"), /* @__PURE__ */ React.createElement("div", { className: "fg" }, /* @__PURE__ */ React.createElement("label", null, "Tốc độ"), /* @__PURE__ */ React.createElement(Chips, { multi: false, opts: [[0.75, "0.75x"], [1, "1x"], [1.25, "1.25x"]], val: S.rate, set: (x) => store.setting({ rate: x }) })), /* @__PURE__ */ React.createElement("div", { className: "fg" }, /* @__PURE__ */ React.createElement("label", null, "Giọng đọc"), /* @__PURE__ */ React.createElement(Chips, { multi: false, opts: [["auto", "Tự chọn"], ["web", "Thiết bị"], ["claude", window.NATIVE ? "Hệ thống" : "Claude"]], val: S.voice, set: (x) => store.setting({ voice: x }) })), /* @__PURE__ */ React.createElement("div", { className: "fg" }, /* @__PURE__ */ React.createElement("label", null, "Tự đọc khi lật thẻ"), /* @__PURE__ */ React.createElement(Chips, { multi: false, opts: [["1", "Bật"], ["0", "Tắt"]], val: S.autoSpeak ? "1" : "0", set: (x) => store.setting({ autoSpeak: x === "1" }) })), /* @__PURE__ */ React.createElement("button", { type: "button", className: "btn ghost", disabled: !v, onClick: () => voice.say("Ich freue mich auf die Ferien.") }, "Nghe thử"), /* @__PURE__ */ React.createElement("h2", null, "Giao diện"), /* @__PURE__ */ React.createElement("div", { className: "fg" }, /* @__PURE__ */ React.createElement(Chips, { multi: false, opts: [["auto", "Theo hệ thống"], ["light", "Sáng"], ["dark", "Tối"]], val: S.theme, set: (x) => store.setting({ theme: x }) })), /* @__PURE__ */ React.createElement("h2", null, "Dữ liệu và tiến độ"), /* @__PURE__ */ React.createElement("p", { className: window.SYNC || store.cloud === "ok" || store.cloud === "wait" ? "muted" : "warn" }, cloud, store.saved && !window.SYNC ? ` Lần lưu gần nhất: ${new Date(store.saved).toLocaleTimeString("vi-VN")}.` : ""), /* @__PURE__ */ React.createElement("div", { className: "row" }, /* @__PURE__ */ React.createElement("button", { type: "button", className: "btn ghost", onClick: () => save(`deutsch-fortschritt-${TODAY()}.json`, JSON.stringify(store.dump(), null, 1)) }, "Export Progress JSON"), /* @__PURE__ */ React.createElement("button", { type: "button", className: "btn ghost", onClick: () => file.current.click() }, "Import Progress JSON"), /* @__PURE__ */ React.createElement("input", { ref: file, type: "file", accept: ".json,application/json", hidden: true, onChange: pickFile }), /* @__PURE__ */ React.createElement("button", { type: "button", className: "btn ghost", onClick: () => save("deutsch-wortschatz.csv", csv()) }, "Export Vocabulary CSV"), /* @__PURE__ */ React.createElement("button", { type: "button", className: "btn ghost", onClick: () => save("deutsch-anki.txt", anki()) }, "Export Anki TSV")), /* @__PURE__ */ React.createElement("p", { className: "muted" }, "Tệp Anki dùng đuôi .txt với các cột cách nhau bằng tab (nền tảng không cho lưu đuôi .tsv). Trong Anki chọn File → Import."), /* @__PURE__ */ React.createElement("div", { className: "row" }, /* @__PURE__ */ React.createElement("button", { type: "button", className: "btn ghost", onClick: async () => {
      try {
        const t = await store.backup("manual");
        setMsg("Đã tạo điểm sao lưu lúc " + when(t) + ".");
      } catch (e) {
        setMsg(e.message || "Không sao lưu được.");
      }
      store.emit();
    } }, "Backup Data"), /* @__PURE__ */ React.createElement("button", { type: "button", className: "btn ghost", disabled: !man, onClick: () => setAsk({ j: man.data, name: "điểm sao lưu " + when(man.ts), only: true }) }, "Restore Data"), aut && /* @__PURE__ */ React.createElement("button", { type: "button", className: "btn ghost", onClick: () => setAsk({ j: aut.data, name: "bản tự động " + when(aut.ts), only: true }) }, "Khôi phục bản tự động"), /* @__PURE__ */ React.createElement("button", { type: "button", className: "btn danger", onClick: () => setAsk({ reset: true }) }, "Xoá tiến độ")), /* @__PURE__ */ React.createElement("p", { className: "muted" }, man ? "Điểm sao lưu: " + when(man.ts) + ". " : "Chưa có điểm sao lưu. ", "Trước mỗi lần nhập, khôi phục hoặc xoá, ứng dụng tự giữ một bản tự động."), /* @__PURE__ */ React.createElement("h2", null, "Đối chiếu dữ liệu với file Word"), /* @__PURE__ */ React.createElement(Audit, null), ask && /* @__PURE__ */ React.createElement(Modal, { title: ask.reset ? "Xoá toàn bộ tiến độ?" : "Nhập tiến độ", close: () => setAsk(null) }, ask.reset ? /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("p", null, "Lịch ôn, thống kê, sổ lỗi và từ yêu thích sẽ bị xoá. Một bản tự động được giữ lại để khôi phục."), /* @__PURE__ */ React.createElement("div", { className: "row" }, /* @__PURE__ */ React.createElement("button", { type: "button", className: "btn danger", onClick: () => safe(() => {
      store.restore({ progress: {}, favorites: {}, logs: {}, settings: store.set }, true);
      return "Đã xoá tiến độ.";
    }) }, "Xoá tiến độ"))) : /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("p", null, ask.name, ": ", fmt(Object.keys(ask.j.progress).length), " thẻ có tiến độ."), /* @__PURE__ */ React.createElement("div", { className: "row" }, !ask.only && /* @__PURE__ */ React.createElement("button", { type: "button", className: "btn", onClick: () => safe(() => {
      const r = store.restore(ask.j, false);
      return `Đã gộp ${r.n} thẻ, giữ bản mới hơn.`;
    }) }, "Gộp với tiến độ hiện tại"), /* @__PURE__ */ React.createElement("button", { type: "button", className: "btn" + (ask.only ? "" : " ghost"), onClick: () => safe(() => {
      const r = store.restore(ask.j, true);
      return `Đã khôi phục ${r.n} thẻ.`;
    }) }, "Thay thế tiến độ hiện tại")))), txt && /* @__PURE__ */ React.createElement(Modal, { title: txt.filename, close: () => setTxt(null) }, /* @__PURE__ */ React.createElement("p", null, "Không lưu được tệp trực tiếp ở đây. Sao chép nội dung và dán vào tệp tên ", txt.filename, "."), /* @__PURE__ */ React.createElement("textarea", { id: "xuat", readOnly: true, value: txt.data, rows: "10" }), /* @__PURE__ */ React.createElement("button", { type: "button", className: "btn", onClick: async () => {
      try {
        await navigator.clipboard.writeText(txt.data);
        setMsg("Đã sao chép.");
        setTxt(null);
      } catch (e) {
        document.getElementById("xuat").select();
      }
    } }, "Sao chép")));
  }
  const AUD = [["Cấu trúc động từ + giới từ / als (Phần 3)", 332, (u) => u.kind === "verb"], ["Động từ phản thân (Phần 2)", 107, (u) => u.kind === "refl"], ["Động từ đi với hai giới từ (3.3.4)", 15, (u) => u.kind === "combo"], ["Động từ nhiều giới từ (3.3.5)", 56, (u) => u.kind === "multi"], ["Nhóm dễ nhầm lẫn (Phần 4)", 50, (u) => u.kind === "group"], ["Mục đối chiếu chỉ có ở Phần 4", 9, (u) => u.kind === "contrast", 9], ["Tính từ (Phần 5)", 26, (u) => u.kind === "adj"], ["Từ loại khác (Phần 5)", 9, (u) => u.kind === "wclass"], ["Danh từ (Phần 6)", 99, (u) => u.kind === "noun" && !u.nw], ["Ô bảng chia đuôi (7.1–7.3)", 48, (u) => u.kind === "decl"], ["Cụm thời gian (7.6)", 31, (u) => u.kind === "time"], ["Lỗi dễ sai (7.5)", 8, (u) => u.kind === "fix"], ["Ô bảng đại từ phản thân", 12, (u) => u.kind === "pron"], ["Câu luyện đuôi bổ sung (ngoài tài liệu)", 0, (u) => u.kind === "sent"], ["Từ mới trong danh sách Goethe A1", 706, (u) => u.nw && u.wl === "A1"], ["Từ mới trong danh sách Goethe A2", 632, (u) => u.nw && u.wl === "A2"], ["Từ mới trong danh sách Goethe B1", 1760, (u) => u.nw && u.wl === "B1"], ["Từ và cụm từ mới trong sách B2", 1004, (u) => u.nw && u.wl === "B2"]];
  function Audit() {
    const E = APP.E;
    const R = AUD.map(([t, n, p, ex]) => {
      const U = E.units.filter(p), s = new Set(U.map((u) => u.id));
      return [t, n, ex || U.length, U.length, E.cards.filter((c) => s.has(c.u.id)).length, Math.max(0, n - (ex || U.length))];
    });
    const sum = (i) => R.reduce((a, r) => a + r[i], 0);
    return /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("div", { className: "scroll" }, /* @__PURE__ */ React.createElement("table", { className: "aud" }, /* @__PURE__ */ React.createElement("thead", null, /* @__PURE__ */ React.createElement("tr", null, ["Nhóm dữ liệu", "Trong tài liệu", "Đã trích xuất", "Bản ghi duy nhất", "Flashcard", "Còn thiếu"].map((x) => /* @__PURE__ */ React.createElement("th", { key: x }, x)))), /* @__PURE__ */ React.createElement("tbody", null, R.map((r) => /* @__PURE__ */ React.createElement("tr", { key: r[0] }, r.map((x, i) => /* @__PURE__ */ React.createElement("td", { key: i }, i ? fmt(x) : x)))), /* @__PURE__ */ React.createElement("tr", { className: "sum" }, /* @__PURE__ */ React.createElement("td", null, "Tổng"), [1, 2, 3, 4, 5].map((i) => /* @__PURE__ */ React.createElement("td", { key: i }, fmt(sum(i)))))))), /* @__PURE__ */ React.createElement("ul", { className: "nt" }, /* @__PURE__ */ React.createElement("li", null, "357 cấu trúc sau chuẩn hoá ở Phụ lục 8.2 = 332 cấu trúc có giới từ hoặc als + 25 động từ phản thân không có giới từ cố định."), /* @__PURE__ */ React.createElement("li", null, "Toàn bộ 439 dòng của bảng tra 8.3 khớp từng dòng với dữ liệu về cấu trúc, Kasus và STT."), /* @__PURE__ */ React.createElement("li", null, "82 động từ phản thân còn lại đã có nghĩa ở Phần 3, nên chỉ tạo thẻ về sich và dạng động từ để không trùng thẻ nghĩa."), /* @__PURE__ */ React.createElement("li", null, "Ba mục ở 4.4 (sich vorstellen hai nghĩa, sich etw. waschen) trùng với R104, R105, R106: đã gộp, giữ cả hai câu ví dụ."), /* @__PURE__ */ React.createElement("li", null, "Tài liệu đầu không ghi cấp độ cho danh từ, tính từ và phần chia đuôi. 102 từ trong số đó có trong danh sách Goethe nên lấy cấp độ theo danh sách; phần còn lại để „Không ghi cấp độ“.")));
  }
  const NAV = [["dashboard", "Heute", "Hôm nay", "dash"], ["lernplan", "Lernplan", "Kế hoạch học", "plan"], ["grammatik", "Grammatik", "Ngữ pháp", "gram"], ["karten", "Meine Karteikarten", "Bộ thẻ", "cards", "Từ vựng"], ["lernen", "Lernen", "Học từ", "learn"], ["wortschatz", "Wortschatz", "Tra cứu", "book"], ["wiederholen", "Wiederholen", "Ôn tập", "rep", "Luyện tập"], ["pruefung", "Prüfung", "Kiểm tra", "exam"], ["fehler", "Fehlerliste", "Sổ lỗi", "err"], ["optionen", "Einstellungen", "Cài đặt", "set", ""]];
  // phone: five tabs at the bottom; the pages of one tab are linked at the top of the page
  const TABS = [["Hôm nay", "dash", ["dashboard"]], ["Lernplan", "plan", ["lernplan"]], ["Ngữ pháp", "gram", ["grammatik"]], ["Từ vựng", "cards", ["karten", "lernen", "wortschatz"]], ["Luyện tập", "rep", ["wiederholen", "pruefung", "fehler"]]];
  const gui = { store, useStore, APP, Say, Star, Chips, Bar, rich, pct };
  const Grammatik = window.Grammatik(gui);
  const Lernplan = window.Lernplan({ store, useStore, APP, Chips, Modal, Ic, pct, Quiz: Grammatik.Quiz, Trans: Grammatik.Trans, Review: Grammatik.Review, dueCount: () => APP.E.cards.filter((c) => isDue(store.P[c.id])).length });
  gui.award = Lernplan.award;
  function App() {
    useStore();
    const at = () => {
      const x = location.hash.slice(1).split("/")[0];
      return NAV.some((n) => n[0] === x) ? x : "dashboard";
    };
    const sub = () => location.hash.split("/")[1] || null;
    const [page, setPage] = useState(at), [arg, setArg] = useState(sub), [ses, setSes] = useState(null), [unit, setUnit] = useState(null), [none, setNone] = useState(null);
    const main = useRef();
    useEffect(() => {
      const f = () => {
        setPage(at());
        setArg(sub());
        setSes(null);
      };
      window.addEventListener("hashchange", f);
      return () => window.removeEventListener("hashchange", f);
    }, []);
    useEffect(() => {
      const r = document.documentElement;
      if (store.set.theme === "auto") r.removeAttribute("data-mode");
      else r.setAttribute("data-mode", store.set.theme);
    }, [store.set.theme]);
    useEffect(() => {
      if (page !== "grammatik" && page !== "lernplan" || arg) window.scrollTo(0, 0);
    }, [page, ses, arg]);
    const go = (p, a = null) => {
      setArg(a);
      setSes(null);
      setPage(p);
      if (location.hash.slice(1) !== p) history.replaceState(null, "", "#" + p);
    };
    const start = (o, extra) => {
      const m = MODES.find((x) => x.id === (o.mode || "devi"));
      const S = store.set;
      const style = o.style || (S.style !== "auto" && !["mc", "write"].includes(m.id) ? S.style : m.style);
      const cards = o.cards || filterCards(o.f || { ...F0, lv: S.levels }, facOf(m));
      const B = buildQueue(cards, { size: o.size || S.size, newLeft: o.free ? 999 : newLeft() + (extra || 0), order: S.order, facOrder: facList(m).length ? ["mc", "write", "mix"].includes(m.id) ? null : facList(m) : null, ahead: !!o.review });
      if (!B.q.length) {
        setNone({ o, B });
        return;
      }
      setNone(null);
      setUnit(null);
      setSes({ key: Date.now(), o, title: o.title || `${m.de}`, q: B.q, style });
    };
    const due = APP.E.cards.filter((c) => isDue(store.P[c.id])).length;
    const group = TABS.find((x) => x[2].includes(page)) || ["", "", []];
    const P = { dashboard: Dashboard, lernplan: Lernplan, karten: Decks, grammatik: Grammatik, lernen: Learn, wiederholen: Review, pruefung: Exam, fehler: Errors, wortschatz: Words, optionen: Settings }[page];
    return /* @__PURE__ */ React.createElement("div", { className: "app" }, /* @__PURE__ */ React.createElement("nav", { className: "side", "aria-label": "Menü" }, React.createElement("p", { className: "logo", lang: "de" }, "Deutsch lernen"), NAV.map(([id, de, vi, ic, head]) => React.createElement(React.Fragment, { key: id }, head !== void 0 && React.createElement("p", { className: "navh" }, head), React.createElement("button", { type: "button", className: page === id && !ses ? "on" : "", "aria-current": page === id ? "page" : void 0, onClick: () => go(id) }, React.createElement(Ic, { n: ic }), React.createElement("span", null, de, React.createElement("small", null, vi)), id === "wiederholen" && due > 0 && React.createElement("em", null, due)))), /* @__PURE__ */ React.createElement("p", { className: "sync " + store.cloud }, store.cloud === "ok" ? "Đã lưu theo tài khoản" : store.cloud === "wait" ? "Đang kết nối…" : window.SYNC && store.cloud === "retry" ? "Chờ mạng để đồng bộ" : store.local ? "Lưu trong trình duyệt" : "Chưa lưu bền vững")), !ses && React.createElement("header", { className: "mbar" }, React.createElement("b", { lang: "de" }, "Deutsch lernen"), React.createElement("button", { type: "button", className: "ic", "aria-label": "Cài đặt", "aria-current": page === "optionen" ? "page" : void 0, onClick: () => go("optionen") }, React.createElement(Ic, { n: "set" }))), /* @__PURE__ */ React.createElement("main", { ref: main }, !ses && group[2].length > 1 && React.createElement("div", { className: "sub-nav", role: "group", "aria-label": group[0] }, group[2].map((id) => React.createElement("button", { type: "button", key: id, "aria-current": page === id ? "page" : void 0, onClick: () => go(id) }, NAV.find((x) => x[0] === id)[2]))), store.cloud === "none" && !store.local && /* @__PURE__ */ React.createElement("p", { className: "warn top" }, "Trang này không có nơi lưu bền vững. Tiến độ sẽ mất khi đóng trang; hãy xuất JSON ở Einstellungen."), ses ? /* @__PURE__ */ React.createElement(Session, { key: ses.key, title: ses.title, queue: ses.q, style: ses.style, home: ses.o.from ? "Về buổi học" : null, done: () => {
      go(ses.o.from || "dashboard", ses.o.arg || null);
      if (ses.o.arg) history.replaceState(null, "", "#" + ses.o.from + "/" + ses.o.arg);
    }, restart: () => start(ses.o) }) : /* @__PURE__ */ React.createElement(P, { key: page + (arg || ""), go, start, focus: arg, show: setUnit })), !ses && React.createElement("nav", { className: "tabbar", "aria-label": "Menü chính" }, TABS.map((x) => React.createElement("button", { type: "button", key: x[0], className: x === group ? "on" : "", "aria-current": x === group ? "page" : void 0, onClick: () => go(x[2][0]) }, React.createElement(Ic, { n: x[1] }), React.createElement("span", null, x[0]), x[2].includes("wiederholen") && due > 0 && React.createElement("em", null, due > 99 ? "99+" : due)))), unit && /* @__PURE__ */ React.createElement(UnitModal, { u: unit, close: () => setUnit(null), start }), none && /* @__PURE__ */ React.createElement(Modal, { title: "Không còn thẻ để học lúc này", close: () => setNone(null) }, /* @__PURE__ */ React.createElement("p", null, none.B.fresh ? "Bạn đã học đủ số từ mới của hôm nay và không có thẻ đến hạn trong lựa chọn này." : none.B.rest ? "Mọi thẻ trong lựa chọn này đã học và chưa đến hạn." : "Không có thẻ nào khớp với chế độ và bộ lọc đã chọn."), /* @__PURE__ */ React.createElement("div", { className: "row" }, none.B.fresh > 0 && /* @__PURE__ */ React.createElement("button", { type: "button", className: "btn", onClick: () => start(none.o, 10) }, "Học thêm 10 từ mới"), none.B.rest > 0 && /* @__PURE__ */ React.createElement("button", { type: "button", className: "btn ghost", onClick: () => start({ ...none.o, review: true }) }, "Ôn trước hạn"), /* @__PURE__ */ React.createElement("button", { type: "button", className: "btn ghost", onClick: () => setNone(null) }, "Đóng"))));
  }
  class Guard extends React.Component {
    constructor(p) {
      super(p);
      this.state = { e: null };
    }
    static getDerivedStateFromError(e) {
      return { e };
    }
    render() {
      return this.state.e ? /* @__PURE__ */ React.createElement("div", { className: "boot" }, /* @__PURE__ */ React.createElement("h1", null, "Có lỗi khi hiển thị"), /* @__PURE__ */ React.createElement("p", null, String(this.state.e.message)), /* @__PURE__ */ React.createElement("p", null, "Tiến độ đã lưu không bị ảnh hưởng. Tải lại trang để tiếp tục."), /* @__PURE__ */ React.createElement("button", { type: "button", className: "btn", onClick: () => location.reload() }, "Tải lại")) : this.props.children;
    }
  }
  (async () => {
    const el = document.getElementById("root");
    try {
      const [u, g, l, w] = await Promise.all(["units.json", "grammar.json", "lessons.json", "wortschatz.json"].map(async (f) => {
        const r = await fetch(f);
        if (!r.ok) throw new Error(f + " " + r.status);
        return r.json();
      }));
      APP.E = Eng.Engine(Eng.withWords(u, w));
      APP.G = g;
      APP.L = l;
      await (window.NATIVE_READY || Promise.resolve());
      store.boot();
      voice.boot();
      ReactDOM.createRoot(el).render(/* @__PURE__ */ React.createElement(Guard, null, /* @__PURE__ */ React.createElement(App, null)));
      const bye = () => {
        store.localNow();
        store.flush();
      };
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "hidden") bye();
      });
      window.addEventListener("pagehide", bye);
      window.__app = { store, APP };
    } catch (e) {
      el.innerHTML = '<div class="boot"><h1>Không tải được dữ liệu</h1><p></p><button class="btn" onclick="location.reload()">Tải lại</button></div>';
      el.querySelector("p").textContent = e.message;
    }
  })();
})();
