# Builds www/bilder.json from content/bilder: woerter.txt ("picture[+picture]:word|word") and bilder.json (picture name -> SVG content, 32 x 32).
import json, os
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
rd = lambda *p: open(os.path.join(root, *p), encoding='utf-8').read()
svg = json.loads(rd('content', 'bilder', 'bilder.json'))
names = {}
for u in json.loads(rd('www', 'wortschatz.json'))['units'] + json.loads(rd('www', 'units.json')):
    if u['kind'] in ('noun', 'word', 'adj'): names.setdefault(u['de'], []).append(u['id'])
words, used = {}, set()
for l in rd('content', 'bilder', 'woerter.txt').strip().split('\n'):
    p, ws = l.split(':'); p = p.split('+'); used.update(p)
    for w in ws.split('|'):
        assert w in names, 'woerter.txt: ' + w
        for i in names[w]: assert i not in words, w; words[i] = p
assert used <= set(svg), used - set(svg)
json.dump({'svg': {k: svg[k] for k in sorted(used)}, 'words': words}, open(os.path.join(root, 'www', 'bilder.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(len(words), 'words with a picture,', len(used), 'pictures')
