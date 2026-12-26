import json, glob, re, sys, os
src, out = sys.argv[1], sys.argv[2]
meta = {}
for f in glob.glob(os.path.join(src, 'meta_*.json')):
    meta.update(json.load(open(f)))
ORDER = ['skeleton', 'muscles', 'organs', 'cardio', 'nervous', 'joints', 'lymph', 'skin', 'insertions']
DROP = {'Bonus collection'}
def base_of(n):
    n = re.sub(r"\.[oe]\d*[lr]$", "", n)
    return re.sub(r"\.(l|r|g)$", "", n)
owner = {}            # base -> system file that holds the text
defs = {k: {} for k in ORDER}
parts = {}
for sysk in ORDER:
    rows = []
    for i in meta[sysk]:
        b = base_of(i['id'])
        d = i['def']
        if d:
            d = re.sub(r'^\s*[^\n]*\n+', '', d, count=1).strip()
            d = re.sub(r'\n{3,}', '\n\n', d)
        where = ''
        if d:
            if b not in owner:
                owner[b] = sysk
                defs[sysk][b] = d
            where = owner[b]
        tags = [t.rstrip("'") for t in i['tags'] if t not in DROP]
        for p in i['path']:
            if p not in tags: tags.append(p)
        rows.append([i['id'], i['name'], {'left': 'L', 'right': 'R'}.get(i['side'], ''), tags, where, b, i['mat'] or ''])
    parts[sysk] = rows
for f in glob.glob(os.path.join(out, 'defs_*.json')): os.remove(f)
for k, v in defs.items():
    json.dump(v, open(os.path.join(out, f'defs_{k}.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
json.dump(parts, open(os.path.join(out, 'parts.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print({k: (len(parts[k]), len(defs[k])) for k in ORDER})
