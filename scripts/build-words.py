# Builds www/wortschatz.json from content/wortschatz: word forms (goethe.json), Vietnamese meanings (vi-*.txt), the B2 list (b2.txt) and the topics (themen.txt).
# Ids are kept in ids.json: a word never changes its id, so learning progress stays attached to it.
import json, os, re
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
src = os.path.join(root, 'content', 'wortschatz')
rd = lambda f: open(os.path.join(src, f), encoding='utf-8').read().strip()
def table(f):
    r = {}
    for x in rd(f).replace('\n', '|').split('|'):
        k, v = x.split(':', 1); assert k not in r, k; r[k] = v
    return r
vi = {'N': table('vi-nomen.txt'), 'V': table('vi-verben.txt'), 'O': table('vi-andere.txt')}
G = json.loads(rd('goethe.json'))
old = [u for u in json.load(open(os.path.join(root, 'www', 'units.json'), encoding='utf-8')) if u['kind'] in ('noun', 'adj')]
have = {(u.get('art'), u['de'].rstrip('-')): u['id'] for u in old}
idf = os.path.join(src, 'ids.json')
ids = json.load(open(idf, encoding='utf-8')) if os.path.exists(idf) else {}
top = max([int(x[1:]) for x in ids.values()] or [0])
units, known, first = [], {}, {}
def add(key, u):
    global top
    hit = have.get((u.get('art'), u['de'].rstrip('-'))) if u['kind'] == 'noun' or u.get('c') in ('A', 'V') else None
    if hit:
        known.setdefault(hit, [u['wl'], u.get('th'), u['page']]); return
    if key not in ids: top += 1; ids[key] = 'W%d' % top
    units.append({'id': ids[key], **{k: v for k, v in u.items() if v not in (None, '', False)}})
def noun(u, plural):
    if plural == 'PL': u['plonly'] = True; u['plural'] = u['de'].replace(' (ugs.)', '')
    elif plural: u['plural'] = plural
    return u
for key, e in G.items():
    c, w = key.split(':', 1); u = {'kind': 'noun' if c == 'N' else 'word', 'de': e['de'], 'vi': vi[c][w], 'wl': e['lvl'], 'page': e.get('page')}
    if c == 'N': u['art'] = e['art']; u['fem'] = e.get('fem'); noun(u, e.get('plural'))
    elif c == 'V':
        rf = (e.get('refl') or '').strip(); u['c'] = 'V'
        ins = lambda s: s if rf != 'sich' or re.search(r'\bsich\b', s) else s.split(' ')[0] + ' sich' + s[len(s.split(' ')[0]):]
        if rf: u['de'] = rf.replace('(sich etwas)', '(sich)') + ' ' + e['de']
        u['pf'] = [ins(e[k]) for k in ('pres', 'pret', 'perf')]
    else: u['c'] = 'A'
    add(key, u)
base = lambda s: re.sub(r' \(ugs\.\)| \([^)]*\+[^)]*\)', '', s)
for l in rd('b2.txt').split('\n'):
    if l[0] == '#': th, pg = l[1:].split(); continue
    for it in l[2:].split('|'):
        de, m = it.split('=', 1); u = {'kind': 'word', 'c': l[0], 'de': de, 'vi': m.strip(), 'wl': 'B2', 'th': th, 'page': int(pg)}; pl = None
        if l[0] == 'N':
            art, r = re.match(r'(der|die|das) (.+)$', de).groups(); del u['c']; u.update(kind='noun', art=art, de=r)
            if r.endswith(' PL'): u['de'] = r[:-3]; pl = 'PL'
            elif ', ' in r: u['de'], pl = r.split(', ')
            noun(u, pl)
        key = {'N': 'N:', 'V': 'V:'}.get(l[0], 'O:') + base(u['de']); plain = key.replace(':sich ', ':')
        if key in G or key in first: continue
        if plain in G and '(' not in u['de']: continue
        first[key] = 1; add('2' + key, u)
# topics (themen.txt): "#id;German;Vietnamese", then the words. Words in no topic go to a general set of their word class.
names = {}
for u in units + old: names.setdefault(u['de'], []).append(u)
topics, used = [], set()
for l in rd('themen.txt').split('\n'):
    if l[0] == '#': i, de, v = l[1:].split(';'); topics.append({'id': i, 'de': de, 'vi': v, 'u': []}); continue
    for w in l.split('|'):
        assert w in names, 'themen.txt: ' + w
        used.add(w); topics[-1]['u'] += [u['id'] for u in names[w] if u['id'] not in topics[-1]['u']]
for i, de, v, k in [('nomen', 'Weitere Nomen', 'Danh từ thông dụng khác', 'noun'), ('verben', 'Weitere Verben', 'Động từ thông dụng khác', 'V'), ('adjektive', 'Weitere Adjektive', 'Tính từ thông dụng khác', 'A'), ('wendungen', 'Feste Wendungen', 'Cụm từ cố định', 'P')]:
    topics.append({'id': i, 'de': de, 'vi': v, 'u': [u['id'] for u in units + old if (k == 'P' or u['de'] not in used) and ('A' if u['kind'] == 'adj' else u.get('c') or u['kind']) == k]})
assert {x for t in topics for x in t['u']} == {u['id'] for u in units + old}
json.dump(ids, open(idf, 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
json.dump({'units': units, 'known': known, 'topics': topics}, open(os.path.join(root, 'www', 'wortschatz.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(len(topics), 'topics,', len(units), 'new units,', len(known), 'already in units.json')
