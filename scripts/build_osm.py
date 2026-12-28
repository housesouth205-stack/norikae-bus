"""国際興業バスの停留所の位置と系統番号をOpenStreetMapから取る（時刻は入っていない）。
取れないときは、いま公開しているものを使い続ける。"""
import json, os, re, sys, time, unicodedata, urllib.parse, urllib.request
out = sys.argv[1]
Q = '''[out:json][timeout:120];
rel[route=bus][~"^(operator|network|name)$"~"国際興業"](35.6,139.4,36.05,139.95)->.r;
(node[highway=bus_stop][~"^(operator|network|operator:ja)$"~"国際興業"](35.6,139.4,36.05,139.95);
 node(r.r)[~"^(highway|public_transport)$"~"^(bus_stop|platform)$"];);
out body;.r out body;'''
UA = {'User-Agent': 'norikae-bus-build/1.0 (weekly GitHub Actions job)'}
data = None
for u in ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter']:
    try:
        with urllib.request.urlopen(urllib.request.Request(u, urllib.parse.urlencode({'data': Q}).encode(), UA), timeout=150) as r:
            data = json.load(r)
        if data.get('elements'):
            print('取得元', u, len(data['elements'])); break
    except Exception as e:
        print('取れない', u, e); time.sleep(5)
res = {'stops': []}
if data and data.get('elements'):
    norm = lambda s: re.sub(r'\s+', ' ', unicodedata.normalize('NFKC', s or '')).strip()
    refs = {}
    for e in data['elements']:
        if e['type'] == 'relation':
            ref = norm(e['tags'].get('ref'))
            for m in e.get('members', []):
                if ref and len(ref) < 12:
                    refs.setdefault(m['ref'], set()).add(ref)
    for e in data['elements']:
        t = e.get('tags', {})
        n = norm(t.get('name:ja') or t.get('name'))
        if e['type'] != 'node' or not n:
            continue
        r = refs.get(e['id'], set()) | {norm(x) for x in t.get('route_ref', '').split(';') if x.strip()}
        res['stops'].append({'i': 'o%d' % e['id'], 'n': re.sub(r'バス停$', '', n), 'lat': round(e['lat'], 6), 'lon': round(e['lon'], 6), 'r': sorted(r)})
elif os.environ.get('PAGES_URL'):
    try:
        with urllib.request.urlopen(urllib.request.Request(os.environ['PAGES_URL'].rstrip('/') + '/data/kokusai.json', headers=UA), timeout=30) as r:
            res = json.load(r)
        print('前回のものを使う')
    except Exception as e:
        print('前回のものもない', e)
os.makedirs(out, exist_ok=True)
open(out + '/kokusai.json', 'w', encoding='utf-8').write(json.dumps(res, ensure_ascii=False, separators=(',', ':')))
near = [s for s in res['stops'] if abs(s['lat'] - 35.73) < .006 and abs(s['lon'] - 139.708) < .008]
print('国際興業の停留所', len(res['stops']), '系統つき', sum(bool(s['r']) for s in res['stops']), '池袋の近く', [(s['n'], s['r']) for s in near][:20])
