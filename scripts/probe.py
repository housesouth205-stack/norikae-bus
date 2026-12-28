import gzip,json,urllib.request,collections
UA={'User-Agent':'norikae-bus-build/1.0 (weekly GitHub Actions job)'}
r=urllib.request.urlopen(urllib.request.Request('https://api.gtfs-data.jp/v2/files',headers=UA),timeout=120).read()
d=json.loads(gzip.decompress(r) if r[:2]==b'\x1f\x8b' else r)
b=d['body'];print(len(b));print(json.dumps(b[0],ensure_ascii=False,indent=1))
C=collections.Counter
print(C((f.get('feed_license') or f.get('license') or f.get('feed_license_id'),f.get('feed_license_url')) for f in b).most_common())
print('orgs',len({f['organization_id'] for f in b}))
for f in sorted(b,key=lambda f:(f.get('feed_pref_id') or 0)):print(f.get('feed_pref_id'),f['organization_id'],f['feed_id'],f.get('organization_name'),f.get('feed_name'),f.get('file_from_date'),f.get('file_to_date'),sep='|')
