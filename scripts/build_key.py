"""公共交通オープンデータセンターの登録者だけが使える時刻表を取り込む。
使い方: ODPT_TOKEN=鍵 python3 -I scripts/build_key.py 作業フォルダ site/data
できたファイルはまだ暗号になっていない。必ず lock.mjs で暗号にしたものだけを公開する（使用条件で、誰でも取り出せる形での公開が禁止されているため）。
記録に鍵と取り込み先のアドレスを出さないこと。終了コード 3 = 鍵が使えない。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import datetime as dt, hashlib, json, math, multiprocessing as mp, pickle, time, urllib.parse
from collections import Counter, defaultdict
from concurrent.futures import ProcessPoolExecutor
import build_all as A
WORK, OUT, T, HERE = A.WORK, A.OUT, A.T, A.HERE
TERMS = 'https://developer.odpt.org/terms/data_basic_license.html'

def feeds(tok):
    L = []
    for l in open(HERE + '/feeds_key.txt', encoding='utf-8'):
        if l.strip() and l[0] != '#':
            n, p, page, hide = l.rstrip('\n').split('|', 3)
            L.append({'id': 'k' + hashlib.sha1(p.encode()).hexdigest()[:10], 'org': '', 'name': n, 'lic': '公共交通オープンデータ基本ライセンス', 'licu': TERMS, 'page': 'https://ckan.odpt.org/dataset/' + page,
                      'url': f"https://api.odpt.org/api/v4/files/{p}{'&' if '?' in p else '?'}acl:consumerKey={urllib.parse.quote(tok)}", 'key': hashlib.sha1(p.encode()).hexdigest()[:16], 'fixed': False, 'hide': hide})
    return L

def fetch(f):
    """取れたら空の文字、だめなら理由（アドレスは入れない）"""
    p = f"{WORK}/zip/{f['key']}.zip"
    if os.environ.get('KEY_TEST'): return '' if os.path.exists(p) else 'なし'
    err = ''
    for i in range(3):
        try:
            b = A.get(f['url'], 120)
            if b[:2] != b'PK': raise ValueError('zipではない')
            open(p, 'wb').write(b); return ''
        except Exception as e:
            c = getattr(e, 'code', 0); err = f'{type(e).__name__} {c or ""}'.strip()
            if c == 403:
                t = e.read()[:200].decode('utf-8', 'replace')
                return '鍵が違う' if 'consumerKey' in t else err
            if c in (404, 410): return err
            time.sleep(5 * (i + 1))
    return err

def main():
    tok = os.environ.get('ODPT_TOKEN', '').strip()
    if len(tok) < 20: print('鍵が短すぎる'); sys.exit(3)
    for d in ('zip', 'out'): os.makedirs(f'{WORK}/{d}', exist_ok=True)
    L, got, bad = feeds(tok), [], Counter()
    for f in L:
        e = fetch(f)
        if e: print('取得できない', f['name'], e); bad[e] += 1
        else: got.append(f)
        if bad['鍵が違う'] >= 2 and not got: print('鍵が使えない'); sys.exit(3)
        time.sleep(.3)
    for f in got: f.pop('url')
    with ProcessPoolExecutor(4, mp_context=mp.get_context('fork')) as ex: res = list(ex.map(A.process, got))
    for r in res:
        if r['st'] != 'ok': print('入れない', r['f']['name'], r['st'])
    res = [r for r in res if r['st'] == 'ok']
    if not res: print('入れられるデータがない'); sys.exit(1)
    # 公開データにすでに入っている便は入れない
    opened, cell = {}, {}
    def near(kx, ky):
        k = f'{kx}_{ky}'
        if k not in opened:
            opened[k] = S = defaultdict(list)
            c = f'{kx // T}_{ky // T}'
            if c not in cell:
                try: cell[c] = json.load(open(f'{OUT}/n/c/{c}.json', encoding='utf-8'))
                except FileNotFoundError: cell[c] = None
            if cell[c] and os.path.exists(f'{OUT}/n/t/{k}.json'):
                t = json.load(open(f'{OUT}/n/t/{k}.json', encoding='utf-8'))
                for p in t['P']:
                    f = cell[c]['f'][str(p['f'])]
                    for r in p['r']: S[(A.nkey(t['N'][p['n']]), sig(f['p'], f['x'], r['d'], str))].append(p['l'])
        return opened[k]
    def sig(pats, x, d, c): return tuple(tuple(sorted(t for s in pats[x[j]] for t in d.get(c(s), ()))) for j in range(1, 9))
    tiles, npole, dup, paid = defaultdict(list), 0, 0, Counter()
    for fi, r in enumerate(res):
        cnt = 0
        for n, la, lo, pc, rr in pickle.load(open(f"{WORK}/out/{r['f']['id']}.pkl", 'rb')):
            kx, ky = math.floor(lo * T + 1e-9), math.floor(la * T + 1e-9); keep = []
            for e in rr:
                k = (A.nkey(n), sig(r['pats'], r['x'], e['d'], int))
                if any(k[1]) and any(A.dist(q, (la, lo)) < .15 for a in (-1, 0, 1) for b in (-1, 0, 1) for q in near(kx + a, ky + b).get(k, ())): dup += 1; continue
                e['a'] = A.short_co(e['a'])
                if e['p'] == 2 and not e['q'] and not e['t']: e['p'] = A.paid_by(e['a'], la, lo, e['s'] + ' ' + e['h'])
                paid[e['p']] += 1; keep.append(e)
            if keep: tiles[(kx, ky)].append((fi, n, la, lo, pc, keep)); cnt += 1
        npole += cnt; print('読めた', r['f']['name'], 'のりば', cnt, r['ag'][:4], '期限', r['last'], '支払いの記入', r['pay'])
    D = WORK + '/plain'
    cells, size, total = A.write(D, tiles, {}, res)
    now = dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=9)
    A.dump(D + '/index.json', {'gen': A.today.strftime('%Y%m%d'), 'at': now.strftime('%Y年%-m月%-d日 %-H時%M分'), 'base': A.YMD[0], 'c': sorted(f'{a}_{b}' for a, b in cells), 'poles': npole, 'names': [r['f']['name'] for r in res], 'hide': [r['f']['hide'] for r in res if r['f']['hide']]})
    print('のりば', npole, '会社', len(res), '重なりを除いた数', dup, '区画', len(size), '合計(百万文字)', round(total / 1e6, 1), '支払い', dict(paid))

if __name__ == '__main__': main()
