"""登録が要る時刻表の一覧を、公開のカタログから作る（中身は取らない）"""
import re, html, time, urllib.request, urllib.parse
B='https://ckan.odpt.org'
def get(u):
    for i in range(3):
        try: return urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'norikae-bus-build/1.0'}),timeout=60).read().decode('utf-8','replace')
        except Exception as e: err=e; time.sleep(3)
    print('ERR',u,err); return ''
seen=[]
for lic in ('odpt-ptodbl','odpt-ptodcll'):
    for pg in range(1,12):
        h=get(f'{B}/dataset/?license_id={lic}&res_format='+urllib.parse.quote('GTFS/GTFS-JP')+f'&page={pg}')
        l=[x for x in re.findall(r'<h2 class="dataset-heading">\s*(?:<[^>]*>\s*)*?<a href="(/dataset/[^"]+)"[^>]*>(.*?)</a>',h,re.S)]
        if not l: break
        seen+=[(lic,a,html.unescape(re.sub(r'\s+',' ',b)).strip()) for a,b in l]
        time.sleep(.5)
print('件数',len(seen))
for lic,p,t in seen:
    if lic=='odpt-ptodcll': print('CHALLENGE',t,p); continue
    d=get(B+p); time.sleep(.4)
    fix=set(html.unescape(x) for x in re.findall(r'https?://api[^"<\s]+date=(?:current|next|prev)[^"<\s]*',d))
    res=list(dict.fromkeys(re.findall(r'href="('+re.escape(p)+r'/resource/[^"?]+)"',d)))
    tags=re.findall(r'class="tag"[^>]*>([^<]*)<',d)
    out=[]
    for r in res[:12]:
        x=get(B+r); time.sleep(.3)
        u=[html.unescape(v) for v in re.findall(r'href="(https?://api[^"]+)"',x) if 'files' in v]
        per=re.search(r'有効期間[^<]*',x)
        out.append(((u or ['?'])[0].split('consumerKey')[0], per.group(0)[:50] if per else ''))
    print('SET',t,'|',p,'|',tags,'|固定',list(fix)[:3])
    for o in out: print('   ',*o)
for u in ('https://api.odpt.org/api/v4/files/odpt/KeioBus/AllLines.zip?date=current','https://api.odpt.org/api/v4/files/odpt/KeioBus/AllLines.zip?date=current&acl:consumerKey=test'):
    try: r=urllib.request.urlopen(u,timeout=30); print(r.status)
    except Exception as e: print('鍵なし・でたらめの鍵',getattr(e,'code',''),e, (e.read()[:200] if hasattr(e,'read') else ''))
