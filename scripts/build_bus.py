"""都営バスのGTFSを、スマホで少しずつ読める小さなJSONに分ける。
使い方: python3 -I scripts/build_bus.py ToeiBus-GTFS.zip site/data"""
import csv, datetime as dt, io, json, math, os, re, sys, unicodedata, zipfile
from collections import Counter, defaultdict

src, out = sys.argv[1:3]
z = zipfile.ZipFile(src)
names = {os.path.basename(n): n for n in z.namelist()}

def rows(f):
    if f not in names:
        return
    with z.open(names[f]) as h:
        yield from csv.DictReader(io.TextIOWrapper(h, 'utf-8-sig', newline=''))

today = (dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=9)).date()
if os.environ.get('BUILD_DATE'):
    today = dt.date.fromisoformat(os.environ['BUILD_DATE'])

# 運行日
active = defaultdict(set)
span = [today + dt.timedelta(days=i) for i in range(-1, 43)]
wd = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
for r in rows('calendar.txt'):
    for d in span:
        s = d.strftime('%Y%m%d')
        if r['start_date'] <= s <= r['end_date'] and r[wd[d.weekday()]] == '1':
            active[s].add(r['service_id'])
ok = {d.strftime('%Y%m%d') for d in span}
for r in rows('calendar_dates.txt'):
    if r['date'] in ok:
        (active[r['date']].add if r['exception_type'] == '1' else active[r['date']].discard)(r['service_id'])
used = sorted(set().union(*active.values()) if active else [])
sid = {s: i for i, s in enumerate(used)}

stops = {r['stop_id']: r for r in rows('stops.txt')}
routes = {r['route_id']: r for r in rows('routes.txt')}
trips = {r['trip_id']: r for r in rows('trips.txt') if r['service_id'] in sid}
print('運行日の種類', len(used), '便', len(trips), '停留所', len(stops), '系統', len(routes))

fares = {r['fare_id']: r for r in rows('fare_attributes.txt')}
print('支払い方法の値', Counter(f.get('payment_method') for f in fares.values()), '運賃', Counter(f.get('price') for f in fares.values()).most_common(5))
rf = defaultdict(set)
for r in rows('fare_rules.txt'):
    if r['fare_id'] in fares and r.get('route_id'):
        rf[r['route_id']].add(r['fare_id'])

st = defaultdict(list)
for r in rows('stop_times.txt'):
    if r['trip_id'] in trips:
        t = r['departure_time'] or r['arrival_time']
        if not t:
            continue
        h, m, _ = t.split(':')
        st[r['trip_id']].append((int(r['stop_sequence']), r['stop_id'], int(h) * 60 + int(m), r.get('pickup_type') or '0', r.get('stop_headsign') or ''))

clean = lambda s: re.sub(r'\s+', ' ', unicodedata.normalize('NFKC', s or '')).strip()
base = lambda s: re.sub(r'[（(].*$', '', clean(s)).replace('行', '')
pos = lambda s: (float(stops[s]['stop_lat']), float(stops[s]['stop_lon']))

def dist(a, b):
    return math.hypot((a[0] - b[0]) * 111, (a[1] - b[1]) * 90.3)

# 多摩（梅系統など）は後払い、23区は先払い。系統の一番西の停留所で見分ける（公式の案内に合わせる）
west = {}
for t, l in st.items():
    r = trips[t]['route_id']
    west[r] = min(west.get(r, 999), min(pos(x[1])[1] for x in l))

def pay(route):
    fs = [fares[f] for f in rf.get(route, ())]
    pr = {f['price'] for f in fs}
    return (0 if west[route] < 139.45 else 1), (int(float(pr.pop())) if len(pr) == 1 else 0)

poles = defaultdict(dict)
for t, l in st.items():
    l.sort()
    tr = trips[t]
    ro = routes[tr['route_id']]
    for i, (_, s, tm, pick, sh) in enumerate(l[:-1]):
        if pick == '1':
            continue
        nm = clean(stops[s]['stop_name'])
        head = clean(sh or tr.get('trip_headsign') or stops[l[-1][1]]['stop_name'])
        rest = l[i + 1:]
        if base(head) == base(nm):  # ぐるっと戻る便は、いちばん遠い停留所を行き先にする
            far = max(rest, key=lambda x: dist(pos(s), pos(x[1])))
            head = clean(stops[far[1]]['stop_name']) + '方面（循環）'
        short = clean(ro.get('route_short_name') or ro.get('route_long_name') or '')
        k = short + '|' + head
        e = poles[s].setdefault(k, {'d': defaultdict(set), 'pat': Counter(), 'route': tr['route_id']})
        e['d'][sid[tr['service_id']]].add(tm)
        e['pat'][tuple((clean(stops[x[1]]['stop_name']), x[2] - tm) for x in rest)] += 1

tiles = defaultdict(list)
for s, rs in poles.items():
    la, lo = pos(s)
    rr = []
    for n, (k, e) in enumerate(sorted(rs.items())):
        ro = routes[e['route']]
        # かかる時間は便ごとに違うので、同じ止まり方の便の真ん中の値を使う
        by = defaultdict(list)
        for p, c in e['pat'].items():
            by[tuple(x[0] for x in p)] += [[x[1] for x in p]] * c
        seq = max(by, key=lambda q: (len(by[q]), len(q)))
        v, seen = [], None
        for i, name in enumerate(seq):
            if name != seen:
                ts = sorted(x[i] for x in by[seq])
                v.append([name, ts[len(ts) // 2]])
            seen = name
        col = (ro.get('route_color') or '').strip().lstrip('#')
        p, y = pay(e['route'])
        short, head = k.split('|', 1)
        rr.append({'k': n, 's': short, 'h': head, 'c': '#' + (col if re.fullmatch('[0-9A-Fa-f]{6}', col) else '008a3d'), 'p': p, 'y': y, 'v': v, 'd': {a: sorted(b) for a, b in e['d'].items()}})
    pc = clean(stops[s].get('platform_code'))
    tiles[f'{math.floor(lo * 100 + 1e-9)}_{math.floor(la * 100 + 1e-9)}'].append({'i': s, 'n': clean(stops[s]['stop_name']), 'p': pc, 'lat': round(la, 6), 'lon': round(lo, 6), 'r': rr})

os.makedirs(out + '/t', exist_ok=True)
dump = lambda f, o: open(f, 'w', encoding='utf-8').write(json.dumps(o, ensure_ascii=False, separators=(',', ':')))
size = max(dump(f'{out}/t/{k}.json', v) for k, v in tiles.items())
dump(out + '/index.json', {'gen': today.strftime('%Y%m%d'), 'dates': {d: sorted(sid[s] for s in v) for d, v in sorted(active.items()) if v}, 'tiles': sorted(tiles)})
print('のりば', len(poles), '区画', len(tiles), '最大の区画(文字)', size, '日付', min(active, default=None), max((d for d in active if active[d]), default=None))
print('のりば番号の例', Counter(clean(stops[s].get('platform_code')) for s in poles).most_common(12))
smp = [p for v in tiles.values() for p in v if p['n'].startswith('池袋駅東口')]
for p in smp[:14]:
    print(p['i'], p['n'], p['p'], [(r['s'], r['h'], r['p'], r['y'], len(r['v'])) for r in p['r']])
if len(poles) < int(os.environ.get('MIN_POLES', '2000')):
    sys.exit('のりばの数が少なすぎるので、公開を止める')
