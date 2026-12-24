"""Builds www/lessons.json from content/*.txt and checks the data.

Text format, one item per line:
  %% id :: German :: Vietnamese            category
  @ id :: German :: Vietnamese :: 13,16    topic, with the lesson numbers of the source book
  > text                                   core rule
  ## heading [A2]                          section with its level
  | a | b                                  table row (first row of a block is the header)
  - text                                   note
  = German :: Vietnamese                   example
  ! wrong :: right :: why                  typical mistake
  ? question :: right :: wrong :: ... :: why
  ~ id, id                                 related topics
More questions per topic, with their translation in the same line, are in content/uebungen/*.txt.
Inline: **bold**, {N:..} {A:..} {D:..} {G:..} Kasus colour, {m:..} {f:..} {n:..} gender colour.
"""
import glob, hashlib, json, os, re

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
LESSONS = """A1|Präsens|2;Artikel und Nomen|8;W-Fragen und Ja/Nein-Fragen|14;Kasus|19;Modalverben|25;Trennbare Verben|31;Imperativ|37;Präpositionen|42;Negation|48;Konjunktionen|53;Artikelwörter|59;Personalpronomen|66
A2|Perfekt|72;Adjektivdeklination|76;Komparativ und Superlativ|82;Perfekt (Vertiefung)|88;Präteritum|95;Plusquamperfekt|101;Die Nebensätze|106;Passiv|112;Futur I und Futur II|118;Passiv-Alternativen|123;Possessivpronomen|127;Reflexivpronomen|132;Genitiv|138
B1|N-Deklination|144;Relativsätze|148;Doppelkonjunktionen|153;Verben und Adjektive mit Präpositionen|159;Konjunktiv II|167;lassen, brauchen, werden|174;Wortstellung|178;Verwechselbare Wörter 1|181;Verwechselbare Wörter 2|185;Verwechselbare Wörter 3|189;Verwechselbare Wörter 4|193;Partizip I und Partizip II|196;Konjunktiv I|202;zu + Infinitiv, um … zu|207;Verben mit festen Präpositionen|214;Adjektiv mit Präposition|219;Verben mit zwei Objekten|223
B2|Konjunktiv II|228;Doppelkonnektoren|234;Infinitivkonstruktionen mit zu|239;Relativsätze mit Präpositionen|243;Indirekte Rede|247;Passiv|251;Partizipien als Adjektive|257;Redemittel für Argumentationen|262;Wortbildung|267;Nominalisierung|271;Temporale und kausale Konnektoren|276;Passiv erweitert|282;Argumentative Texte|289;Konzessive Nebensätze|298;Konditionale Nebensätze|302;Präpositionen mit Genitiv|307;n-Deklination|312;Konsekutive Nebensätze|317;Modale Nebensätze|321;Futur I und Futur II|326;Subjekt- und Objektsätze|330;Satzstellung|335"""
# Flashcard decks of the app that train the same topic
DECKS = {'reflexiv': ['01'], 'verben-praepositionen': ['02', '03', '04', '06'], 'praepositionen': ['02', '03'],
         'verwechslung': ['05'], 'adjektivdeklination': ['08'], 'komparativ': ['06'], 'genus-plural': ['07']}


def main():
    lessons = []
    for line in LESSONS.split('\n'):
        lv, rest = line.split('|', 1)
        for x in rest.split(';'):
            t, p = x.rsplit('|', 1)
            lessons.append({'n': len(lessons) + 1, 'lv': lv, 't': t, 'p': int(p), 'to': []})
    cats, topics, errors = [], [], []
    for path in sorted(glob.glob(os.path.join(ROOT, 'content', '*.txt'))):
        topic = section = None
        for no, line in enumerate(open(path, encoding='utf-8'), 1):
            line = line.rstrip()
            if not line:
                continue
            where = f'{os.path.basename(path)}:{no}'
            mark, _, body = line.partition(' ')
            f = [x.strip() for x in body.split(' :: ')]
            if line.count('**') % 2:
                errors.append(f'{where}: unbalanced **')
            if mark == '%%':
                cats.append({'id': f[0], 'de': f[1], 'vi': f[2]})
            elif mark == '@':
                topic = {'id': f[0], 'c': cats[-1]['id'], 'de': f[1], 'vi': f[2], 'src': [int(x) for x in f[3].split(',')],
                         'core': '', 'lv': [], 'sec': [], 'ex': [], 'err': [], 'q': [], 'rel': []}
                if f[0] in DECKS:
                    topic['decks'] = DECKS[f[0]]
                topics.append(topic)
            elif mark == '>':
                topic['core'] = body
            elif mark == '##':
                m = re.fullmatch(r'(.+) \[(A1|A2|B1|B2)\]', body)
                section = {'t': m[1], 'lv': m[2], 'b': []}
                topic['sec'].append(section)
                if m[2] not in topic['lv']:
                    topic['lv'].append(m[2])
            elif mark == '|':
                row = [c.strip() for c in line[1:].split('|')]
                if not section['b'] or 'tab' not in section['b'][-1]:
                    section['b'].append({'tab': []})
                tab = section['b'][-1]['tab']
                tab.append(row)
                if len(row) != len(tab[0]):
                    errors.append(f'{where}: {len(row)} cells, header has {len(tab[0])}')
            elif mark == '-':
                section['b'].append({'p': body})
            elif mark == '=':
                topic['ex'].append(f)
                if len(f) != 2: errors.append(f'{where}: example')
            elif mark == '!':
                topic['err'].append(f)
                if len(f) != 3: errors.append(f'{where}: mistake')
            elif mark == '?':
                if len(f) < 5 or len(set(f[1:-1])) != len(f) - 2:
                    errors.append(f'{where}: question')
                topic['q'].append({'id': hashlib.sha1(f[0].encode()).hexdigest()[:6], 'q': f[0], 'a': f[1], 'w': f[2:-1], 'y': f[-1]})
            elif mark == '~':
                topic['rel'] = [x.strip() for x in body.split(',')]
            else:
                errors.append(f'{where}: unknown line {line[:40]}')
    # further practice questions: question :: right :: wrong :: ... :: why || Vietnamese [|| full German sentence]
    extra = {}
    for path in sorted(glob.glob(os.path.join(ROOT, 'content', 'uebungen', '*.txt'))):
        topic = None
        for no, line in enumerate(open(path, encoding='utf-8'), 1):
            line = line.strip()
            where = f'{os.path.basename(path)}:{no}'
            if not line or line[0] == '#':
                continue
            if line[0] == '@':
                topic = next((t for t in topics if t['id'] == line[2:]), None)
                if not topic: raise SystemExit(f'{where}: unknown topic')
                continue
            parts = [x.strip() for x in line.split(' || ')]
            f = [x.strip() for x in parts[0].split(' :: ')]
            if len(parts) not in (2, 3) or len(f) < 5 or len(set(f[1:-1])) != len(f) - 2:
                errors.append(f'{where}: question')
                continue
            q = {'id': hashlib.sha1(f[0].encode()).hexdigest()[:6], 'q': f[0], 'a': f[1], 'w': f[2:-1], 'y': f[-1]}
            topic['q'].append(q)
            extra[topic['id'] + q['id']] = (parts[2] if len(parts) == 3 else '', parts[1])
    # sentence with the right answer (d) and its Vietnamese translation (v), shown after answering
    tr = {}
    for line in open(os.path.join(ROOT, 'content', 'uebersetzung', 'fragen.txt'), encoding='utf-8'):
        if line.strip() and line[0] != '#':
            left, v = line.strip().split(' :: ')
            tr[left[:6]] = (left[9:], v)
    for t in topics:
        for q in t['q']:
            own = extra.get(t['id'] + q['id'])
            if not own and q['id'] not in tr:
                errors.append(f"{t['id']}: no translation for {q['id']} {q['q']}"); continue
            d, q['v'] = own or tr.pop(q['id'])
            if not d and '___' not in q['q']: errors.append(f"{t['id']}: no German sentence for {q['id']}")
            d = d or re.sub(r'\s*\([^)]*\)', '', q['q']).replace('___', '' if '(' in q['a'] else q['a'])
            q['d'] = re.sub(r'\s+', ' ', re.sub(r'([.!?])[.!?]+$', r'\1', d)).strip()
    if tr: errors.append(f'translations without question: {sorted(tr)}')
    ids = {t['id'] for t in topics}
    if len(ids) != len(topics): errors.append('duplicate topic id')
    qids = [t['id'] + q['id'] for t in topics for q in t['q']]
    if len(set(qids)) != len(qids): errors.append('duplicate question id')
    for t in topics:
        for r in t['rel']:
            if r not in ids or r == t['id']: errors.append(f"{t['id']}: related {r}")
        for n in t['src']:
            lessons[n - 1]['to'].append(t['id'])
            if lessons[n - 1]['lv'] not in t['lv']: errors.append(f"{t['id']}: level of lesson {n} missing")
        if not (t['core'] and t['ex'] and t['err'] and len(t['q']) >= 10 and t['rel']): errors.append(f"{t['id']}: incomplete")
    errors += [f"lesson {x['n']} has no topic" for x in lessons if not x['to']]
    if errors:
        raise SystemExit('\n'.join(errors))
    out = {'cats': cats, 'topics': topics, 'lessons': lessons}
    with open(os.path.join(ROOT, 'www', 'lessons.json'), 'w', encoding='utf-8') as fh:
        json.dump(out, fh, ensure_ascii=False, separators=(',', ':'))
    print(len(cats), 'categories,', len(topics), 'topics,', sum(len(t['ex']) for t in topics), 'examples,',
          sum(len(t['err']) for t in topics), 'mistakes,', len(qids), 'questions,', len(lessons), 'lessons covered')


main()
