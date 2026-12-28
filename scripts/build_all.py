"""全国のバスの時刻表（GTFS）を、近い所だけスマホで読める小さなJSONに分ける。
使い方: python3 -I scripts/build_all.py 作業フォルダ site/data
都営バスは build_bus.py が別に作るので、ここでは扱わない。"""
import csv, datetime as dt, gzip, io, json, math, os, pickle, re, sys, time, unicodedata, urllib.parse, urllib.request, zipfile, hashlib
from collections import Counter, defaultdict
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor, as_completed

WORK, OUT = sys.argv[1:3]
HERE = os.path.dirname(os.path.abspath(__file__))
UA = {'User-Agent': 'norikae-bus-build/1.0 (daily GitHub Actions job)', 'Accept-Encoding': 'gzip'}
LIC = {'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0/deed.ja', 'CC BY 2.1 JP': 'https://creativecommons.org/licenses/by/2.1/jp/',
       'CC0': 'https://creativecommons.org/publicdomain/zero/1.0/deed.ja', 'CC0 1.0': 'https://creativecommons.org/publicdomain/zero/1.0/deed.ja'}
today = (dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=9)).date()
if os.environ.get('BUILD_DATE'):
    today = dt.date.fromisoformat(os.environ['BUILD_DATE'])
SPAN = [today + dt.timedelta(days=i) for i in range(-1, 43)]
YMD = [d.strftime('%Y%m%d') for d in SPAN]
T = 50  # 区画は0.02度（約2km）ごと

clean = lambda s: re.sub(r'\s+', ' ', unicodedata.normalize('NFKC', s or '')).strip()
base = lambda s: re.sub(r'[（(].*$', '', clean(s)).replace('行', '')
nkey = lambda s: re.sub(r'[\s・･「」()（）\-‐ー]', '', re.sub(r'(停留所|バス停)$', '', clean(s))).replace('ヶ', 'ケ').replace('ヵ', 'カ')

dump = lambda f, o: open(f, 'w', encoding='utf-8').write(json.dumps(o, ensure_ascii=False, separators=(',', ':')))

def dist(a, b):
    return math.hypot((a[0] - b[0]) * 111, (a[1] - b[1]) * 111 * math.cos(math.radians(a[0])))

def get(url, timeout=90, tag=None):
    p = urllib.parse.urlsplit(url)
    url = urllib.parse.urlunsplit(p._replace(path=urllib.parse.quote(p.path, safe="/%()~,:@+=&'!*$;"), query=urllib.parse.quote(p.query, safe="/%()~,:@+=&'!*$;?")))
    h = dict(UA)
    if tag and tag.get('e'): h['If-None-Match'] = tag['e']
    elif tag and tag.get('m'): h['If-Modified-Since'] = tag['m']
    with urllib.request.urlopen(urllib.request.Request(url, headers=h), timeout=timeout) as r:
        b = r.read()
        if tag is not None: tag.clear(); tag.update(e=r.headers.get('ETag'), m=r.headers.get('Last-Modified'))
        return gzip.decompress(b) if (r.headers.get('Content-Encoding') or '') == 'gzip' else b

def feeds():
    L = []
    cp = f'{WORK}/zip/feeds.json'
    try:
        b = get('https://api.gtfs-data.jp/v2/files'); J = json.loads(b)['body']
        if len(J) < 300: raise ValueError(f'一覧が短い {len(J)}')
        open(cp, 'wb').write(b)
    except Exception as e:  # 一覧が取れない日は、前回の一覧を使う
        print('一覧が取れないので前回のものを使う', e); J = json.load(open(cp, encoding='utf-8'))['body']
    for f in J:
        lic = f.get('feed_license_id') or ''
        if not re.match(r'CC[ -]?(BY( [\d.]+( JP)?)?$|0)', lic):  # 使ってよいと分かるものだけ
            print('使用条件が合わないので入れない', f['organization_name'], f['feed_name'], lic)
            continue
        L.append({'id': f['organization_id'] + '~' + f['feed_id'], 'org': clean(f['organization_name']), 'name': clean(f['feed_name']), 'lic': lic, 'licu': f.get('feed_license_url') or LIC.get(lic, ''),
                  'page': f.get('feed_page_url') or 'https://gtfs-data.jp/', 'url': f['file_url'], 'key': f['file_uid'], 'fixed': True})
    for l in open(HERE + '/feeds_extra.txt', encoding='utf-8'):
        if l.strip() and l[0] != '#':
            n, u, lic = l.rstrip('\n').split('|')
            p = urllib.parse.urlsplit(u)
            m = re.match(r'(https://(?:ckan\.hoda|data\.bodik)\.jp/dataset/[^/]+)', u)
            L.append({'id': 'x' + hashlib.sha1(u.encode()).hexdigest()[:10], 'org': '', 'name': n, 'lic': lic, 'licu': LIC[lic], 'page': m.group(1) if m else f'{p.scheme}://{p.netloc}/', 'url': u, 'key': hashlib.sha1(u.encode()).hexdigest()[:16], 'fixed': False})
    return L

def fetch(f):
    p = f"{WORK}/zip/{f['key']}.zip"
    if f['fixed'] and os.path.exists(p):
        return f, 'キャッシュ'
    tp = p[:-4] + '.tag'
    for i in range(3):
        tag = json.load(open(tp)) if os.path.exists(tp) and os.path.exists(p) else {}
        try:
            b = get(f['url'], tag=tag)
            if b[:2] != b'PK':
                raise ValueError('zipではない')
            open(p + '.tmp', 'wb').write(b); os.replace(p + '.tmp', p); json.dump(tag, open(tp, 'w'))
            return f, '取得'
        except Exception as e:
            err = f'{type(e).__name__} {e}'[:90]
            if getattr(e, 'code', 0) == 304:
                return f, '変わらず'
            if getattr(e, 'code', 0) in (403, 404, 410):
                break
            time.sleep(4 * (i + 1))
    return f, ('前回のものを使う ' if os.path.exists(p) else 'なし ') + err

def process(f):
    try:
        return _process(f)
    except Exception as e:
        return {'f': f, 'st': f'読めない {type(e).__name__} {e}'[:120]}

def _process(f):
    z = zipfile.ZipFile(f"{WORK}/zip/{f['key']}.zip")
    names = {}
    for n in z.namelist():
        if not n.startswith('__MACOSX'):
            names.setdefault(os.path.basename(n).lower(), n)
    for n in [n for n in names if n.endswith('.csv')]:  # 拡張子だけ違うデータがある
        names.setdefault(n[:-4] + '.txt', names[n])
    if sum(i.file_size for i in z.infolist()) > 3e9:
        return {'f': f, 'st': '大きすぎる'}
    def rows(fn):
        if fn not in names:
            return
        enc = 'utf-8-sig'
        with z.open(names[fn]) as h:
            try:
                h.read(200000).decode('utf-8', 'strict')
            except UnicodeDecodeError as e:
                if e.start < 199990 and e.reason != 'unexpected end of data':
                    enc = 'cp932'
        with z.open(names[fn]) as h:
            r = csv.DictReader(io.TextIOWrapper(h, enc, errors='replace', newline=''), skipinitialspace=True)
            r.fieldnames = [(x or '').strip().strip('"') for x in (r.fieldnames or [])]
            yield from r
    active = [set() for _ in YMD]
    wd = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
    last = ''
    for r in rows('calendar.txt'):
        s, e = (r.get('start_date') or '').strip(), (r.get('end_date') or '').strip()
        last = max(last, e)
        for i, d in enumerate(SPAN):
            if s <= YMD[i] <= e and (r.get(wd[d.weekday()]) or '').strip() == '1':
                active[i].add(r['service_id'])
    ix = {y: i for i, y in enumerate(YMD)}
    for r in rows('calendar_dates.txt'):
        d = (r.get('date') or '').strip()
        if d in ix:
            (active[ix[d]].add if r['exception_type'].strip() == '1' else active[ix[d]].discard)(r['service_id'])
        if (r.get('exception_type') or '').strip() == '1':
            last = max(last, d)
    if not any(active[1:]):
        if not last: print('暦が読めない', f['name'], sorted(names)[:14], [list(x.items())[:12] for x, _ in zip(rows('calendar.txt'), range(2))], [list(x.items()) for x, _ in zip(rows('calendar_dates.txt'), range(2))])
        return {'f': f, 'st': f'期限切れ（{last}まで）'}
    used = sorted(set().union(*active)); sid = {s: i for i, s in enumerate(used)}
    ag = {}
    for r in rows('agency.txt'):
        ag[(r.get('agency_id') or '').strip()] = clean(r.get('agency_name'))
    one = next(iter(ag.values()), '') if len(ag) == 1 else ''
    routes = {}
    for r in rows('routes.txt'):
        t = (r.get('route_type') or '3').strip()
        if t in ('1', '2', '4', '5', '6', '7', '12') or t[:1] == '1' and len(t) == 3 or t[:2] in ('10', '12', '13', '14') and len(t) == 4:
            continue  # 鉄道と船は入れない（電車は電車のタブで調べる）
        routes[r['route_id']] = r
    if not routes:
        return {'f': f, 'st': 'バスではない'}
    trips = {r['trip_id']: (r['route_id'], sid[r['service_id']], clean(r.get('trip_headsign'))) for r in rows('trips.txt') if r['service_id'] in sid and r['route_id'] in routes}
    stops = {}
    for r in rows('stops.txt'):
        try:
            la, lo = float(r['stop_lat']), float(r['stop_lon'])
        except (ValueError, TypeError):
            continue
        if 20 < la < 46 and 122 < lo < 154:
            stops[r['stop_id']] = (clean(r.get('stop_name')), la, lo, clean(r.get('platform_code')))
    st = defaultdict(list)
    for r in rows('stop_times.txt'):
        if r['trip_id'] in trips and r['stop_id'] in stops:
            t = (r.get('departure_time') or r.get('arrival_time') or '').strip()
            if not t:
                continue
            h, m, _ = (t + ':0').split(':')[:3]
            st[r['trip_id']].append((int(r['stop_sequence']), r['stop_id'], int(h) * 60 + int(m), (r.get('pickup_type') or '0').strip() or '0', (r.get('drop_off_type') or '0').strip() or '0', clean(r.get('stop_headsign'))))
    freq = defaultdict(list)
    for r in rows('frequencies.txt'):
        if r['trip_id'] in st:
            a, b = [int(x) * 60 + int(y) for x, y in (r['start_time'].split(':')[:2], r['end_time'].split(':')[:2])]
            hw = max(1, int(float(r['headway_secs'])) // 60)
            freq[r['trip_id']] += range(a, b, hw)
    # 運賃と支払い方法。1=先払い。0は「未記入のまま0」が多いので、同じ会社が1も使い分けているときだけ後払いとする
    fa = {r['fare_id']: ((r.get('payment_method') or '').strip(), r.get('price') or '') for r in rows('fare_attributes.txt')}
    kinds = Counter(p for p, _ in fa.values())
    rp, ry = defaultdict(set), defaultdict(set)
    if fa and ('1' in kinds or len(fa) < 400):
        for r in rows('fare_rules.txt'):
            x = fa.get(r.get('fare_id'))
            if x and r.get('route_id'):
                if len(rp[r['route_id']]) < 3: rp[r['route_id']].add(x[0])
                if len(ry[r['route_id']]) < 3: ry[r['route_id']].add(x[1])
    def pay(rid):
        s = rp.get(rid) or (set(kinds) if len(kinds) == 1 else set())
        p = 1 if s == {'1'} else 0 if s == {'0'} and '1' in kinds else 2
        y = ry.get(rid) or set()
        try:
            y = int(float(next(iter(y)))) if len(y) == 1 else 0
        except ValueError:
            y = 0
        return p, y
    dem = re.compile('デマンド|予約|乗合タクシー|のりあいタクシー|相乗り')
    fdem = bool(dem.search(f['name'] + f['org']))
    poles = defaultdict(dict)
    for t, l in st.items():
        l.sort()
        rid, sv, th = trips[t]
        ro = routes[rid]
        short = clean(ro.get('route_short_name')) or clean(ro.get('route_long_name'))
        shifts = [0]
        if t in freq:
            shifts = [x - l[0][2] for x in freq[t]]
        for i, (_, s, tm, pick, _, sh) in enumerate(l[:-1]):
            if pick == '1':
                continue
            rest = [x for x in l[i + 1:] if x[4] != '1' and x[1] != s]
            if not rest:
                continue
            nm = stops[s][0]
            end = stops[l[-1][1]][0]
            head = sh or th or end
            head = re.sub(r'\s*(行き|ゆき)$', '', head) or end
            if base(head) == base(nm):
                far = max(rest, key=lambda x: dist(stops[s][1:3], stops[x[1]][1:3]))
                head = stops[far[1]][0] + '方面（循環）'
            e = poles[s].setdefault((short, head), {'d': defaultdict(set), 'pat': Counter(), 'r': rid, 'q': 0})
            for x in shifts:
                e['d'][sv].add(tm + x)
            if pick in '23' or fdem or dem.search(short):
                e['q'] = 1
            e['pat'][tuple((stops[x[1]][0], x[2] - tm) for x in rest)] += 1
    P = []
    for s, rs in poles.items():
        n, la, lo, pc = stops[s]
        rr = []
        for (short, head), e in sorted(rs.items()):
            ro = routes[e['r']]
            by = defaultdict(list)
            for p, c in e['pat'].items():
                by[tuple(x[0] for x in p)] += [[x[1] for x in p]] * min(c, 9)
            seq = max(by, key=lambda q: (len(by[q]), len(q)))
            v, seen = [], None
            for i, name in enumerate(seq):
                if name != seen:
                    ts = sorted(x[i] for x in by[seq]); v.append((name, ts[len(ts) // 2]))
                seen = name
            col = (ro.get('route_color') or '').strip().lstrip('#')
            p, y = pay(e['r'])
            tr = (ro.get('route_type') or '').strip() in ('0', '900')
            a = ag.get((ro.get('agency_id') or '').strip()) or one or f['org'] or f['name']
            rr.append({'s': short, 'h': head, 'c': col.lower() if re.fullmatch('[0-9A-Fa-f]{6}', col) and col.lower() not in ('ffffff', '000000') else '', 'p': p, 'y': y, 'v': v, 'd': {k: sorted(b) for k, b in e['d'].items()}, 'q': e['q'] or (2 if v[0][1] >= 40 or re.search('高速|リムジン|エクスプレス', short + f['name']) else 0), 'a': a, 't': tr})
        P.append((n, la, lo, pc, rr))
    pats, x = [], []
    for a in active:
        k = sorted(sid[s] for s in a)
        if k not in pats: pats.append(k)
        x.append(pats.index(k))
    end = max(YMD[i] for i, a in enumerate(active) if a)
    pickle.dump(P, open(f"{WORK}/out/{f['id']}.pkl", 'wb'))
    return {'f': f, 'st': 'ok', 'n': len(P), 'ag': sorted(set(ag.values()) - {''}), 'pats': pats, 'x': x, 'end': end, 'pay': dict(kinds), 'last': last}

def p11():
    """国土数値情報のバス停留所（2022年）。時刻が入っていない会社を画面で知らせるために使う"""
    S = []
    for i in range(1, 48):
        p = f'{WORK}/zip/P11-22_{i:02}.zip'
        if not os.path.exists(p):
            try:
                b = get(f'https://nlftp.mlit.go.jp/ksj/gml/data/P11/P11-22/P11-22_{i:02}_SHP.zip', 180)
                if b[:2] != b'PK': raise ValueError('zipではない')
                open(p, 'wb').write(b); time.sleep(1)
            except Exception as e:
                print('バス停の位置が取れない', i, str(e)[:80]); continue
        z = zipfile.ZipFile(p)
        g = [n for n in z.namelist() if n.lower().endswith('.geojson')]
        for n in g:
            for x in json.loads(z.read(n).decode('utf-8', 'replace'))['features']:
                q = x['properties']; lo, la = x['geometry']['coordinates'][:2]
                ops = [clean(o) for o in re.split(r'[、,，]|(?<=\))・|・(?=\()', clean(q.get('P11_002'))) if clean(o)]
                S.append((clean(q.get('P11_001')), la, lo, ops))
    return S

# 公式の案内で確かめた支払い方（2026年12月）。データに書かれていない路線バスだけに使う。高速バスと路面電車には使わない
COMM = 'コミュニティ|すぎ丸|ムーバス|はなバス|はちまる|ハチ公|にーバス|ぐるっと|循環バス|ふれあい'  # 市や区のバスは払い方が違うことがある
PAY = [  # 会社名、範囲（南,北,西,東）、当てはめない路線、支払い方
    ('^(広島バス|広島電鉄|広島交通|JRバス中国|中国ジェイアールバス|芸陽バス|備北交通)', (34.2, 34.7, 132.2, 132.8), 'めいぷる|ループ|循環', 0),  # 広島県
    ('^(北海道中央バス|じょうてつ|JR北海道バス|ジェイ・アール北海道バス)', (42.85, 43.25, 141.1, 141.6), '', 0),  # 札幌市
    ('^仙台市交通局', None, 'るーぷる', 0),  # 仙台市交通局
    ('^名古屋市(バス|交通局)', None, '基幹2|基幹2号|メーグル', 1),  # 名古屋市交通局
    ('^名古屋市(バス|交通局)', None, '^(?!.*基幹2)', 0),
    ('^鹿児島市交通局', None, 'シティビュー|周遊', 0),  # 鹿児島県
    ('^大分バス', None, '', 0),  # 大分バス
    ('^越後交通', None, '', 0),  # 越後交通
    ('^関東バス', None, COMM, 1),  # 関東バス
    ('^西武バス', (35.6, 35.755, 139.62, 139.92), COMM, 1),  # 西武バス。23区は先払い、多摩と埼玉の中だけを走る路線は後払い。境の近くは不明のまま
    ('^西武バス', (35.6, 36.3, 138.9, 139.5), COMM + '|立71', 0),
    ('^西武バス', (35.83, 36.3, 138.9, 139.9), COMM, 0),
    ('^京王(電鉄)?バス', (35.62, 35.73, 139.605, 139.75), COMM, 1),  # 京王バス（都区内）
    ('^横浜市', None, 'あかいくつ|ベイサイド|ぶらり|ピアライン', 1),  # 横浜市交通局
    ('^川崎市', None, '', 1),  # 川崎市交通局
    ('^京都市', None, '特急|EX', 0)]  # 京都市交通局。観光特急だけ先払い
def paid_by(a, la, lo, line):
    for co, box, no, p in PAY:
        if re.search(co, a) and (not box or box[0] < la < box[1] and box[2] < lo < box[3]) and not (no and re.search(no, line)): return p
    return 2

norm = lambda s: re.sub(r'\(.*?\)|株式会社|有限会社|交通局|自動車部|バス$|\s', '', s).replace('ジェイ・アール', 'JR').replace('ジェイアール', 'JR')
short_co = lambda a: re.sub(r'\([^()]*営業所\)|株式会社|有限会社|合同会社|\((株|有)\)', '', a).strip() or a

def write(D, tiles, xt, res):
    """区画ごとのファイルを D に書く"""
    import shutil
    shutil.rmtree(D, ignore_errors=True); os.makedirs(D + '/t'); os.makedirs(D + '/c')
    cells = defaultdict(lambda: {'t': [], 'f': set()}); size = []; total = 0
    for k in set(tiles) | set(xt):
        N, ni = [], {}
        def nm(s):
            if s not in ni: ni[s] = len(N); N.append(s)
            return ni[s]
        P = []
        for fi, n, la, lo, pc, rr in tiles.get(k, ()):
            R = []
            for e in rr:
                v = []
                for a, m in e['v']: v += [nm(a), m]
                o = {'s': e['s'], 'h': nm(e['h'].replace(';', ' ')), 'p': e['p'], 'a': nm(e['a']), 'v': v, 'd': e['d']}
                if e['c']: o['c'] = e['c']
                if e['y']: o['y'] = e['y']
                if e['q']: o['q'] = e['q']
                if e['t']: o['t'] = 1
                R.append(o)
            o = {'f': fi, 'n': nm(n), 'l': [round(la, 5), round(lo, 5)], 'r': R}
            if pc: o['p'] = pc
            P.append(o)
        X = [[nm(n), round(la, 5), round(lo, 5), [nm(o) for o in sorted(os_)]] for n, la, lo, os_ in xt.get(k, {}).values()]
        c = dump(f'{D}/t/{k[0]}_{k[1]}.json', {'N': N, 'P': P, 'X': X}); total += c; size.append((c, k))
        ce = cells[(k[0] // T, k[1] // T)]
        ce['t'].append(f'{k[0]}_{k[1]}'); ce['f'].update(p[0] for p in tiles.get(k, ()))
    for (a, b), c in cells.items():
        dump(f'{D}/c/{a}_{b}.json', {'t': sorted(c['t']), 'f': {i: {'n': ' '.join(dict.fromkeys(x for x in (res[i]['f']['org'], res[i]['f']['name']) if x)), 'l': res[i]['f']['lic'], 'u': res[i]['f']['page'], 'e': res[i]['end'], 'p': res[i]['pats'], 'x': res[i]['x']} for i in sorted(c['f'])}})
    return cells, size, total

def main():
    for d in ('zip', 'out'): os.makedirs(f'{WORK}/{d}', exist_ok=True)
    L = feeds(); t0 = time.time()
    print('一覧', len(L))
    hosts = defaultdict(list)
    for f in L: hosts[urllib.parse.urlsplit(f['url']).netloc].append(f)
    def host(fs):  # 同じ相手には1つずつ
        r = []
        for f in fs:
            x = fetch(f); r.append(x)
            if x[1] == '取得': time.sleep(.3)
        return r
    got, st = [], Counter()
    groups = []
    for h, fs in hosts.items():
        k = 3 if len(fs) > 200 else 1
        groups += [fs[i::k] for i in range(k)]
    with ThreadPoolExecutor(12) as ex:
        for r in ex.map(host, groups):
            for f, s in r:
                st[s.split()[0]] += 1
                if s.startswith('なし') or s.startswith('前回'): print('取得できない', f['name'], f['url'][:90], s)
                if not s.startswith('なし'): got.append(f)
    print('取得', dict(st), round(time.time() - t0), '秒')
    keep = {f['key'] + x for f in L for x in ('.zip', '.tag')} | {f'P11-22_{i:02}.zip' for i in range(1, 48)} | {'feeds.json'}
    for n in os.listdir(f'{WORK}/zip'):
        if n not in keep: os.remove(f'{WORK}/zip/{n}')
    got.sort(key=lambda f: -os.path.getsize(f"{WORK}/zip/{f['key']}.zip"))
    res = []
    with ProcessPoolExecutor(4) as ex:
        for r in ex.map(process, got): res.append(r)
    bad = [r for r in res if r['st'] != 'ok']; res = [r for r in res if r['st'] == 'ok']
    for r in bad: print('入れない', r['f']['org'], r['f']['name'], r['st'])
    print('読めた', len(res), '入れない', len(bad), round(time.time() - t0), '秒')
    # 区画へ分ける。別々のデータに同じ便が入っていたら1つにする
    res.sort(key=lambda r: (-r['n'], r['f']['id']))
    near = {}
    tiles, where, dup, npole, nr = defaultdict(list), defaultdict(list), 0, 0, 0
    seen = defaultdict(list); paid = Counter()
    for fi, r in enumerate(res):
        r['i'] = fi
        for n, la, lo, pc, rr in pickle.load(open(f"{WORK}/out/{r['f']['id']}.pkl", 'rb')):
            nk = nkey(n); keep_r = []
            for e in rr:
                sig = hashlib.md5(repr([sorted(t for s in r['pats'][r['x'][j]] for t in e['d'].get(s, ())) for j in range(1, 9)]).encode()).digest()
                k = (nk, sig)
                if any(q[0] != fi and dist(q[1], (la, lo)) < .15 for q in seen[k]):
                    dup += 1; continue
                keep_r.append((e, k))
            for e, k in keep_r: seen[k].append((fi, (la, lo)))
            if not keep_r: continue
            npole += 1; nr += len(keep_r)
            where[nk].append((la, lo))
            for e, _ in keep_r:
                e['a'] = short_co(e['a'])
                if e['p'] == 2 and not e['q'] and not e['t']: e['p'] = paid_by(e['a'], la, lo, e['s'] + ' ' + e['h'])
                paid[e['p']] += 1
                if e['q'] != 2: near[(norm(e['a']), math.floor(la * 200), math.floor(lo * 200))] = 1
            tiles[(math.floor(lo * T + 1e-9), math.floor(la * T + 1e-9))].append((fi, n, la, lo, pc, [e for e, _ in keep_r]))
    del seen
    print('のりば', npole, '行き先', nr, '重なりを除いた数', dup, '区画', len(tiles), '支払い', dict(paid), round(time.time() - t0), '秒')
    # 時刻のない会社
    for n in os.listdir(OUT + '/t') if os.path.isdir(OUT + '/t') else []:
        for p in json.load(open(f'{OUT}/t/{n}', encoding='utf-8')): where[nkey(p['n'])].append((p['lat'], p['lon']))
    S = p11(); tot, hitn = Counter(), Counter()
    for n, la, lo, ops in S:
        h = any(dist(w, (la, lo)) < .3 for w in where.get(nkey(n), ()))
        for o in ops: tot[o] += 1; hitn[o] += h
    have = {norm(a) for r in res for a in r['ag'] + [r['f']['org'], r['f']['name']] if norm(a)}
    cov = lambda o: hitn[o] / tot[o] >= .6 or (hitn[o] / tot[o] >= .25 and norm(o) in have) or '国際興業' in o or o in ('東京都', '東京都交通局')
    miss = {o for o in tot if not cov(o)}
    print('名前は同じだが割合が低い', sorted([(round(hitn[o] / tot[o], 2), tot[o], o) for o in tot if norm(o) in have and hitn[o] / tot[o] < .6], reverse=True)[:150])
    print('バス停の資料', len(S), '会社', len(tot), '時刻がない会社', len(miss), '多い順', [(o, tot[o]) for o, _ in tot.most_common() if o in miss][:60])
    xt = defaultdict(dict)
    for n, la, lo, ops in S:
        o = [x for x in ops if x in miss]
        if o:  # 同じ会社の時刻がすぐ近くに入っていれば、知らせない
            u, w = math.floor(la * 200), math.floor(lo * 200)
            o = [x for x in o if not any((norm(x), u + a, w + b) in near for a in (-1, 0, 1) for b in (-1, 0, 1))]
        if o and n:
            k = (n, round(la, 3), round(lo, 3)); e = xt[(math.floor(lo * T + 1e-9), math.floor(la * T + 1e-9))].setdefault(k, [n, la, lo, set()]); e[3].update(o)
    cells, size, total = write(OUT + '/n', tiles, xt, res)
    dump(f'{OUT}/n/index.json', {'gen': today.strftime('%Y%m%d'), 'base': YMD[0], 'c': sorted(f'{a}_{b}' for a, b in cells), 'poles': npole, 'feeds': len(res)})
    size.sort(reverse=True)
    print('区画のファイル', len(size), '合計(百万文字)', round(total / 1e6), '大きい区画', size[:5])
    import html
    li = ''.join(f"<li><a href=\"{html.escape(r['f']['page'])}\" rel=\"noopener\">{html.escape(' '.join(dict.fromkeys(x for x in (r['f']['org'], r['f']['name']) if x)))}</a>（<a href=\"{html.escape(r['f']['licu'])}\" rel=\"noopener\">{html.escape(r['f']['lic'])}</a>）</li>" for r in sorted(res, key=lambda r: (r['f']['org'] or r['f']['name'])))
    open(os.path.join(OUT, '..', 'sources.html'), 'w', encoding='utf-8').write(open(HERE + '/sources_head.html', encoding='utf-8').read().replace('{n}', str(len(res))).replace('{d}', f'{today.year}年{today.month}月{today.day}日').replace('{list}', li))
    # 主な都市で、何が出るか
    C = {'札幌': (43.0686, 141.3508), '旭川': (43.7630, 142.3585), '函館': (41.7737, 140.7263), '青森': (40.8287, 140.7345), '盛岡': (39.7016, 141.1366), '仙台': (38.2601, 140.8824), '秋田': (39.7169, 140.1297), '山形': (38.2486, 140.3276), '福島': (37.7543, 140.4597), '水戸': (36.3708, 140.4763), '宇都宮': (36.5590, 139.8984), '前橋': (36.3833, 139.0731), '大宮': (35.9064, 139.6237), '千葉': (35.6131, 140.1135), '新宿': (35.6896, 139.7006), '立川': (35.6980, 139.4137), '横浜': (35.4659, 139.6223), '川崎': (35.5313, 139.6969), '新潟': (37.9122, 139.0618), '富山': (36.7013, 137.2130), '金沢': (36.5781, 136.6480), '福井': (36.0622, 136.2236), '甲府': (35.6670, 138.5690), '長野': (36.6431, 138.1886), '岐阜': (35.4096, 136.7565), '静岡': (34.9717, 138.3891), '浜松': (34.7038, 137.7347), '名古屋': (35.1709, 136.8815), '津': (34.7342, 136.5103), '大津': (35.0030, 135.8646), '京都': (34.9858, 135.7588), '大阪': (34.7025, 135.4959), '神戸三宮': (34.6946, 135.1950), '奈良': (34.6810, 135.8197), '和歌山': (34.2324, 135.1916), '鳥取': (35.4939, 134.2258), '松江': (35.4641, 133.0637), '岡山': (34.6664, 133.9177), '広島': (34.3978, 132.4752), '下関': (33.9506, 130.9217), '徳島': (34.0743, 134.5515), '高松': (34.3506, 134.0469), '松山': (33.8406, 132.7509), '高知': (33.5672, 133.5436), '小倉': (33.8868, 130.8824), '博多': (33.5897, 130.4207), '佐賀': (33.2642, 130.2976), '長崎': (32.7527, 129.8694), '熊本': (32.7900, 130.6890), '大分': (33.2328, 131.6066), '宮崎': (31.9159, 131.4320), '鹿児島中央': (31.5838, 130.5413), '那覇': (26.2144, 127.6791)}
    for c, q in C.items():
        nr_, no = Counter(), Counter(); pp = Counter()
        kx, ky = math.floor(q[1] * T), math.floor(q[0] * T)
        for a in range(-1, 2):
            for b in range(-1, 2):
                for p in tiles.get((kx + a, ky + b), ()):
                    if dist(q, p[2:4]) < .8:
                        for o in {e['a'] for e in p[5]}: nr_[o] += 1
                        for e in p[5]: pp[e['p']] += 1
                for n, la, lo, o in xt.get((kx + a, ky + b), {}).values():
                    if dist(q, (la, lo)) < .8: no.update(o)
        print('都市', c, '出る', nr_.most_common(9), '支払い', dict(pp), '出ない', no.most_common(7))
    print('かかった時間', round(time.time() - t0), '秒')
    if npole < int(os.environ.get('MIN_ALL', '60000')): sys.exit('全国ののりばの数が少なすぎるので、公開を止める')

if __name__ == '__main__': main()
