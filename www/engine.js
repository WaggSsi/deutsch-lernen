/* Bộ máy câu hỏi, chấm đáp án và lặp lại ngắt quãng. Không phụ thuộc giao diện. */
(function (root) {
'use strict';
const KN = { A: 'Akkusativ', D: 'Dativ', G: 'Genitiv', N: 'Nominativ' };
const KS = { A: 'Akk.', D: 'Dat.', G: 'Gen.', N: 'Nom.' };
const GN = { M: 'Maskulin', F: 'Feminin', N: 'Neutrum', P: 'Plural' };
const LV = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const DTN = { schwach: 'Schwache Deklination (sau mạo từ xác định)', gemischt: 'Gemischte Deklination (sau ein-, kein-, mein-)', stark: 'Starke Deklination (không có mạo từ)' };

/* ---- dạng câu hỏi ---- */
const F = {
  m:  { de: 'Bedeutung', vi: 'Nghĩa tiếng Việt', err: 'mean' },
  r:  { de: 'Vietnamesisch → Deutsch', vi: 'Nhớ từ tiếng Đức', err: 'mean' },
  d:  { de: 'Unterschied', vi: 'Phân biệt, so sánh', err: 'mean' },
  p:  { de: 'Präposition zum Verb', vi: 'Giới từ của động từ', err: 'prep' },
  c2: { de: 'Zwei Präpositionen', vi: 'Hai giới từ trong câu', err: 'prep' },
  k:  { de: 'Kasus nach der Präposition', vi: 'Cách sau giới từ', err: 'kasus' },
  s:  { de: 'Kasus von sich', vi: 'Cách của đại từ phản thân', err: 'refl' },
  o:  { de: 'Kasus der Person', vi: 'Cách của tân ngữ chỉ người', err: 'kasus' },
  kd: { de: 'Kasus erkennen', vi: 'Nhận ra cách của cụm danh từ', err: 'kasus' },
  f:  { de: 'Form des Pronomens', vi: 'Dạng của đại từ phản thân', err: 'refl' },
  gp: { de: 'Lücke: Präposition', vi: 'Điền giới từ', err: 'prep' },
  gs: { de: 'Lücke: Reflexivpronomen', vi: 'Điền đại từ phản thân', err: 'refl' },
  ga: { de: 'Lücke: Artikel', vi: 'Điền mạo từ', err: 'kasus' },
  gv: { de: 'Lücke: Verb', vi: 'Điền động từ', err: 'form' },
  e:  { de: 'Lücke: Adjektivendung', vi: 'Điền đuôi tính từ', err: 'ending' },
  a:  { de: 'Artikel', vi: 'Giống của danh từ', err: 'genus' },
  pl: { de: 'Plural', vi: 'Dạng số nhiều', err: 'plural' },
  ko: { de: 'Komparativ', vi: 'So sánh hơn', err: 'form' },
  su: { de: 'Superlativ', vi: 'So sánh nhất', err: 'form' },
  wc: { de: 'Wortart', vi: 'Từ loại', err: 'mean' },
  pf: { de: 'Perfekt', vi: 'Dạng Perfekt', err: 'form' },
  fx: { de: 'Fehler finden', vi: 'Tìm và sửa lỗi', err: 'ending' },
};
const ERR = { prep: 'Sai giới từ', kasus: 'Sai Akkusativ/Dativ', refl: 'Sai đại từ phản thân', genus: 'Sai giống danh từ', plural: 'Sai số nhiều', ending: 'Sai đuôi tính từ', spell: 'Sai chính tả', mean: 'Chưa nhớ nghĩa hoặc cấu trúc', form: 'Sai dạng từ, vị trí tiền tố' };
const MODES = [
  { id: 'devi', n: 1, de: 'Deutsch → Vietnamesisch', vi: 'Nhìn tiếng Đức, nhớ nghĩa', fac: ['m', 'd', 'wc'], style: 'flip' },
  { id: 'vide', n: 2, de: 'Vietnamesisch → Deutsch', vi: 'Nhìn nghĩa, nhớ tiếng Đức', fac: ['r'], style: 'flip' },
  { id: 'prep', n: 3, de: 'Präposition Training', vi: 'Giới từ đi với động từ', fac: ['p', 'c2'], style: 'flip' },
  { id: 'kasus', n: 4, de: 'Kasus Training', vi: 'Akkusativ, Dativ hay Genitiv', fac: ['k', 's', 'o', 'kd', 'f'], style: 'choice' },
  { id: 'luecke', n: 5, de: 'Lückentext', vi: 'Điền từ vào câu', fac: ['gp', 'gs', 'ga', 'gv', 'e'], style: 'flip' },
  { id: 'mc', n: 6, de: 'Multiple Choice', vi: 'Trắc nghiệm bốn đáp án', fac: null, style: 'choice' },
  { id: 'write', n: 7, de: 'Schreibtraining', vi: 'Gõ đáp án bằng bàn phím', fac: null, style: 'type' },
  { id: 'exam', n: 8, de: 'Prüfung', vi: 'Bài kiểm tra tổng hợp', fac: null, style: 'exam' },
];
const NOCHOICE = new Set(['d', 'fx']);
const NOTYPE = new Set(['m', 'd', 'wc', 'fx', 'k', 's', 'o', 'kd']);

/* ---- giới từ tương đương trong chính câu ví dụ (cả hai đều đúng) ---- */
const ALT = { V83: ['um'], V112: ['für'], V80: ['um'], V65: ['um'], V223: ['bei'], V201: ['mit dem', 'mit'], V161: ['unter'], V184: ['von'] };
/* giới từ khác cũng có thể đúng ngoài tài liệu: không dùng làm phương án nhiễu */
const ALSO = { freuen: 'an', sprechen: 'für gegen zu von über', reden: 'mit zu über von', erzählen: 'über', leiden: 'durch wegen unter', lachen: 'mit', träumen: 'über', hören: 'über auf mit', wissen: 'um von', diskutieren: 'um', streiten: 'für um', arbeiten: 'für mit an in', entschuldigen: 'wegen', ärgern: 'an mit', beschweren: 'wegen', stören: 'an', warten: 'mit bei', informieren: 'von', berichten: 'aus zu von', 'an|fangen': 'bei zu', beginnen: 'bei', denken: 'von', verhandeln: 'um', schimpfen: 'über auf', protestieren: 'wegen mit', bemühen: 'für', jammern: 'um wegen', klagen: 'auf gegen um bei', stammen: 'von', schützen: 'gegen', fliehen: 'aus von zu', zittern: 'um für', wählen: 'in', passen: 'auf in', führen: 'auf in', übersetzen: 'aus', unterscheiden: 'durch', sterben: 'durch bei', streiken: 'gegen', engagieren: 'in', ersetzen: 'mit', eignen: 'zu als', dienen: 'als bei', verabschieden: 'mit bei', fahren: 'in auf', versichern: 'mit', interessieren: 'an', begeistern: 'an', benutzen: 'zu als bei mit', 'an|melden': 'für in', entscheiden: 'auf nach', bewerben: 'an in mit um für', 'ein|laden': 'in auf', telefonieren: 'über nach', schämen: 'vor wegen über', erkennen: 'durch', verletzen: 'durch mit bei', liefern: 'in', machen: 'aus für', bringen: 'in', entwickeln: 'aus', leben: 'mit für in', ernähren: 'mit', erholen: 'bei in', gelten: 'bei', richten: 'an gegen', verlangen: 'für', urteilen: 'über', täuschen: 'über mit', irren: 'mit über', 'an|kommen': 'an in mit', 'heraus|kommen': 'aus', halten: 'mit', wenden: 'gegen mit', verraten: 'über', einigen: 'über mit', bürgen: 'mit bei', stehen: 'zu auf', spielen: 'mit für gegen', trauern: 'über', beeilen: 'mit bei', befreien: 'aus von', kämpfen: 'um mit', erkundigen: 'über', schreiben: 'für', 'teil|nehmen': 'bei', forschen: 'über nach', appellieren: 'zu', 'ab|hängen': 'mit', vergleichen: 'zu', aufmerksam: '', riechen: 'aus', stinken: 'aus', suchen: 'in', verstecken: 'in', warnen: 'wegen', basieren: 'in', sorgen: 'wegen um', bangen: 'wegen', 'auf|regen': 'wegen', wundern: 'wegen', 'um|drehen': 'zu', beben: 'aus', 'ein|treten': 'für', 'aus|geben': 'in', haften: 'mit an', fehlt: 'in', 'vorbei|fahren': 'bei', 'vorbei|gehen': 'bei' };
const CON = { am: 'an dem', ans: 'an das', im: 'in dem', ins: 'in das', zum: 'zu dem', zur: 'zu der', vom: 'von dem', beim: 'bei dem' };

/* ---- tiện ích ---- */
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const wordRe = (w, fl) => new RegExp('(?<![\\wäöüßÄÖÜ])' + esc(w) + '(?![\\wäöüßÄÖÜ])', fl);
const gapFirst = (s, w) => s.replace(wordRe(w), '___');
const gapLast = (s, w) => { let i = -1, m; const r = wordRe(w, 'g'); while ((m = r.exec(s))) i = m.index; return i < 0 ? s : s.slice(0, i) + '___' + s.slice(i + w.length); };
const fold = s => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/ß/g, 'ss');
const tidy = s => (s || '').normalize('NFC').replace(/[‘’]/g, "'").replace(/\s+/g, ' ').replace(/[.,!?;:…"„“”]+/g, ' ').replace(/\s+/g, ' ').trim();
const lc = s => s.toLowerCase();
function lev(a, b) { const m = a.length, n = b.length; let p = Array.from({ length: n + 1 }, (_, i) => i); for (let i = 1; i <= m; i++) { const c = [i]; for (let j = 1; j <= n; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; } return p[n]; }
const shuffle = (a, rnd) => { a = a.slice(); rnd = rnd || Math.random; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const uniq = a => [...new Set(a)];
const gloss = s => uniq(lc(s.replace(/\([^)]*\)/g, ' ')).split(/[,;]/).map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean));
/* chữ để đọc thành tiếng: bỏ ký hiệu, đọc đầy đủ jmdn./jmdm./etw. */
function speakText(s) {
  return (s || '').replace(/\(([^)]*)\)/g, (m, x) => /^(jmd|etw)/.test(x) ? x : '').replace(/[|‡*]/g, '').replace(/\+\s*(Akk|Dat|Gen|Nom)\./g, '').replace(/\b(Akk|Dat|Gen|Nom)\./g, '')
    .replace(/jmdn\.\s*\/\s*etw\./g, 'jemanden oder etwas').replace(/jmdn\./g, 'jemanden').replace(/jmdm\./g, 'jemandem').replace(/etw\./g, 'etwas').replace(/[_/]+/g, ' ').replace(/\s+/g, ' ').trim();
}

/* word lists (wortschatz.json): turns the short records into units; words that units.json already has get a level instead of a second card */
const WL = { A1: ['09', 'Goethe A1'], A2: ['10', 'Goethe A2'], B1: ['11', 'Goethe B1'], B2: ['12', 'deutsch üben B2'] };
const THEMES = { A: ['Soziale Kontakte', 'giao tiếp, thông tin cá nhân'], B: ['Persönliche Beziehungen', 'quan hệ cá nhân, trò chuyện'], C: ['Wohnen und Alltag', 'nhà ở, đời sống'], D: ['Gesundheit und Ernährung', 'sức khoẻ, ăn uống'], E: ['Lernen und Arbeiten', 'học tập, công việc'], F: ['Medien und Freizeit', 'truyền thông, giải trí'], G: ['Mobilität und Reisen', 'đi lại, du lịch'], H: ['Natur und Umwelt', 'thiên nhiên, môi trường'], I: ['Behörden und Bank', 'cơ quan, ngân hàng, dịch vụ'], J: ['Politik und Gesellschaft', 'chính trị, xã hội'] };
function withWords(units, w) {
  const old = units.map(u => { const k = w.known[u.id]; return k ? { ...u, wl: k[0], th: k[1], lvl: u.lvl || k[0] } : u; });
  return [...old, ...w.units.map(u => ({ ...u, nw: 1, deck: WL[u.wl][0], lvl: u.wl, src: WL[u.wl][1] }))];
}
/* a word without the parts that are optional when typing */
const bareWord = s => s.replace(/\([^)]*\)/g, ' ').replace(/[-…]+(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim();

function Engine(units) {
  const by = {}; units.forEach(u => { by[u.id] = u; });
  const V = units.filter(u => u.kind === 'verb'), R = units.filter(u => u.kind === 'refl');
  const verbs = units.filter(u => ['verb', 'refl', 'contrast'].includes(u.kind));
  const vByInf = {}; V.forEach(v => { (vByInf[v.inf] = vByInf[v.inf] || []).push(v); });
  const inGroup = {}; units.filter(u => u.kind === 'group').forEach(g => g.rows.forEach(r => (inGroup[r.ref] = inGroup[r.ref] || []).push(g)));
  const bare = r => r.kind === 'refl' && !r.links;
  /* cấu trúc viết gọn */
  const full = u => u.kind === 'verb' ? u.de + ' ' + u.prep + (u.prep === 'als' ? '' : ' + ' + KS[u.pc]) : u.kind === 'noun' ? (u.art + ' ' + u.de) : u.kind === 'contrast' ? u.struct : u.kind === 'combo' ? `${u.de} ${u.prep} + ${KS[u.pc]} ${u.prep2} + ${KS[u.pc2]}` : u.de || u.ex;
  /* nghĩa trùng nhau -> chấp nhận cả hai, không làm phương án nhiễu cho nhau */
  const gl = {}; units.forEach(u => { if (u.vi) gl[u.id] = gloss(u.vi); });
  const share = (a, b) => a.id !== b.id && gl[a.id] && gl[b.id] && (gl[a.id].some(x => gl[b.id].some(y => x === y || (x.length > 6 && y.includes(x)) || (y.length > 6 && x.includes(y)))));
  const same = {}; const mean = units.filter(u => u.vi && u.kind !== 'wclass');
  const vset = new Set(verbs), long = mean.filter(u => !u.nw);
  long.forEach(a => { same[a.id] = long.filter(b => share(a, b) && (a.kind === b.kind || (vset.has(a) && vset.has(b)))); });
  /* the word lists are too long to compare every pair: look the glosses up instead (equal, or one contained in the other as whole words) */
  const gi = {}, put = (k, u) => { (gi[k] = gi[k] || new Set()).add(u); }, parts = g => { const t = g.split(' '), L = []; for (let i = 0; i < t.length; i++) for (let j = i + 1; j <= t.length; j++) { const x = t.slice(i, j).join(' '); if (x.length > 6 && x !== g) L.push(x); } return L; };
  mean.forEach(u => gl[u.id].forEach(g => put(g, u)));
  const link = (a, b) => { if (a !== b && (a.nw || b.nw) && a.kind === b.kind) { const x = same[a.id] = same[a.id] || [], y = same[b.id] = same[b.id] || []; if (!x.includes(b)) x.push(b); if (!y.includes(a)) y.push(a); } };
  mean.forEach(a => { same[a.id] = same[a.id] || []; gl[a.id].forEach(g => { gi[g].forEach(b => link(a, b)); parts(g).forEach(x => gi[x] && gi[x].forEach(b => link(a, b))); }); });
  /* other words with exactly the same meaning also count as right when typing */
  const twins = u => u.nw ? same[u.id].filter(b => gl[u.id].some(g => gl[b.id].includes(g))) : [];
  const PAIRS = [['V211', 'V213'], ['V151', 'V153'], ['V179', 'V181'], ['V168', 'V172'], ['V252', 'V253'], ['V49', 'V56'], ['V161', 'V167'], ['V78', 'V105'], ['V124', 'V135'], ['V61', 'V244'], ['V292', 'V293'], ['R18', 'R19']];
  const equal = {}; units.forEach(u => { equal[u.id] = []; }); PAIRS.forEach(([a, b]) => { equal[a].push(by[b]); equal[b].push(by[a]); if (same[a] && !same[a].includes(by[b])) { same[a].push(by[b]); same[b].push(by[a]); } });
  const viFront = s => s.replace(/ \((thường dùng|ít dùng)[^)]*\)/, '');
  const head = u => u.kind === 'word' ? bareWord(u.de).replace(/^sich /, '') || u.de : u.kind === 'noun' || u.kind === 'adj' ? u.de : u.inf.replace('|', '');
  const hintOf = u => { const h = head(u), o = same[u.id].map(head).filter(x => x !== h); let n = 1; while (n < h.length && o.some(x => x.slice(0, n) === h.slice(0, n))) n++; return h.slice(0, Math.min(n, 4)) + '…'; };

  /* ---- mỗi đơn vị có những dạng thẻ nào ---- */
  const decl = units.filter(u => u.kind === 'decl'); const phr = {}; decl.forEach(u => { (phr[u.ex] = phr[u.ex] || new Set()).add(u.ck); });
  const artAfter = u => { if (u.kind !== 'verb' && u.kind !== 'contrast') return null; if (!u.prep || !u.ex || u.prep === 'als') return null; const m = u.ex.match(new RegExp('(?<![\\wäöüß])' + esc(u.hl) + ' (der|die|das|den|dem) ', '')); return m && m[1]; };
  function facets(u) {
    switch (u.kind) {
      case 'verb': { const f = ['m', 'r', 'p', 'k']; if (u.person) f.push('o'); f.push('gp'); if (artAfter(u)) f.push('ga'); f.push('gv'); return f; }
      case 'refl': { const f = bare(u) ? ['m', 'r', 's'] : ['s']; if (/^(mich|dich|mir|dir|uns|euch)$/i.test(u.hl)) f.push('gs'); f.push('gv'); return f; }
      case 'contrast': { const f = ['m', 'r']; if (u.prep) f.push('ga'); f.push('gv'); return f; }
      case 'combo': return ['c2'];
      case 'multi': case 'group': return ['d'];
      case 'adj': return ['m', 'r', ...(u.comp ? ['ko'] : []), ...(u.sup ? ['su'] : [])];
      case 'wclass': return ['wc'];
      case 'noun': return ['m', 'r', 'a', ...(u.plural && u.plural[0] !== '(' && !u.plonly ? ['pl'] : [])];
      case 'word': return ['m', 'r', ...(u.pf ? ['pf'] : [])];
      case 'decl': return phr[u.ex].size === 1 ? ['e', 'kd'] : ['e'];
      case 'time': case 'sent': return ['e'];
      case 'fix': return ['fx'];
      case 'pron': return ['f'];
    }
    return [];
  }
  const cards = []; const cby = {};
  units.forEach(u => facets(u).forEach(f => { const c = { id: u.id + ':' + f, u, f }; cards.push(c); cby[c.id] = c; }));

  /* ---- deck và bộ nhỏ ---- */
  const isRefl = u => u.kind === 'refl' || u.kind === 'pron' || ((u.kind === 'verb') && !!u.rid);
  const P_ = (c, p) => u => u.kind === 'verb' && u.pc === c && u.prep === p;
  const inSub = s => u => units5[s] && units5[s].has(u.id);
  const units5 = {}; units.filter(u => u.kind === 'group').forEach(g => { const s = units5[g.sub] = units5[g.sub] || new Set(); s.add(g.id); g.rows.forEach(r => s.add(r.ref)); });
  const in5 = new Set(); Object.values(units5).forEach(s => s.forEach(x => in5.add(x)));
  const DECKS = [
    { id: '01', de: 'Reflexive Verben', vi: 'Động từ phản thân', src: 'Phần 2, trang 3–11', t: isRefl, subs: [
      ['Echte reflexive Verben', 'phản thân thực sự', u => isRefl(u) && u.rt === 'E'], ['Reflexiv verwendete Verben', 'được dùng phản thân', u => isRefl(u) && u.rt === 'R'],
      ['Reflexivpronomen im Akkusativ', 'sich ở Akk.', u => isRefl(u) && u.kind !== 'pron' && u.rc === 'A'], ['Reflexivpronomen im Dativ', 'sich ở Dat.', u => isRefl(u) && u.kind !== 'pron' && u.rc === 'D'],
      ['Mit Präposition', 'đi với giới từ', u => u.kind === 'verb' && !!u.rid || u.kind === 'refl' && !!u.links], ['Ohne feste Präposition', 'không cần giới từ cố định', bare], ['Reflexivpronomen: Tabelle', 'bảng đại từ', u => u.kind === 'pron']] },
    { id: '02', de: 'Verben mit Präposition + Akkusativ', vi: 'Động từ + giới từ + Akk.', src: 'Phần 3.1, trang 13–22', t: u => u.deck === '02', subs: ['an', 'auf', 'über', 'für', 'um', 'gegen', 'in', 'durch'].map(p => [p + ' + Akk.', '', P_('A', p)]) },
    { id: '03', de: 'Verben mit Präposition + Dativ', vi: 'Động từ + giới từ + Dat.', src: 'Phần 3.2, trang 23–33', t: u => u.deck === '03', subs: ['an', 'auf', 'aus', 'bei', 'mit', 'nach', 'von', 'vor', 'zu', 'in', 'unter'].map(p => [p + ' + Dat.', '', P_('D', p)]) },
    { id: '04', de: 'Besondere Verbstrukturen', vi: 'Cấu trúc đặc biệt', src: 'Phần 3.3, trang 34–37', t: u => u.deck === '04' || !!u.person && u.kind === 'verb', subs: [
      ['wegen + Genitiv', '', u => u.kind === 'verb' && u.prep === 'wegen'], ['Strukturen mit als', 'cấu trúc với als', u => u.kind === 'verb' && u.prep === 'als'], ['Mehrere Ergänzungen', 'có thêm tân ngữ chỉ người', u => u.kind === 'verb' && !!u.person],
      ['Zwei Präpositionen', 'hai giới từ cùng lúc', u => u.kind === 'combo'], ['Mehrere Präpositionen, andere Bedeutung', 'nhiều giới từ, đổi nghĩa', u => u.kind === 'multi']] },
    { id: '05', de: 'Verwechslungsfähige Verben', vi: 'Cấu trúc dễ nhầm lẫn', src: 'Phần 4, trang 38–47', t: u => in5.has(u.id), subs: Object.keys(units5).map((s, i) => [s, ['mười nhóm trọng tâm', 'khác giới từ, khác Kasus', 'nghĩa gần giống', 'phản thân và không phản thân', 'người ở Akk. hay Dat.'][i], inSub(s)]) },
    { id: '06', de: 'Adjektive', vi: 'Tính từ', src: 'Phần 5, trang 48–49', t: u => u.deck === '06', subs: [...uniq(units.filter(u => u.kind === 'adj').map(u => u.sub)).map(s => { const m = s.match(/^(.+) \((.+)\)$/); return [m[2], m[1].toLowerCase(), u => u.kind === 'adj' && u.sub === s]; }), ['Unregelmäßig und mit Umlaut', 'bất quy tắc', u => u.kind === 'adj' && !!u.irr], ['Keine gewöhnlichen Adjektive', 'từ hạn định, từ loại khác', u => u.kind === 'wclass']] },
    { id: '07', de: 'Nomen', vi: 'Danh từ', src: 'Phần 6, trang 50–52', t: u => u.deck === '07', subs: [['Maskulin – der', '', u => u.kind === 'noun' && u.art === 'der'], ['Feminin – die', '', u => u.kind === 'noun' && u.art === 'die' && !u.plonly], ['Neutrum – das', '', u => u.kind === 'noun' && u.art === 'das'], ['Nur Plural', 'chỉ dùng số nhiều', u => u.kind === 'noun' && !!u.plonly]] },
    { id: '08', de: 'Adjektivdeklination', vi: 'Chia đuôi tính từ', src: 'Phần 7, trang 53–55', t: u => u.deck === '08', subs: [['Schwache Deklination', 'sau der, die, das', u => u.dt === 'schwach'], ['Gemischte Deklination', 'sau ein-, kein-, mein-', u => u.dt === 'gemischt'], ['Starke Deklination', 'không có mạo từ', u => u.dt === 'stark'],
      ...['N', 'A', 'D', 'G'].map(k => [KN[k], '', u => u.deck === '08' && u.ck === k]), ['Zeitangaben', 'letzt-, nächst-, dies-, jed-, ganz-', u => u.kind === 'time'], ['Typische Fehler', 'lỗi hay gặp', u => u.kind === 'fix']] },
    ...['A1', 'A2', 'B1'].map(l => ({ id: WL[l][0], de: 'Wortschatz ' + l, vi: 'Từ vựng ' + l, src: 'Goethe-Zertifikat ' + l + ', Wortliste', t: u => u.wl === l, subs: [
      ['Nomen – der', 'danh từ giống đực', u => u.kind === 'noun' && u.art === 'der'], ['Nomen – die', 'danh từ giống cái', u => u.kind === 'noun' && u.art === 'die' && !u.plonly], ['Nomen – das', 'danh từ giống trung', u => u.kind === 'noun' && u.art === 'das'], ['Nomen – nur Plural', 'chỉ dùng số nhiều', u => u.kind === 'noun' && !!u.plonly],
      ['Verben', 'động từ', u => u.c === 'V'], ['Adjektive, Adverbien und andere Wörter', 'tính từ, trạng từ và từ khác', u => u.c === 'A' || u.kind === 'adj']] })),
    { id: '12', de: 'Wortschatz B2', vi: 'Từ vựng B2', src: 'deutsch üben: Wortschatz & Grammatik B2', t: u => u.wl === 'B2', subs: Object.keys(THEMES).map(k => [...THEMES[k], u => u.th === k]) },
  ];
  DECKS.forEach(d => { d.subs = d.subs.map(([de, vi, t], i) => ({ id: d.id + '.' + (i + 1), de, vi, t })); d.units = units.filter(d.t); d.subs.forEach(s => { s.units = d.units.filter(s.t); }); d.ids = new Set(d.units.map(u => u.id)); });

  /* ---- mặt trước ---- */
  const vgGap = u => { let s = u.ex; if (u.vg.length === 2) { s = gapLast(s, u.vg[1]); } return gapFirst(s, u.vg[0]); };
  const multiPrep = u => (vByInf[u.inf] || []).length > 1 || (u.rid && (by[u.rid].links || []).length > 1);
  function cue(c) {
    const u = c.u, f = c.f;
    switch (f) {
      case 'm':
        if (u.kind === 'noun') return { main: u.de, ask: ['Artikel?', 'Plural?', 'Bedeutung?'] };
        if (u.kind === 'adj') return { main: u.de, ask: ['Bedeutung?', ...(u.comp ? ['Komparativ?', 'Superlativ?'] : [])] };
        return { main: full(u), ask: ['Bedeutung?'] };
      case 'pf': return { main: u.de, sub: viFront(u.vi), ask: ['Perfekt (er, sie, es)?'] };
      case 'r': return { main: viFront(u.vi), lang: 'vi', ask: [u.kind === 'noun' ? 'Nomen mit Artikel?' : u.kind === 'adj' ? 'Adjektiv?' : u.kind === 'verb' ? 'Verb + Präposition + Kasus?' : u.kind === 'word' ? { V: 'Verb?', P: 'Wendung?', A: 'Wort?' }[u.c] : 'Verb?'], hint: 'Bắt đầu bằng „' + hintOf(u) + '“' };
      case 'd': return u.kind === 'multi' ? { main: u.de, ask: [`Đi với những giới từ nào, nghĩa khác nhau ra sao? (${u.refs.length} cấu trúc)`] } : { main: u.de, ask: ['Khác nhau như thế nào?'] };
      case 'p': return { main: u.de + ' ___', sub: viFront(u.vi), ctx: multiPrep(u) ? gapFirst(u.ex, u.hl) : null, ask: [u.prep === 'als' ? 'Từ nối nào?' : 'Welche Präposition?'] };
      case 'c2': { let s = u.ex; tokens2(u).forEach(t => { s = gapFirst(s, t); }); return { main: s, sub: u.exvi, ask: [u.de + ': hai giới từ nào?'] }; }
      case 'k': return { main: `${u.de} ${u.prep} + ?`, sub: viFront(u.vi), ask: [u.prep === 'als' ? 'Danh từ sau als ở cách nào?' : 'Danh từ sau giới từ ở cách nào?'] };
      case 's': return { main: u.oc ? u.de : u.verb, sub: viFront(u.vi), ask: ['sich ở cách nào?'] };
      case 'o': return { main: u.de.replace(/\(?jmd[nm]\.\)?/, '(jemand)') + ' ' + u.prep, sub: viFront(u.vi), ask: ['Người chịu tác động ở cách nào?'] };
      case 'kd': return { main: u.ex, ask: ['Welcher Kasus?'] };
      case 'f': return { main: u.de, ask: [`Reflexivpronomen im ${KN[u.rc]}?`] };
      case 'gp': return { main: gapFirst(u.ex, u.hl), sub: `${u.de}: ${viFront(u.vi)}`, tr: u.exvi, ask: ['Điền giới từ (đúng dạng trong câu)'] };
      case 'gs': return { main: gapFirst(u.ex, u.hl), sub: u.de, tr: u.exvi, ask: ['Điền đại từ phản thân'] };
      case 'ga': return { main: u.ex.replace(new RegExp('(?<![\\wäöüß])' + esc(u.hl) + ' ' + artAfter(u) + ' '), u.hl + ' ___ '), sub: viFront(u.vi), tr: u.exvi, ask: ['Điền mạo từ xác định (bestimmter Artikel)'] };
      case 'gv': return { main: vgGap(u), sub: `${u.de.replace(/^es geht jmdm\.$/, 'es geht')} – ${u.vt}`, tr: u.exvi, ask: [u.vg.length === 2 ? 'Điền động từ và tiền tố tách' : 'Điền động từ'] };
      case 'e': return { main: gapWord(u), sub: u.kind === 'sent' ? null : u.kind === 'time' ? 'Cụm chỉ thời gian' : `${KN[u.ck]}, ${GN[u.g]}`, tr: u.exvi, extra: !!u.sup_ex, ask: ['Đuôi tính từ?'] };
      case 'a': return { main: u.de, ask: ['der, die oder das?'] };
      case 'pl': return { main: u.art + ' ' + u.de, ask: ['Plural?'], noColor: true };
      case 'ko': return { main: u.de, sub: viFront(u.vi), ask: ['Komparativ?'] };
      case 'su': return { main: u.de, sub: viFront(u.vi), ask: ['Superlativ?'] };
      case 'wc': return { main: u.de, ask: ['Welche Wortart?'] };
      case 'fx': return { main: u.de, ask: ['Sai ở đâu? Sửa lại cho đúng.'] };
    }
  }
  function gapWord(u) { return u.ex.replace(u.word, u.word.slice(0, -u.hl.length) + '___'); }
  function tokens2(u) { const t = u.ex.match(/[\wäöüßÄÖÜ]+/g); const pick = (p, from) => { for (let i = from; i < t.length; i++) { const w = t[i]; if (w === p || (CON[w] && CON[w].split(' ')[0] === p)) return i; } return -1; }; const ps = u.prep2.split('/'); const p1 = u.prep.split('/')[0]; const i = pick(p1, 1); let j = -1; for (const p of ps) { j = pick(p, i + 1); if (j > 0) break; } return [t[i], t[j]]; }

  /* ---- đáp án chuẩn ---- */
  const supForms = s => { const m = s.match(/^(.*)\(e\)(.*)$/); return m ? [m[1] + 'e' + m[2], m[1] + m[2]] : [s]; };
  function answer(c) {
    const u = c.u;
    switch (c.f) {
      case 'm': return u.vi;
      case 'r': return full(u);
      case 'p': return u.prep;
      case 'k': return KN[u.pc];
      case 's': return KN[u.rc];
      case 'o': return KN[u.person];
      case 'kd': return KN[u.ck];
      case 'f': return u.ans;
      case 'gp': case 'gs': return u.hl;
      case 'ga': return artAfter(u);
      case 'gv': return u.vg.join(' … ');
      case 'e': return u.hl;
      case 'a': return u.plonly ? 'die (nur Plural)' : u.art;
      case 'pl': return u.plural;
      case 'ko': return u.comp;
      case 'su': return u.sup;
      case 'pf': return u.pf[2];
      case 'wc': return u.vi;
      case 'c2': return tokens2(u).join(' … ');
      case 'fx': return u.right;
      case 'd': return u.kind === 'multi' ? u.refs.map(x => full(by[x])).join('; ') : u.tip;
    }
  }
  const usesOf = u => (inGroup[u.id] || []);

  /* ---- trắc nghiệm ---- */
  function choices(c, rnd) {
    const u = c.u, f = c.f, A = answer(c); rnd = rnd || Math.random;
    if (NOCHOICE.has(f)) return null;
    if (['k', 's', 'o', 'kd'].includes(f)) return [KN.N, KN.A, KN.D, KN.G];
    let pool = [];
    const take = (list, n) => { for (const x of list) { if (pool.length >= n) break; if (x && x !== A && !pool.includes(x)) pool.push(x); } };
    const near = list => { const s = shuffle(list, rnd); return s.sort((a, b) => score(b) - score(a)); };
    const score = x => (x.sub === u.sub ? 1 : 0) + (u.nw && x.c === u.c && x.nw ? 2 : 0) + (u.th && x.th === u.th ? 1 : 0) + (x.lvl && x.lvl === u.lvl ? 1 : 0) + (x.sep === u.sep ? 0.5 : 0);
    const other = list => list.filter(x => x.id !== u.id && !same[u.id].includes(x));
    if (f === 'm' || f === 'r') {
      const val = x => f === 'm' ? x.vi : full(x);
      if (verbs.includes(u)) {
        const L = other(verbs.filter(x => x.kind !== 'refl' || bare(x)));
        const cmp = uniq(usesOf(u).flatMap(g => g.rows.map(r => by[r.ref]))).filter(x => x.id !== u.id && L.includes(x));
        take(shuffle(L.filter(x => x.inf === u.inf), rnd).map(val), 2); take(shuffle(cmp, rnd).map(val), 2); take(near(L).map(val), 3);
      } else take(near(other(units.filter(x => x.kind === u.kind))).map(val), 3);
    } else if (f === 'p' || f === 'gp') {
      const bad = new Set([u.prep, ...(ALT[u.id] || []), ...((ALSO[u.inf] || '').split(' '))]);
      const own = uniq([...(vByInf[u.inf] || []).map(x => x.prep), ...usesOf(u).flatMap(g => g.rows.map(r => by[r.ref].prep))]).filter(p => p && !bad.has(p));
      const ownBad = p => (vByInf[u.inf] || []).some(x => x.prep === p && same[u.id].includes(x));
      const all = ['an', 'auf', 'über', 'für', 'um', 'gegen', 'in', 'durch', 'aus', 'bei', 'mit', 'nach', 'von', 'vor', 'zu', 'unter'].filter(p => !bad.has(p) && !own.includes(p));
      let L = [...shuffle(own.filter(p => !ownBad(p) && p !== 'als'), rnd), ...shuffle(all, rnd)];
      if (f === 'gp') {
        const t = lc(u.hl), cap = u.hl[0] !== t[0], con = CON[t] && CON[t].split(' ')[1];
        const form = p => { let w = p; if (con) { const k = Object.keys(CON).find(z => CON[z] === p + ' ' + con); w = k || p + ' ' + con; } return cap ? w[0].toUpperCase() + w.slice(1) : w; };
        L = L.map(form);
      }
      take(L, 3);
    } else if (f === 'gs' || f === 'f') {
      const M = { mich: ['mir', 'dich', 'sich'], mir: ['mich', 'dir', 'sich'], dich: ['dir', 'mich', 'sich'], dir: ['dich', 'mir', 'sich'], uns: ['euch', 'sich', 'unser'], euch: ['uns', 'sich', 'euer'], sich: ['ihn', 'ihm', 'uns'] };
      take(M[lc(A)], 3);
    } else if (f === 'ga') {
      const M = { die: ['der', 'den', 'das'], der: ['die', 'den', 'dem'], das: ['dem', 'den', 'der'], den: ['dem', 'der', 'das'], dem: ['den', 'der', 'das'] };
      take(M[A], 3);
    } else if (f === 'gv') {
      const cap = u.vg[0][0] !== lc(u.vg[0][0]); const end = w => (w.match(/(en|st|te|t|e)$/) || [''])[0];
      const L = shuffle(other(verbs).filter(x => x.vg && x.vg.length === u.vg.length && x.inf !== u.inf && (!u.prep || x.prep !== u.prep) && x.vt === u.vt && !!x.rc === !!u.rc), rnd);
      L.sort((a, b) => (end(b.vg[0]) === end(u.vg[0])) - (end(a.vg[0]) === end(u.vg[0])));
      take(L.map(x => { const a = x.vg.slice(); a[0] = cap ? a[0][0].toUpperCase() + a[0].slice(1) : lc(a[0]); return a.join(' … '); }), 3);
      if (pool.length < 3) take(shuffle(verbs.filter(x => x.vg && x.vg.length === u.vg.length && x.inf !== u.inf && !same[u.id].includes(x) && (!u.prep || x.prep !== u.prep)), rnd).map(x => { const a = x.vg.slice(); a[0] = cap ? a[0][0].toUpperCase() + a[0].slice(1) : lc(a[0]); return a.join(' … '); }), 3);
    } else if (f === 'e') take(shuffle(['e', 'en', 'er', 'es', 'em'], rnd), 3);
    else if (f === 'a') return ['der', 'die', 'das', 'die (nur Plural)'];
    else if (f === 'pl') {
      const w = u.de, um = w.replace(/(a|o|u)(?!.*[aou])/, x => ({ a: 'ä', o: 'ö', u: 'ü' }[x])); const al = { Wochenende: [], Party: ['Partys'], Deutschbuch: [], Couch: ['Couchen'], Fleck: ['Flecke'], Balkon: ['Balkons'], Park: ['Parke'], Test: ['Teste'], Euro: ['Euro'], Cent: ['Cent'], LKW: ['LKW'], Pkw: ['Pkw'], Grad: ['Grad'], Prozent: ['Prozent'], Ketchup: ['Ketchup'], Monitor: ['Monitoren'], Motor: ['Motore'], Tumor: ['Tumore'], Denkmal: ['Denkmale'], Magen: ['Magen'], Bogen: ['Bogen'], Wort: ['Worte'], Bank: ['Bänke'], Bau: ['Baue'], Schild: ['Schilde'], Ding: ['Dinger'], Tuch: ['Tuche'], Land: ['Lande'], Kapitel: ['Kapiteln'], Praktikum: [], Streik: ['Streike'], Teenager: [], Dreitagebart: [], Naturpark: ['Naturparke'], Nationalpark: ['Nationalparke'], Tierpark: ['Tierparke'], Mann: ['Mannen'], Waggon: ['Waggone'], Fan: [], Pizza: ['Pizzen'], Mensa: ['Mensen'], Schal: ['Schale'], Pfannkuchen: [], Block: [] }[w] || [];
      take(shuffle([w + (/e$/.test(w) ? 'n' : 'e'), w + 'er', w + (/e$/.test(w) ? 'r' : 'en'), w + 's', w, um + 'e', um + 'er'], rnd).filter(x => !al.includes(x) && !/ee|see$/.test(x.slice(-3))), 3);
    } else if (f === 'ko') { const w = u.de, b = w.replace(/e$/, ''); const um = b.replace(/[aou]/, x => ({ a: 'ä', o: 'ö', u: 'ü' }[x])); take(shuffle(['mehr ' + w, b + 'er', um + 'er', b + 'ester', 'am ' + b + 'sten', um + 'erer'], rnd), 3); }
    else if (f === 'su') { const w = u.de, b = w, um = b.replace(/[aou]/, x => ({ a: 'ä', o: 'ö', u: 'ü' }[x])), ok = supForms(A); take(shuffle(['am meisten ' + w, 'am ' + b + 'sten', 'am ' + um + 'sten', 'am ' + b + 'esten', 'am ' + b + 'eren', u.comp + 'sten'], rnd).filter(x => !ok.includes(x)), 3); }
    else if (f === 'pf') take(shuffle(pfWrong(u), rnd), 3);
    else if (f === 'wc') take(shuffle(uniq(units.filter(x => x.kind === 'wclass').map(x => x.vi)), rnd), 3);
    else if (f === 'c2') take(shuffle(uniq(units.filter(x => x.kind === 'combo' && !(x.prep === u.prep && x.prep2.split('/').some(p => u.prep2.includes(p)))).map(x => answer(cby[x.id + ':c2']))).filter(x => { const a = A.split(' … ').map(z => (CON[z] || z).split(' ')[0]), b = x.split(' … ').map(z => (CON[z] || z).split(' ')[0]); return !(a[0] === b[0] && a[1] === b[1]); }), rnd), 3);
    if (pool.length < 3) return null;
    return shuffle([A, ...pool.slice(0, 3)], rnd);
  }

  /* wrong Perfekt forms: other ending, missing or extra „ge“, and the other auxiliary where only one is possible */
  const BOTH = /(stehen|liegen|sitzen|fahren|fliegen|ziehen|brechen|treten|schwimmen|reiten|starten|trocknen|tauchen|surfen|joggen|landen|stoßen|stürzen|frieren|folgen|begegnen|klettern|springen|laufen|gehen|heilen|eilen)$/;
  function pfWrong(u) {
    const t = u.pf[2].split(' '), aux = t.shift(), P = t.pop(), mid = t.length ? t.join(' ') + ' ' : '', inf = head(u).split(' ').pop();
    const sep = u.pf[0].split(' ').pop(), pre = sep && sep !== 'sich' && inf.startsWith(sep) && P.startsWith(sep) ? sep : '', body = P.slice(pre.length), own = inf.slice(pre.length).startsWith('ge');
    const end = x => /en$/.test(x) ? x.slice(0, -2) + 't' : /t$/.test(x) ? x.replace(/e?t$/, 'en') : x + 't', ge = body.startsWith('ge') && !own ? pre + body.slice(2) : pre + 'ge' + body;
    const L = [end(P), ge, end(ge)].map(x => `${aux} ${mid}${x}`), h = aux === 'hat' ? 'ist' : aux === 'ist' ? 'hat' : null;
    if (h && !BOTH.test(inf)) L.push(`${h} ${mid}${P}`, `${h} ${mid}${end(P)}`);
    return uniq(L).filter(x => x !== u.pf[2]);
  }
  const pfForms = s => { const m = s.match(/^(hat|ist)\/(hat|ist) (.+)$/); const L = m ? [`${m[1]} ${m[3]}`, `${m[2]} ${m[3]}`, s] : [s]; return L.flatMap(x => { const q = x.match(/^(.*?)(\S+)\/(\S+)$/); return q && !/^(hat|ist)$/.test(q[2]) ? [q[1] + q[2], q[1] + q[3], x] : [x]; }); };

  /* ---- chấm đáp án gõ ---- */
  const CASEW = { akk: 'A', akkusativ: 'A', a: 'A', dat: 'D', dativ: 'D', d: 'D', gen: 'G', genitiv: 'G', g: 'G', nom: 'N', nominativ: 'N' };
  const stripObj = s => s.replace(/\(([^)]*)\)/g, ' ').replace(/\|/g, '').replace(/\b(jmdn|jmdm|etw|jemanden|jemandem|etwas)\b\.?/gi, ' ').replace(/\//g, ' ').replace(/\s+/g, ' ').trim();
  const ok = (note) => ({ ok: true, note }); const no = (err, note) => ({ ok: false, err, note });
  const near = (a, b) => a.length > 2 && lev(lc(a), lc(b)) <= (b.length > 7 ? 2 : 1);
  function spellNote(x, y) { if (lc(x) === lc(y)) return 'Sai chữ hoa, chữ thường: ' + y; const de = s => s.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').toLowerCase(); if (de(x) === de(y)) return 'Cần viết đúng ký tự tiếng Đức: ' + y; return 'Gần đúng, sai chính tả: ' + y; }
  function check(c, raw) {
    const u = c.u, f = c.f, x = tidy(raw), A = answer(c); if (!x) return no(F[f].err, 'Chưa có đáp án.');
    if (['p', 'gp', 'ga', 'gs', 'f'].includes(f)) {
      const t = lc(x), a = lc(A); if (t === a || (CON[a] && t === CON[a])) return ok();
      if (f === 'p' && CASEW[t.split(' ').pop()] && t.split(' ')[0] === a) return CASEW[t.split(' ').pop()] === u.pc ? ok() : no('kasus', `Đúng giới từ, sai cách: ${u.prep} + ${KS[u.pc]}`);
      if ((ALT[u.id] || []).includes(t)) return ok(`„${t}“ cũng dùng được trong câu này. Cấu trúc của thẻ là „${A}“.`);
      if (f === 'gp' && CON[a] && CON[a].split(' ')[0] === t) return no('kasus', `Đúng giới từ, nhưng trong câu cần cả mạo từ: ${A} = ${CON[a]}`);
      if (['gs', 'f'].includes(f) && ['mich', 'mir', 'dich', 'dir'].includes(t) && t[0] === a[0]) return no('refl', `Đúng ngôi, sai cách: ${A} là ${KN[u.rc]}`);
      if (near(t, a) && a.length > 3 && !['mit', 'bei', 'nach', 'aus', 'auf'].includes(t)) return no('spell', spellNote(x, A));
      return no(F[f].err);
    }
    if (f === 'e') { const t = lc(x).replace(/^-/, ''); if (t === u.hl || t === lc(u.word) || t === lc(u.ex)) return ok(); return no('ending'); }
    if (f === 'a') { const t = lc(x).split(' ')[0]; return t === u.art ? ok() : no('genus'); }
    if (f === 'pl') { const t = x.replace(/^die /i, ''); if (t === A) return ok(); if (lc(t) === lc(A)) return no('spell', spellNote(t, A)); const de = s => lc(s).replace(/ae/g, 'ä').replace(/oe/g, 'ö').replace(/ue/g, 'ü'); if (de(t) === lc(A)) return no('spell', spellNote(t, A)); return no('plural'); }
    if (f === 'ko' || f === 'su') { const t = lc(x), L = supForms(A).map(lc); if (L.includes(t)) return ok(); if (f === 'su' && L.includes('am ' + t)) return no('form', 'Thiếu „am“.'); return near(t, L[0]) && t.length === L[0].length ? no('spell', spellNote(t, L[0])) : no('form'); }
    if (f === 'pf') {
      const t = lc(x).replace(/^(er|sie|es|er sie es) /, ''), L = pfForms(A).map(lc); if (L.includes(t)) return ok();
      const p = y => y.replace(/^(hat|ist) /, '');
      if (!/^(hat|ist) /.test(t) && L.some(y => p(y) === t)) return no('form', 'Thiếu trợ động từ: ' + A);
      if (L.some(y => p(y) === p(t))) return no('form', 'Đúng Partizip II, sai trợ động từ: ' + A);
      if (/^sich /.test(u.de) && L.some(y => y.replace(' sich', '') === t)) return no('refl', 'Thiếu sich: ' + A);
      return near(t, L[0]) && t.slice(-2) === L[0].slice(-2) ? no('spell', spellNote(x, A)) : no('form');
    }
    if (f === 'c2') { const t = lc(x).split(' '), w = tokens2(u), B = w.map(z => lc(z)); const exp = B.flatMap(b => (b)); const join = t.join(' '); const forms = (b) => [b, ...(CON[b] ? [CON[b]] : [])]; for (const p of forms(B[0])) for (const q of forms(B[1])) if (join === p + ' ' + q) return ok(); if (t.length === 2 && t.every((z, i) => z === (CON[B[i]] || B[i]).split(' ')[0])) return no('kasus', 'Đúng giới từ, nhưng trong câu cần dạng ' + exp.join(', ')); return no('prep'); }
    if (f === 'gv') {
      const t = lc(x), w = u.vg.map(lc), imp = u.vt === 'Imperativ'; const vs = [w[0], ...(imp ? [w[0] + 'e', w[0].replace(/e$/, '')] : [])].concat(w[0] === 'ekle' ? ['ekele'] : []);
      const j = w[1]; const good = vs.some(v => t === (j ? v + ' ' + j : v)); if (good) return ok();
      if (j && vs.includes(t)) return no('form', `Động từ tách: thiếu tiền tố „${j}“ ở cuối câu.`);
      if (j && vs.some(v => t === j + v || t === j + ' ' + v)) return no('form', `Tiền tố „${j}“ phải tách ra và đứng cuối câu.`);
      if (t === lc(u.inf.replace('|', ''))) return no('form', 'Cần chia động từ, không dùng nguyên mẫu.');
      if (near(t, j ? w.join(' ') : w[0])) { const same3 = t.slice(0, -2) === w.join(' ').slice(0, -2) || t.length < 5; return no(same3 ? 'form' : 'spell', 'Gần đúng: ' + A); }
      return no('form');
    }
    if (f === 'r') {
      if (u.kind === 'word') {
        const n = y => tidy(bareWord(y)), a = n(x) || x, opt = z => /^\(sich\)/.test(z.de);
        const hit = z => [n(z.de), tidy(z.de), tidy(z.de.replace(/[()]/g, ''))].concat(opt(z) ? ['sich ' + n(z.de)] : [], /-$/.test(z.de) ? ['e', 'er', 'es', 'en', 'em'].map(y => n(z.de) + y) : []);
        for (const z of [u, ...twins(u)]) if (hit(z).some(y => y === a || y === x)) return ok(z === u ? null : `Cũng đúng nghĩa này. Từ của thẻ là „${u.de}“.`);
        for (const z of [u, ...twins(u)]) if (hit(z).some(y => lc(y) === lc(a))) return z.c === 'A' && /^[A-ZÄÖÜ]/.test(z.de) !== /^[A-ZÄÖÜ]/.test(a) || z.c !== 'A' ? no('spell', spellNote(a, z.de)) : ok();
        if (n(u.de) === 'sich ' + a) return no('refl', 'Thiếu sich: ' + u.de);
        return near(a, n(u.de)) ? no('spell', spellNote(a, n(u.de))) : no('mean');
      }
      if (u.kind === 'adj') { const L = [u.de, u.de.replace(/-$/, ''), ...equal[u.id].map(z => z.de)]; if (L.map(lc).includes(lc(x))) return ok(lc(x) === lc(u.de) || lc(x) === lc(u.de.replace(/-$/, '')) ? null : `Cũng đúng. Từ của thẻ là „${u.de}“.`); return near(x, u.de) ? no('spell', spellNote(x, u.de)) : no('mean'); }
      if (u.kind === 'noun') {
        const m = x.match(/^(der|die|das)\s+(.+)$/i), art = m && lc(m[1]), w = m ? m[2] : x; const free = u.plonly || ['Berlin', 'Frankreich', 'Deutsch'].includes(u.de);
        for (const z of [u, ...equal[u.id], ...twins(u)]) { if (w === z.de || w === tidy(z.de) || w === z.de.replace(/ \([^)]*\)/, '')) { if (art === z.art || (!art && (free || z.plonly))) return ok(z === u ? null : `Cũng đúng. Từ của thẻ là „${full(u)}“.`); return no('genus', art ? `Sai giống: ${full(z)}` : `Thiếu mạo từ: ${full(z)}`); } }
        if (w === u.plural) return no('plural', `Đây là số nhiều. Số ít: ${full(u)}`);
        return near(w, u.de) ? no('spell', spellNote(w, u.de)) : no('mean');
      }
      return checkVerb(u, x);
    }
    return no(F[f].err);
  }
  function parseV(s) { let t = stripObj(s).replace(/\+/g, ' ').replace(/\s+/g, ' ').trim(); const w = t.split(' '); let k = null; if (w.length > 1 && CASEW[lc(w[w.length - 1])]) k = CASEW[lc(w.pop())]; return { w, k }; }
  function checkVerb(u, x) {
    const { w, k } = parseV(x); const t = w.map(lc);
    const core = z => { const v = lc(stripObj(z.kind === 'contrast' ? z.struct.replace(/\(.*?\)/g, '') : z.verb)); const L = [v]; if (v === 'es geht') L.push('es gehen', 'gehen'); if (v === 'es handelt sich') L.push('sich handeln', 'es handeln sich'); if (/^es (fehlt|liegt|mangelt)$/.test(v)) L.push(v.slice(3), { fehlt: 'fehlen', liegt: 'liegen', mangelt: 'mangeln' }[v.slice(3)]); if (z.id === 'V208') L.push('versichert sein'); return L; };
    const cand = [u, ...equal[u.id]];
    for (const z of cand) {
      const C = core(z), p = z.prep; let v = t.slice(), q = null;
      if (p) { q = v.length > 1 ? v[v.length - 1] : null; if (q && (['an', 'auf', 'über', 'für', 'um', 'gegen', 'in', 'durch', 'aus', 'bei', 'mit', 'nach', 'von', 'vor', 'zu', 'unter', 'wegen', 'als'].includes(q))) v.pop(); else q = null; if (z.id === 'V208' && t[t.length - 1] === 'sein') { v = t.filter(a => a !== p); q = t.includes(p) ? p : null; } if (z.kind === 'contrast' && !q) q = p; }
      if (C.includes(v.join(' ')) && (!p || q === p)) {
        if (k && z.pc && k !== z.pc) return no('kasus', `Đúng động từ và giới từ, sai cách: ${full(z)}`);
        return ok([z === u ? null : `Cũng đúng nghĩa này. Cấu trúc của thẻ là „${full(u)}“.`, !k && z.pc && p && p !== 'als' ? `Nhớ thêm cách: ${p} + ${KS[z.pc]}` : null].filter(Boolean).join(' '));
      }
      if (z === u) {
        const c0 = C[0], s = v.join(' ');
        if (C.includes(s) && p) return no('prep', q ? `Đúng động từ, sai giới từ: ${full(u)}` : `Thiếu giới từ: ${full(u)}`);
        if (u.rc && C.includes('sich ' + s)) return no('refl', 'Thiếu sich: ' + full(u));
        if (!u.rc && C.some(a => 'sich ' + a === s)) return no('refl', 'Động từ này không dùng sich ở đây: ' + full(u));
        u._near = near(s, c0) ? s : null;
      }
    }
    if (u._near) { const s = u._near; u._near = null; return no('spell', spellNote(s, core(u)[0])); }
    return no('mean');
  }

  /* ---- chữ để phát âm ---- */
  function say(c, back) { const u = c.u; if (u.kind === 'word') return back && c.f === 'pf' ? u.pf[2].replace('/', ' ') : u.de.replace(/\(ugs\.\)|\((für|mit|an|auf|über|in|zu|von|bei) .*?\)|\(\+.*?\)|[()]/g, '').replace(/-(?=\s|$)/g, '').replace(/\bjdm\b/g, 'jemandem').replace(/\bjdn\b/g, 'jemanden').replace(/etw\./g, 'etwas').replace(/\bAkk\.|\bDat\./g, '').replace(/[…/]/g, ' ').replace(/\s+/g, ' ').trim(); if (u.kind === 'noun') return back ? u.art + ' ' + u.de : u.de; if (u.kind === 'verb') return speakText(u.de + (back || c.f === 'm' || c.f === 'k' ? ' ' + u.prep : '')); if (u.kind === 'fix') return back ? u.right.replace(/…/g, '') : ''; if (['decl', 'time', 'sent'].includes(u.kind)) return back || c.f === 'kd' ? u.ex : ''; if (u.kind === 'pron') return back ? u.ans : u.de; return speakText(u.kind === 'contrast' ? u.de : u.de); }
  const canSayFront = c => ['m', 'a', 'pl', 'ko', 'su', 'pf', 'k', 'p', 's', 'kd', 'd'].includes(c.f) && c.u.kind !== 'fix';

  /* ---- tìm kiếm ---- */
  const idx = {}; units.forEach(u => { idx[u.id] = fold([u.de, (u.de || '').replace(/\|/g, ''), u.verb, u.prep && full(u), u.vi, u.ex, u.exvi, u.art && u.art + ' ' + u.de, u.plural, u.fem, ...(u.pf || []), u.comp, u.sup, u.tip, u.right, u.note, u.ans].filter(Boolean).join(' ')); });
  const find = q => { const t = fold(q).replace(/\|/g, '').split(/\s+/).filter(Boolean); return u => t.every(x => idx[u.id].includes(x)); };

  return { units, by, cards, cby, DECKS, facets, full, cue, answer, choices, check, say, canSayFront, same, equal, usesOf, inGroup, bare, find, artAfter, tokens2, gapWord, hintOf, supForms };
}

/* ================= SRS: SM-2 rút gọn ================= */
const MIN = 60e3, DAY = 864e5;
const fresh = () => ({ s: 'n', d: 0, i: 0, z: 2.5, n: 0, l: 0, c: 0, w: 0, t: 0 });
/* s: n new, l learning, r review, x relearning | d hạn ôn | i khoảng cách (ngày) | z độ dễ | n số lần | l số lần quên | c đúng | w sai | t lần cuối | e lỗi theo loại | f đã sửa lỗi gần nhất */
function grade(r0, g, now) {
  const r = Object.assign(fresh(), r0); r.e = r0 && r0.e ? Object.assign({}, r0.e) : undefined; if (!r.e) delete r.e;
  r.n++; r.t = now;
  const days = n => { r.i = Math.max(1, Math.min(365, Math.round(n))); r.s = 'r'; r.d = now + r.i * DAY; };
  if (r.s === 'n' || r.s === 'l') {
    if (g === 1) { r.s = 'l'; r.i = 0; r.d = now + MIN; }
    else if (g === 2) { r.s = 'l'; r.i = 0; r.d = now + 10 * MIN; }
    else if (g === 3) days(1); else { r.z = Math.min(3, r.z + 0.1); days(4); }
  } else if (r.s === 'r') {
    const late = Math.max(0, (now - r.d) / DAY), p = r.i;
    if (g === 1) { r.l++; r.z = Math.max(1.3, r.z - 0.2); r.s = 'x'; r.i = Math.max(1, Math.round(p * 0.4)); r.d = now + MIN; }
    else if (g === 2) { r.z = Math.max(1.3, r.z - 0.15); days(Math.max(p + (p > 1 ? 1 : 0), p * 1.2)); }
    else if (g === 3) days(Math.max(p + 1, (p + late / 2) * r.z));
    else { const z = r.z; r.z = Math.min(3, r.z + 0.15); days(Math.max(p + 2, (p + late) * z * 1.3)); }
  } else {
    const p = Math.max(1, r.i);
    if (g === 1) r.d = now + MIN; else if (g === 2) r.d = now + 10 * MIN; else if (g === 3) days(p); else days(p + 2);
  }
  if (g === 1) r.w++; else r.c++;
  return r;
}
const ivlText = (r, now) => { const m = (r.d - now) / MIN; if (m < 60) return Math.round(m) + ' phút'; const d = Math.round((r.d - now) / DAY); return d < 60 ? d + ' ngày' : Math.round(d / 30) + ' tháng'; };
const known = r => r && r.s === 'r' && r.i >= 21;
const weak = r => r && (r.s === 'x' || (r.w >= 2 && r.w / (r.w + r.c) > 0.3));
/* a mistake stays open until the card is answered right again. f: 1 answered right since the last mistake, 0 not yet;
   records from before f existed are judged by their state and counts */
const open = r => !!r && r.w > 0 && (r.f === undefined ? !(r.s === 'r' || (r.s === 'l' && r.c > r.w)) : !r.f);

root.Eng = { Engine, withWords, F, ERR, MODES, KN, KS, GN, LV, DTN, NOCHOICE, NOTYPE, ALT, CON, speakText, fold, shuffle, uniq, SRS: { fresh, grade, ivlText, known, weak, open, MIN, DAY } };
})(typeof window !== 'undefined' ? window : globalThis);
