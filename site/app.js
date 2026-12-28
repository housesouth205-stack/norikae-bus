'use strict';
const $=i=>document.getElementById(i),API='https://api.transit.ls8h.com/api/v1/';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const store={get(k,d){try{return JSON.parse(localStorage.getItem('nb.'+k))??d}catch{return d}},set(k,v){try{localStorage.setItem('nb.'+k,JSON.stringify(v))}catch{}}};
const p2=n=>String(n).padStart(2,'0');
// 端末の地域に関係なく日本時間で動かす
function jst(add=0){const d=new Date(Date.now()+324e5+add*864e5);return{day:d.toISOString().slice(0,10),min:d.getUTCHours()*60+d.getUTCMinutes(),wd:'日月火水木金土'[d.getUTCDay()]}}
const hm=m=>`${Math.floor(m/60)%24}:${p2(m%60)}`,ymd=d=>d.replace(/-/g,'');
const mins=t=>+t.slice(0,2)*60+ +t.slice(3,5);
async function getJSON(u,ms=15000){const c=new AbortController(),t=setTimeout(()=>c.abort(),ms);try{const r=await fetch(u,{signal:c.signal});if(!r.ok)throw Object.assign(Error('HTTP '+r.status),{status:r.status});return await r.json()}finally{clearTimeout(t)}}

/* ---------- 電車 ---------- */
const IKE={name:'池袋',lat:35.729503,lon:139.71044};
const T={from:IKE,to:null,mode:'now',day:jst().day,time:hm(jst().min).padStart(5,'0'),open:0,res:null,edit:null,...store.get('train',{})};
T.res=null;T.open=0;T.edit=null;T.mode='now';T.day=jst().day;T.time=hm(jst().min).padStart(5,'0');
const LINES={'Tobu.Tojo':'東武東上線','Tobu.TojoKoshigaya':'東武東上線','Tobu.Ogose':'東武越生線','Tobu.TobuSkytree':'東武スカイツリーライン','Tobu.TobuSkytreeBranch':'東武スカイツリーライン','Tobu.Isesaki':'東武伊勢崎線','Tobu.Nikko':'東武日光線','Tobu.TobuUrbanPark':'東武アーバンパークライン','Tobu.Kameido':'東武亀戸線','Tobu.Daishi':'東武大師線','Seibu.Ikebukuro':'西武池袋線','Seibu.SeibuYurakucho':'西武有楽町線','Seibu.SeibuChichibu':'西武秩父線','Seibu.Toshima':'西武豊島線','Seibu.Sayama':'西武狭山線','Seibu.Shinjuku':'西武新宿線','Seibu.Haijima':'西武拝島線','Seibu.Kokubunji':'西武国分寺線','Seibu.Tamako':'西武多摩湖線','Seibu.Seibuen':'西武園線','Seibu.Tamagawa':'西武多摩川線','Seibu.Yamaguchi':'西武山口線','Keio.Keio':'京王線','Keio.KeioNew':'京王新線','Keio.Inokashira':'京王井の頭線','Keio.Sagamihara':'京王相模原線','Keio.Takao':'京王高尾線','Keio.Dobutsuen':'京王動物園線','Keio.Keibajo':'京王競馬場線','Tokyu.Toyoko':'東急東横線','Tokyu.Meguro':'東急目黒線','Tokyu.DenEnToshi':'東急田園都市線','Tokyu.Oimachi':'東急大井町線','Tokyu.Ikegami':'東急池上線','Tokyu.TokyuTamagawa':'東急多摩川線','Tokyu.Setagaya':'東急世田谷線','Tokyu.Kodomonokuni':'こどもの国線','Tokyu.TokyuShinYokohama':'東急新横浜線','Odakyu.Odawara':'小田急小田原線','Odakyu.Enoshima':'小田急江ノ島線','Odakyu.Tama':'小田急多摩線','Keisei.Main':'京成本線','Keisei.KeiseiMain':'京成本線','Keisei.Oshiage':'京成押上線','Keisei.KeiseiOshiage':'京成押上線','Keisei.NaritaSkyAccess':'成田スカイアクセス線','Keisei.Chiba':'京成千葉線','Keisei.Chihara':'京成千原線','Keisei.Matsudo':'京成松戸線','Keisei.Kanamachi':'京成金町線','Keikyu.Main':'京急本線','Keikyu.Airport':'京急空港線','Keikyu.Kurihama':'京急久里浜線','Keikyu.Zushi':'京急逗子線','Keikyu.Daishi':'京急大師線','TokyoMetro.Ginza':'銀座線','TokyoMetro.Marunouchi':'丸ノ内線','TokyoMetro.MarunouchiBranch':'丸ノ内線','TokyoMetro.Hibiya':'日比谷線','TokyoMetro.Tozai':'東西線','TokyoMetro.Chiyoda':'千代田線','TokyoMetro.Yurakucho':'有楽町線','TokyoMetro.Hanzomon':'半蔵門線','TokyoMetro.Namboku':'南北線','TokyoMetro.Fukutoshin':'副都心線','Toei.Asakusa':'都営浅草線','Toei.Mita':'都営三田線','Toei.Shinjuku':'都営新宿線','Toei.Oedo':'都営大江戸線','Toei.Arakawa':'都電荒川線','Toei.NipporiToneri':'日暮里・舎人ライナー','TWR.Rinkai':'りんかい線','Yurikamome.Yurikamome':'ゆりかもめ','MIR.TsukubaExpress':'つくばエクスプレス','TokyoMonorail.HanedaAirport':'東京モノレール','TamaMonorail.TamaMonorail':'多摩モノレール','SaitamaRailway.SaitamaRailway':'埼玉高速鉄道線','ToyoRapid.ToyoRapid':'東葉高速線','ToyoRapidRailway.ToyoRapid':'東葉高速線','Hokuso.Hokuso':'北総線','Sotetsu.Main':'相鉄本線','Sotetsu.Izumino':'相鉄いずみ野線','Sotetsu.SotetsuShinYokohama':'相鉄新横浜線','YokohamaMunicipal.Blue':'横浜市営地下鉄ブルーライン','YokohamaMunicipal.Green':'横浜市営地下鉄グリーンライン','Minatomirai.Minatomirai':'みなとみらい線','YokohamaMinatomiraiRailway.Minatomirai':'みなとみらい線','JR-East.Yamanote':'山手線','JR-East.SaikyoKawagoe':'埼京線','JR-East.ShonanShinjuku':'湘南新宿ライン','JR-East.ChuoRapid':'中央線快速','JR-East.ChuoSobuLocal':'中央・総武線各停','JR-East.KeihinTohokuNegishi':'京浜東北線'};
const OPER={Tobu:'東武線',Seibu:'西武線',Keio:'京王線',Tokyu:'東急線',Odakyu:'小田急線',Keisei:'京成線',Keikyu:'京急線',TokyoMetro:'東京メトロ',Toei:'都営線',Sotetsu:'相鉄線'};
const cjk=/[\u3040-\u30ff\u3400-\u9fff々〆]/;
// 「池袋 Ikebukuro」→「池袋」。日本語が無い名前はそのまま
const ja=s=>{s=String(s||'').trim();if(!cjk.test(s))return s;return s.split(/\s+/).filter(x=>cjk.test(x)||/^(F|TJ|S-TRAIN|THライナー)$/.test(x)).join(' ')||s};
const lineKey=s=>{const m=/([A-Z][A-Za-z-]*)\.([A-Z]\w*)\./.exec(s||'');return m?[m[1],m[2]]:null};
const SHIN={'tokaido-shinkansen':'東海道新幹線','sanyo-shinkansen':'山陽新幹線','kyushu-shinkansen':'九州新幹線'};
function lineName(l){
 const sh=SHIN[l.feedIds?.[0]];if(sh)return sh;
 if(cjk.test(l.routeName||'')){const n=ja(l.routeName);return/回り/.test(n)?n:n.replace(/[（(][^）)]*(方面|上り|下り|[〜～・])[^）)]*[）)]$/,'')||n}
 for(const s of[l.from?.id,l.tripId,l.to?.id]){const k=lineKey(String(s||'').replace(/odpt\.\w+:/g,''));if(k&&LINES[k.join('.')])return LINES[k.join('.')]}
 const k=lineKey(l.tripId);return k&&OPER[k[0]]||l.routeName||'電車'}
function bound(l){
 let h=l.headsign||'',type=ja(l.trainType||'');
 const m=/^[(（]([^)）]+)[)）]\s*(.*)$/.exec(h);if(m){type=ja(m[1]);h=m[2]}
 h=ja(h);if(type&&h.startsWith(type+' '))h=h.slice(type.length+1);
 const g=/^(\S*号)\s+(.+)$/.exec(h);if(g){type=[type,g[1]].filter(Boolean).join(' ');h=g[2]}
 return{type,dest:h.replace(/行き?$/,'')}}
const isExp=t=>/号$|特急|ライナー|TRAIN|Liner|エクスプレス|新幹線/.test(t)&&!/^(快速|通勤|準)特急/.test(t);
const col=c=>/^#?[0-9a-f]{6}$/i.test(c||'')?'#'+c.replace('#',''):'#6b7a90';
const km=(a,b)=>Math.hypot((a.lat-b.lat)*111,(a.lon-b.lon)*90.3);

const sugCache=new Map();
// 同じ名前の駅を見分けるため、東京から遠い駅には、いちばん近い県庁所在地の県名を付ける（目安）
const PREF='北海道43.06,141.35|青森40.82,140.74|岩手39.7,141.15|宮城38.27,140.87|秋田39.72,140.1|山形38.24,140.36|福島37.75,140.47|茨城36.34,140.45|栃木36.57,139.88|群馬36.39,139.06|千葉35.6,140.12|神奈川35.45,139.64|新潟37.9,139.02|富山36.7,137.21|石川36.59,136.63|福井36.07,136.22|山梨35.66,138.57|長野36.65,138.18|岐阜35.39,136.72|静岡34.98,138.38|愛知35.18,136.91|三重34.73,136.51|滋賀35,135.87|京都35.02,135.76|大阪34.69,135.52|兵庫34.69,135.18|奈良34.69,135.83|和歌山34.23,135.17|鳥取35.5,134.24|島根35.47,133.05|岡山34.66,133.93|広島34.4,132.46|山口34.19,131.47|徳島34.07,134.56|香川34.34,134.04|愛媛33.84,132.77|高知33.56,133.53|福岡33.61,130.42|佐賀33.25,130.3|長崎32.74,129.87|熊本32.79,130.74|大分33.24,131.61|宮崎31.91,131.42|鹿児島31.56,130.56|沖縄26.21,127.68'.split('|').map(x=>{const m=/^(\D+)([\d.]+),([\d.]+)$/.exec(x);return{n:m[1],lat:+m[2],lon:+m[3]}});
const area=s=>km(s,IKE)<60?'':PREF.reduce((a,b)=>km(s,b)<km(s,a)?b:a).n+'のあたり';
async function suggest(q){
 q=q.trim().replace(/駅$/,'');if(!q)return[];
 if(sugCache.has(q))return sugCache.get(q);
 const r=await getJSON(API+'locations/suggest?limit=30&q='+encodeURIComponent(q)),g=[];
 for(const s of r.stations||[]){if(s.kind!='station'||!s.lat)continue;
  const name=ja(s.name).replace(/(?!^)駅$/,''),e=g.find(x=>x.name==name&&km(x,s)<1.2),k=lineKey(s.id.replace(/^.*odpt\.Station:/,'')),
   ln=k&&LINES[k.join('.')]||(cjk.test(s.feedName)&&!/分割|由来|Operator/.test(s.feedName)?s.feedName.replace(/（研究用）|（JR(西日本|東海|四国|九州|北海道|東日本)）$/g,'').replace(/（[^）]*[〜～][^）]*）$/,''):/東武|西武|京王|東急|小田急|京成|京急/.exec(s.feedName)?.[0]||'');
  if(e){if(ln&&!e.lines.includes(ln))e.lines.push(ln);e.w+=s.weight||0;if((s.weight||0)>e.top){e.top=s.weight;e.lat=s.lat;e.lon=s.lon}}
  else g.push({name,lat:s.lat,lon:s.lon,lines:ln?[ln]:[],w:s.weight||0,top:s.weight||0})}
 const sc=x=>(x.name==q?0:x.name.startsWith(q)?1e3:2e3)+Math.min(900,km(x,IKE))-Math.min(60,x.w/4);
 g.sort((a,b)=>sc(a)-sc(b));const out=g.slice(0,7);
 sugCache.set(q,out);return out}

function picker(inp,box,cur,onpick){let seq=0,timer,list=[];
 const close=()=>{box.hidden=true;inp.setAttribute('aria-expanded',false)};
 const pick=s=>{const o={name:s.name,lat:s.lat,lon:s.lon};inp.value=s.name;close();inp.blur();onpick(o)};
 const look=async()=>{const n=++seq,q=inp.value;if(!q.trim())return close();
  try{const r=await suggest(q);if(n!=seq||document.activeElement!=inp)return;list=r;
   box.innerHTML=r.length?r.map((s,i)=>`<button type="button" data-i="${i}"><b>${esc(s.name)}</b><span>${esc([...s.lines.slice(0,5),area(s)].filter(Boolean).join('、'))}</span></button>`).join(''):'<p>見つかりません。漢字かひらがなで入れてください。</p>'}
  catch{if(n!=seq)return;box.innerHTML='<p>駅の一覧を読み込めませんでした。通信を確かめて、もう一度入れてください。</p>'}
  box.hidden=false;inp.setAttribute('aria-expanded',true)};
 inp.addEventListener('focus',()=>inp.select());
 inp.addEventListener('input',e=>{clearTimeout(timer);if(!e.isComposing||/[ぁ-ん一-龠]$/.test(inp.value))timer=setTimeout(look,280)});
 inp.addEventListener('compositionend',()=>{clearTimeout(timer);timer=setTimeout(look,200)});
 inp.addEventListener('keydown',async e=>{if(e.key=='Escape')close();if(e.key=='Enter'&&!e.isComposing){e.preventDefault();clearTimeout(timer);seq++;try{const r=await suggest(inp.value);if(r[0])pick(r[0])}catch{look()}}});
 inp.addEventListener('blur',()=>setTimeout(()=>{seq++;close();inp.value=cur()},220));
 box.addEventListener('pointerdown',e=>e.preventDefault());
 box.addEventListener('click',e=>{const b=e.target.closest('button');if(b)pick(list[b.dataset.i])})}
for(const k of['from','to'])picker($(k),$('sug-'+k),()=>T[k]?.name??$(k).value,o=>{T[k]=o;T.open=0;plan()});

function shape(j,from,to){
 let legs=j.legs.map(l=>({...l,dep:Math.floor(l.departureSecs/60),arr:Math.ceil(l.arrivalSecs/60)}));
 if(!legs.some(l=>l.kind=='transit'))return null;
 let ws=j.accessWalkSecs||0,we=j.egressWalkSecs||0;const wt=l=>l.arrivalSecs-l.departureSecs;
 while(legs[0].kind!='transit')ws+=wt(legs.shift());while(legs.at(-1).kind!='transit')we+=wt(legs.pop());
 legs=legs.filter(l=>l.kind=='transit').map(l=>({line:lineName(l),...bound(l),color:col(l.color),a:ja(l.from.name),b:ja(l.to.name),pc:l.from.platformCode,dep:l.dep,arr:l.arr}));
 const bare=x=>x.replace(/[（(].*$/,'').replace(/(?!^)駅$/,''),same=(x,y)=>bare(x)==bare(y);
 const f=legs[0],e=legs.at(-1);
 const w0=same(f.a,from.name)?0:Math.max(1,Math.ceil(ws/60)),w1=same(e.b,to.name)?0:Math.max(1,Math.ceil(we/60));
 return{legs,w0,w1,d:f.dep-w0,e:e.arr+w1,m:e.arr+w1-f.dep+w0,x:legs.length-1,ic:j.fare?.ic??j.fare?.ticket,icn:j.fare?.ic!=null,sf:j.legs.some(l=>SHIN[l.feedIds?.[0]])}}
let planSeq=0;const planCache=new Map();
async function plan(force){
 store.set('train',{from:T.from,to:T.to});form();
 const n=++planSeq;T.res=null;
 if(!T.from||!T.to)return trips();
 if(T.from.name==T.to.name&&km(T.from,T.to)<1.2){T.res={same:1};return trips()}
 const now=jst(),day=T.mode=='now'?now.day:T.day||now.day,time=T.mode=='now'?hm(now.min).padStart(5,'0'):T.time||'12:00';
 // 駅の中を歩く1〜3分を余分に数えられて直近の電車が抜けるため、3分ずらして聞き、範囲の外は下で除く
 const t0=mins(time),sh=T.mode=='last'?0:T.mode=='arrival'?(t0<1437?3:0):(t0>2?-3:0),ask=hm(t0+sh).padStart(5,'0');
 const q=new URLSearchParams({from:`geo:${T.from.lat},${T.from.lon}`,to:`geo:${T.to.lat},${T.to.lon}`,fromLabel:T.from.name,toLabel:T.to.name,type:T.mode=='now'?'departure':T.mode,date:ymd(day),time:ask,avoidModes:'bus',numItineraries:T.mode=='last'?3:6});
 const u=API+'plan?'+q;T.at={day,time};T.loading=1;trips();
 try{let r=!force&&planCache.get(u);if(!r){r=await getJSON(u,25000);planCache.set(u,r)}
  if(n!=planSeq)return;
  const seen=new Set();let a=(r.journeys||[]).map(j=>shape(j,T.from,T.to)).filter(j=>{if(!j)return 0;const d=j.legs[0].dep,e=j.legs.at(-1).arr;if(sh<0&&d<t0&&d>=t0-3||sh>0&&e>t0&&e<=t0+3)return 0;const k=j.legs.map(l=>l.line+l.dep+l.arr).join();return!seen.has(k)&&seen.add(k)});
  // 乗り換えが2回以上少なくて、着くのもほとんど変わらない行き方があれば、手間の多いほうは出さない
  a=a.filter(j=>!a.some(k=>k.x+2<=j.x&&k.d>=j.d-5&&k.e<=j.e+4*(j.x-k.x)));
  a.sort(T.mode=='arrival'||T.mode=='last'?(x,y)=>y.d-x.d||x.e-y.e:(x,y)=>x.e-y.e||y.d-x.d);
  T.res={a};
  if(a.length){const f=store.get('recent',[]).filter(r=>r.from.name!=T.from.name||r.to.name!=T.to.name);f.unshift({from:T.from,to:T.to});store.set('recent',f.slice(0,8));favs()}
 }catch(e){if(n!=planSeq)return;T.res={err:e.status==429?'短い時間に何度も調べたため、少しの間使えません。1分ほど待って「更新」を押してください。':navigator.onLine===false?'電波が届いていないようです。つながったら「更新」を押してください。':'電車の時刻を取れませんでした。もう一度「更新」を押すか、下のYahoo!で調べてください。'}}
 T.loading=0;try{trips()}catch{T.res={err:'結果を画面に出せませんでした。もう一度「更新」を押すか、下のYahoo!で調べてください。'};trips()}}
const yahoo=()=>{const[y,m,d]=T.at.day.split('-'),t={now:1,departure:1,arrival:4,last:2}[T.mode];return'https://transit.yahoo.co.jp/search/result?'+new URLSearchParams({from:T.from.name,to:T.to.name,y,m,d,hh:T.at.time.slice(0,2),m1:T.at.time[3],m2:T.at.time[4],type:t,shin:1,ex:1,al:0,hb:0,lb:0,sr:0})};
function trips(){
 const R=T.res,has=T.from&&T.to;$('again').hidden=!has;
 $('rt').textContent=has?`${T.from.name}から${T.to.name}`:'到着駅を入れてください';
 const md=T.at?`${+T.at.day.slice(5,7)}月${+T.at.day.slice(8)}日`:'';
 $('rn').textContent=!has||!T.at?'駅名を入れると候補が出ます。':T.mode=='now'?`今（${hm(mins(T.at.time))}）から、早く着く順`:T.mode=='departure'?`${md} ${hm(mins(T.at.time))}より後に出る、早く着く順`:T.mode=='arrival'?`${md} ${hm(mins(T.at.time))}までに着く、遅く出られる順`:`${md}の終電`;
 const y=has&&T.at?`<p class="links"><a class="pill" target="_blank" rel="noopener" href="${esc(yahoo())}">同じ条件をYahoo!で見る</a><a class="pill" target="_blank" rel="noopener" href="https://transit.yahoo.co.jp/diainfo">運行情報</a></p>`:'';
 if(!has){$('trips').innerHTML='';return}
 if(T.loading||!R){$('trips').innerHTML='<p class="msg">調べています</p>';return}
 if(R.same){$('trips').innerHTML='<p class="msg">出発と到着が同じ駅です。</p>';return}
 if(R.err||!R.a.length){$('trips').innerHTML=`<div class="msg" role="status">${esc(R.err||'この条件で乗れる電車が、このアプリのデータでは見つかりませんでした。下のYahoo!で、同じ条件のまま調べられます。')}</div>${y}`;return}
 const a=R.a,fast=Math.min(...a.map(j=>j.m)),fi=a.length>1?a.findIndex(j=>j.m==fast):-1;
 $('trips').innerHTML=a.map((j,i)=>{const o=T.open===i,f=j.legs[0],pf=platform(f);let bar='',p=null;
  for(const l of j.legs){if(p!=null&&l.dep>p)bar+=`<s style="flex:${l.dep-p};background:var(--line)"></s>`;bar+=`<s style="flex:${Math.max(1,l.arr-l.dep)};background:${l.color}"></s>`;p=l.arr}
  return`<div class="trip"><button class="sum" data-i="${i}" aria-expanded="${o}"><b>${hm(j.d)}<i>→</i>${hm(j.e)}</b><span class="m">${j.m}分</span><span>${j.legs.map(l=>l.line).filter((x,i,a)=>x!=a[i-1]).map(esc).join('、')}${pf?`　<i class="nb">${esc(pf.t)}</i>`:''}</span><span class="r">${i==fi?'<span class="tag">速い</span> ':''}${j.x?`乗換${j.x}回`:'乗換なし'}</span><span class="bar">${bar}</span></button>${o?detail(j):''}</div>`}).join('')+
  `<p class="note" style="margin-top:12px"><b>遅れや運休は入っていません。</b>止まっていないかは「運行情報」で、乗る電車ごとの番線は「Yahoo!で見る」で確かめられます。</p>`+y}
const pkey=l=>[l.a,l.line,l.b].join('|');
function platform(l){const own=store.get('pf',{})[pkey(l)];if(own)return{t:own+'番線',mine:1};if(l.pc)return{t:l.pc+'番線'};if(typeof PLATFORM!='function')return null;const p=PLATFORM(l.a,l.line,l.b,isExp(l.type)||/新幹線/.test(l.line));return p?{t:p+'番線'}:null}
function detail(j){let h='';
 if(j.w0)h+=`<div class="stn"><time>${hm(j.d)}</time><i class="dot"></i><strong>${esc(T.from.name)}</strong></div><div class="run walk"><small>${j.w0}分</small><i></i><div><span>${esc(j.legs[0].a)}まで歩く</span></div></div>`;
 j.legs.forEach((l,i)=>{const n=j.legs[i+1],pf=platform(l),k=esc(pkey(l)),ed=T.edit==pkey(l);
  h+=`<div class="stn" style="--c:${l.color}"><time>${hm(l.dep)}</time><i class="dot"></i><div><strong>${esc(l.a)}</strong>${pf?`<button class="pf${pf.mine?' mine':''}" data-pf="${k}" aria-label="${esc(pf.t)}。押すと書き直せます">${esc(pf.t)}</button>`:`<button class="pfq" data-pf="${k}">番線を書いておく</button>`}</div></div>`+
  (ed?`<div class="pfe"><input id="pfv" inputmode="numeric" maxlength="8" placeholder="例：5" aria-label="${esc(l.a)}の番線" value="${esc((store.get('pf',{})[pkey(l)])||'')}"><button class="pill" data-save="${k}">保存</button><span class="note" style="margin:0">次からこの区間に出ます。空で保存すると消えます。</span></div>`:'')+
  `<div class="run" style="--c:${l.color}"><small>${l.arr-l.dep}分</small><i></i><div><em>${esc(l.line)}</em><span>${esc([l.type,l.dest&&l.dest+'行'].filter(Boolean).join(' '))}</span></div></div><div class="stn" style="--c:${l.color}"><time>${hm(l.arr)}</time><i class="dot"></i><strong>${esc(l.b)}</strong></div>`;
  if(n){const np=platform(n);h+=`<div class="run walk"><small>${n.dep-l.arr}分</small><i></i><div><span>${n.a!=l.b?esc(n.a)+'へ歩いて、':''}${np?esc(np.t)+'へ':''}乗り換え</span></div></div>`}});
 if(j.w1)h+=`<div class="run walk"><small>${j.w1}分</small><i></i><div><span>歩く</span></div></div><div class="stn"><time>${hm(j.e)}</time><i class="dot"></i><strong>${esc(T.to.name)}</strong></div>`;
 return`<div class="leg">${h}<p class="note" style="margin:8px 0 0">運賃：${j.ic!=null?(j.sf?`${j.ic}円くらい（新幹線の指定席込み。のぞみや混む時期は、これより数百円高くなります）`:`${j.icn?'IC ':'きっぷ '}${j.ic}円`):'この経路の運賃は、無料のデータに入っていません'}</p></div>`}
function form(){for(const k of['from','to'])if(document.activeElement!=$(k))$(k).value=T[k]?.name||'';$('day').value=T.day;$('time').value=T.time;$('when').hidden=T.mode=='now';$('ltime').hidden=T.mode=='last';document.querySelectorAll('#seg button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.m==T.mode))}
function favs(){$('fav').innerHTML=store.get('recent',[]).map((r,i)=>`<button data-i="${i}">${esc(r.from.name)} → ${esc(r.to.name)}</button>`).join('')}
$('fav').onclick=e=>{const b=e.target.closest('button'),r=b&&store.get('recent',[])[b.dataset.i];if(r){T.from=r.from;T.to=r.to;T.open=0;plan()}};
$('seg').onclick=e=>{const m=e.target.dataset.m;if(m){if(T.mode=='now'){const n=jst();T.day=n.day;T.time=hm(n.min).padStart(5,'0')}T.mode=m;T.open=0;plan()}};
let wt;for(const k of['day','time'])$(k).addEventListener('change',e=>{if(!e.target.value)return;T[k]=e.target.value.slice(0,10);T.open=0;clearTimeout(wt);wt=setTimeout(plan,500)});
$('swap').onclick=()=>{[T.from,T.to]=[T.to,T.from];T.open=0;plan()};
$('again').onclick=()=>plan(true);
function savePf(k){const v=$('pfv').value.trim().replace(/番線?$/,'').normalize('NFKC'),o=store.get('pf',{});if(v)o[k]=v;else delete o[k];store.set('pf',o);T.edit=null;trips()}
$('trips').onclick=e=>{const b=e.target.closest('.sum'),p=e.target.closest('[data-pf]'),s=e.target.closest('[data-save]');
 if(s)return savePf(s.dataset.save);
 if(p){T.edit=T.edit==p.dataset.pf?null:p.dataset.pf;trips();$('pfv')?.focus();return}
 if(b){const i=+b.dataset.i;T.open=T.open===i?-1:i;T.edit=null;trips();document.querySelector(`.sum[data-i="${i}"]`).focus({preventScroll:true})}};
$('trips').addEventListener('keydown',e=>{if(e.target.id=='pfv'&&e.key=='Enter'&&!e.isComposing)savePf(T.edit)});

/* ---------- バス ---------- */
const EAST={lat:35.72985,lon:139.71275};
const B={me:null,ref:EAST,geo:'none',idx:null,all:null,allErr:0,poles:[],miss:[],kok:null,sel:null,open:null,full:null,dest:'',max:8,err:null};
let map,layer,meMark;const tiles=new Map(),G=100;
const mtr=p=>km(p,B.ref)*1000,walk=m=>Math.max(1,Math.round(m*1.25/80));
function initMap(){
 map=L.map('map',{zoomControl:false,attributionControl:true}).setView([B.ref.lat,B.ref.lon],17);map.attributionControl.setPrefix(false);
 L.control.zoom({position:'topright',zoomInTitle:'拡大',zoomOutTitle:'縮小'}).addTo(map);
 L.tileLayer('https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png',{tileSize:128,zoomOffset:1,maxZoom:19,maxNativeZoom:17,minZoom:6,attribution:'<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">地理院タイル</a>'}).addTo(map);
 layer=L.layerGroup().addTo(map);
 map.on('moveend',()=>{const c=map.getCenter();$('here').hidden=km({lat:c.lat,lon:c.lng},B.ref)<.35});
 map.on('click',()=>{if(B.sel){B.sel=null;pins()}})}
async function loadIndex(){const q='?v='+ymd(jst().day);
 if(!B.idx){B.idx=await getJSON('data/index.json'+q);
  B.kok=await getJSON('data/kokusai.json?v='+B.idx.gen).catch(()=>({stops:[]}))}
 if(!B.all)B.all=await getJSON('data/n/index.json'+q).catch(()=>null);
 if(!K.idx)await openKey();
 const g=(B.all||B.idx).gen;
 $('fdate').innerHTML=`バスの時刻は${g.slice(0,4)}年${+g.slice(4,6)}月${+g.slice(6,8)}日に取り込んだものです。毎日、自動で新しくなります。${B.all?`全国の${B.all.feeds}件の公開データと、都営バスのデータを使っています（<a href="sources.html">データの出どころ</a>）。`:''}`}
const keep=(m,k,f)=>{if(!m.has(k))m.set(k,f().catch(e=>{m.delete(k);throw e}));return m.get(k)};
async function around(c){
 const x=Math.floor(c.lon*G),y=Math.floor(c.lat*G),j=[];
 for(let a=-1;a<2;a++)for(let b=-1;b<2;b++){const k=`${x+a}_${y+b}`;if(B.idx.tiles.includes(k))j.push(keep(tiles,k,()=>getJSON(`data/t/${k}.json?v=${B.idx.gen}`)))}
 return(await Promise.all(j)).flat()}
// 都営バス以外の全国のバス。0.02度の区画を、近い9つだけ読む。Kは鍵で開くバス
const NT=50,SRC={n:{cells:new Map(),nt:new Map(),get:f=>getJSON(`data/n/${f}.json?v=${B.all.gen}`)},k:{cells:new Map(),nt:new Map(),get:f=>unlock(f)}};
async function aroundAll(c,w='n'){
 const all=w=='n'?B.all:K.idx,{cells,nt,get}=SRC[w];if(!all)throw Error('no index');
 const x=Math.floor(c.lon*NT+1e-9),y=Math.floor(c.lat*NT+1e-9),j=[];
 for(let a=-1;a<2;a++)for(let b=-1;b<2;b++){const X=x+a,Y=y+b,cell=`${Math.floor(X/NT)}_${Math.floor(Y/NT)}`,k=`${X}_${Y}`;if(!all.c.includes(cell))continue;
  j.push(keep(cells,cell,()=>get('c/'+cell).then(ce=>{for(const f of Object.values(ce.f))f.b=all.base;return ce})).then(ce=>!ce.t.includes(k)?null:keep(nt,k,()=>get('t/'+k).then(t=>unpack(t,ce,w+k)))))}
 const r=(await Promise.all(j)).filter(Boolean);
 return{poles:r.flatMap(t=>t.P),miss:r.flatMap(t=>t.X)}}
function unpack(t,ce,key){const N=t.N;
 return{P:t.P.map((p,i)=>{const f=ce.f[p.f];
  return{i:`${key}_${i}`,n:N[p.n],p:p.p||'',lat:p.l[0],lon:p.l[1],f,r:p.r.map((r,k)=>{const v=[];for(let m=0;m<r.v.length;m+=2)v.push([N[r.v[m]],r.v[m+1]]);
   return{k,s:r.s,h:N[r.h],c:'#'+(r.c||'4a5a72'),p:r.p,y:r.y||0,v,d:r.d,a:N[r.a],q:r.q||0,t:r.t||0,f}})}}),
  X:t.X.map(x=>({n:N[x[0]],lat:x[1],lon:x[2],o:x[3].map(o=>N[o])}))}}
/* 公共交通オープンデータセンターに登録した本人だけが見られるバス。
   ファイルは暗号になっていて、鍵はこの端末の中だけで使い、どこにも送らない。端末には、鍵から作った別の値だけを残す */
const K={meta:null,key:null,idx:null,err:0};
const b64=u=>btoa(String.fromCharCode(...u)),un64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function unlock(f,key=K.key){
 const r=await fetch(`data/k/${f}.bin?v=${K.meta.made}`);if(!r.ok)throw Error('HTTP '+r.status);
 const u=new Uint8Array(await r.arrayBuffer()),p=await crypto.subtle.decrypt({name:'AES-GCM',iv:u.slice(0,12),additionalData:new TextEncoder().encode(f)},key,u.slice(12));
 return new Response(new Blob([p]).stream().pipeThrough(new DecompressionStream('gzip'))).json()}
async function openKey(tok){
 if(!K.meta&&!K.no)K.meta=await getJSON('data/k/meta.json?t='+Date.now()).catch(e=>{K.no=e.status==404;return null});
 if(!K.meta)return 0;
 let raw=store.get('key',null);
 if(tok){const e=new TextEncoder(),m=await crypto.subtle.importKey('raw',e.encode(tok),'PBKDF2',false,['deriveBits']);raw=b64(new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:e.encode(K.meta.salt),iterations:K.meta.iter},m,256)))}
 if(!raw)return 0;
 try{const key=await crypto.subtle.importKey('raw',un64(raw),'AES-GCM',false,['decrypt']);K.idx=await unlock('index',key);K.key=key;K.old=0;if(tok)store.set('key',raw);return 1}
 catch(e){if(e.name=='OperationError'){K.old=!tok;return -1}K.err=1;return -2}}
function keyBox(){const o=K.idx;$('keybox').hidden=!K.meta;if(!K.meta)return;
 $('keyh').textContent=o?'鍵で出しているバス':'京王・関東・西武・小田急バスなど';$('keyin').hidden=!!o;$('keyx').hidden=!o;
 $('keyn').innerHTML=o?`${esc(o.names.join('、'))}。<br>${esc(o.at)}に取り込んだデータです。<br>公共交通オープンデータセンターが提供しているデータを加工して使っています。正しさや完全さは保証されていません。このアプリの表示のことで、バス会社へ直接問い合わせないでください。アプリについての問い合わせ先：<a href="https://github.com/housesouth205-stack/norikae-bus/issues" target="_blank" rel="noopener">このアプリの置き場所</a>${K.err?'<br><b>いまは読み込めませんでした。通信を確かめて、「現在地」を押してください。</b>':''}`
  :K.old?'鍵が新しくなったようです。新しい鍵を入れてください。':K.err?'いまは読み込めませんでした。通信を確かめて、開き直してください。':'公共交通オープンデータセンターに登録した本人だけが見られます。鍵はこの端末の中だけで使い、どこにも送りません。'}
$('keyb').onclick=async()=>{const t=$('key').value.trim();if(!t)return;
 if(!self.DecompressionStream||!crypto.subtle){$('keym').textContent='この端末では開けません。iOSを新しくしてください。';return}
 $('keyb').disabled=true;$('keym').textContent='開いています';const r=await openKey(t).catch(()=>-2);$('keyb').disabled=false;
 $('keym').textContent=r==1?'':r==-1?'鍵が合いません。前後に余分な文字がないか確かめてください。':'読み込めませんでした。通信を確かめて、もう一度押してください。';
 if(r==1){$('key').value='';await search(B.ref,false);$('keybox').scrollIntoView({block:'nearest'})}};
$('key').addEventListener('keydown',e=>{if(e.key=='Enter'&&!e.isComposing)$('keyb').click()});
$('keyx').onclick=()=>{store.set('key',null);K.idx=K.key=null;K.err=K.old=0;SRC.k.cells.clear();SRC.k.nt.clear();search(B.ref,false)};
async function search(ref,fit=true){
 B.ref=ref;B.max=8;B.open=null;B.full=null;B.sel=null;memo=null;$('here').hidden=true;
 if(fit)map.setView([ref.lat,ref.lon],Math.max(16,map.getZoom()));
 let P=[],X=[],err=null,all=0;
 try{await loadIndex();const[t,n,k]=await Promise.all([around(ref),aroundAll(ref).catch(()=>null),K.idx?aroundAll(ref,'k').catch(()=>{K.err=1;return null}):null]);P=t;if(n){P=t.concat(n.poles);X=n.miss}else all=1;if(k){K.err=0;P=P.concat(k.poles)}}catch{err='バスの時刻を読み込めませんでした。通信を確かめて、「現在地」を押してください。'}
 if(B.ref!==ref)return; // 読んでいる間に場所が変わったら、古い結果は使わない
 B.poles=P;B.miss=X;B.err=err;B.allErr=all;memo=null;bus();
 // いちばん近いのりばが地図の外なら、見える広さまで引く
 const a=listed().slice(0,3);if(fit&&a.length&&!map.getBounds().pad(-.12).contains([a[0].p.lat,a[0].p.lon]))map.fitBounds([[ref.lat,ref.lon],...a.map(x=>[x.p.lat,x.p.lon])],{padding:[60,60],maxZoom:16})}
// きょうと、日付をまたいだ前の日の便から、これから出る時刻を出す
function nexts(r,all){const n=jst(),out=[];
 for(const[add,off]of[[-1,1440],[0,0]]){const day=ymd(jst(add).day);for(const s of sv(r.f,day))for(const m of r.d[s]||[])if(all?off==0:m-off>=n.min)out.push(m-off)}
 return out.sort((a,b)=>a-b)}
// その日に走る運行日の種類。都営バスは日付ごと、全国のバスは会社ごとの表から引く
function sv(f,day){if(!f)return B.idx.dates[day]||[];
 const t=s=>Date.UTC(+s.slice(0,4),+s.slice(4,6)-1,+s.slice(6,8)),i=(t(day)-t(f.b))/864e5;return f.p[f.x[i]]||[]}
const old=f=>f?ymd(jst().day)>f.e:!B.idx?.dates[ymd(jst().day)];
const dark=c=>{const v=parseInt(c.slice(1),16);return(.299*(v>>16)+.587*(v>>8&255)+.114*(v&255))>135};
const lab=p=>{const s=String(p.p||'').normalize('NFKC').replace(/^0+(?=\d)/,'').replace(/のりば|番/g,'');return s.length<=3?s:''};
const hit=(s,q)=>s.normalize('NFKC').replace(/ヶ/g,'ケ').includes(q);
let memo=null;
function listed(){const key=B.dest+'|'+jst().min;if(memo?.key!=key)memo={key,v:listAll()};return memo.v}
function listAll(){const q=B.dest.trim().normalize('NFKC').replace(/ヶ/g,'ケ').replace(/駅$/,'');
 return B.poles.map(p=>({p,m:mtr(p),r:p.r.filter(r=>!q||hit(r.h,q)||r.v.some(v=>hit(v[0],q))).map(r=>({r,t:nexts(r)})).sort((a,b)=>(a.t[0]??9e3)-(b.t[0]??9e3))}))
 .filter(x=>x.r.length&&x.m<1600&&x.r.some(r=>r.t.length||!q)).sort((a,b)=>far(a)-far(b))}
// 全国のバスでは、きょうの便が終わったのりばを少し後ろへ回す
const far=x=>x.m+(x.p.f&&!x.r.some(y=>y.t.length)?300:0);
let shown=[];
function pay(r){const y=r.y?`大人${r.y}円`:'';
 if(r.p==2)return{t:'',c:'u',m:'支払い方は不明',s:`先払いか後払いかが、この会社のデータにありません。乗り口に整理券の機械があれば後払いです。${y}`};
 if(r.f)return r.p?{t:'先払い',c:'',s:`乗るときに払う${y&&`（${y}）`}`}:{t:'後払い',c:'b',s:`降りるときに払う${y&&`（${y}）`}。整理券があれば取る`};
 const pre=r.p!=0;return{t:pre?'先払い':'後払い',c:pre?'':'b',s:pre?`前のドアから乗って、先に払う${y&&`（${y}）`}`:'後ろのドアから乗って、降りるときに払う。整理券があれば取る'}}
const place=()=>B.ref===B.me?'現在地':B.ref===EAST?'池袋駅東口':B.ref.name?B.ref.name+'駅':'地図の中心';
function bus(){
 const q=B.dest.trim(),src=place();
 $('bt').textContent=B.ref===B.me?'近いのりば':src+'に近いのりば';
 const a=B.err||!B.idx?[]:listed();shown=a.slice(0,B.max);
 $('bn').textContent=B.err?'':`${src}から近い順。時刻表どおりの時刻です（遅れは入っていません）`;
 let h='';
 if(B.err)h=`<p class="msg" role="status">${B.err}</p>`;
 else if(!a.length)h=`<p class="msg">${B.allErr?'全国のバスの時刻を読み込めませんでした。通信を確かめて、「現在地」を押してください。':q?`「${esc(q)}」へ乗り換えなしで行けるバスは、近くに見つかりません。文字を短くするか、地図を動かして探してください。`:`歩いて行ける所に、時刻が入っているのりばがありません。${missing().length?'下の会社のバスは、近くに停留所があります。':'地図を動かすと、ほかの場所を探せます。'}`}</p>`;
 const town=a.some(x=>x.r.some(y=>!y.r.f||y.r.q!=2));
 $('stops').innerHTML=h||(!town&&missing().length&&!q?'<p class="msg">この近くの町なかのバスは、時刻のデータを使えないので出せません。下に会社名を出しています。ここに出ているのは高速バスなどです。</p>':'')+shown.map(stopRow).join('')+(B.allErr?'<p class="note">全国のバスの時刻は読み込めませんでした。都営バスだけを出しています。</p>':'');
 const cr=[...new Map(shown.filter(x=>x.p.f).map(x=>[x.p.f.n,x.p.f])).values()];
 $('credit').hidden=!cr.length;$('credit').innerHTML=cr.length?'出ているバスのデータ（加工して使用）：'+cr.map(f=>`<a href="${esc(f.u)}" target="_blank" rel="noopener">${esc(f.n)}</a>（${esc(f.l)}）`).join('、'):'';
 $('moreb').hidden=!!h||a.length<=B.max;koku();keyBox();missList();pins()}
const md=e=>`${+e.slice(4,6)}月${+e.slice(6,8)}日`;
function stopRow(x){const p=x.p,on=B.sel==p.i,n=jst().min,co=[...new Set(p.r.map(r=>r.a||''))],one=co.length==1?co[0]:'',live=x.r.some(y=>y.t.length);
 let rows=live?x.r.filter(y=>y.t.length):x.r;const cut=p.f&&rows.length>7&&B.full!=p.i?rows.length-6:0;if(cut)rows=rows.filter((y,i)=>i<6||B.open==p.i+'~'+y.r.k);
 return`<div class="stop${on?' on':''}" id="s-${esc(p.i)}"><button class="sh" data-p="${esc(p.i)}"><span class="no">${esc(lab(p)||(p.r[0].t?'電停':'バス')).replace(/バス|電停/,'<small style="font-size:13px">$&</small>')}</span><span><strong>${esc(p.n)}</strong><span>約${Math.max(10,Math.round(x.m/10)*10)}m・歩いて${walk(x.m)}分${lab(p)?`・${esc(lab(p))}番のりば`:''}${one?'・'+esc(one):''}</span></span></button>`+
 rows.map(({r,t})=>{const k=p.i+'~'+r.k,o=B.open==k,w=t[0]-n,py=pay(r);
 return`<button class="sb" data-k="${esc(k)}" aria-expanded="${o}"><span><strong>${esc(r.h)}</strong>${r.s?`<span class="rt" style="--c:${r.c};--rt:${dark(r.c)?'#111':'#fff'}">${esc(r.s.length>18?r.s.slice(0,17)+'…':r.s)}</span>`:''}${py.t?`<span class="tag">${py.t}</span>`:''}${r.q==1?' <span class="tag">予約制のことあり</span>':r.q==2?' <span class="tag">長距離</span>':''}${!one&&r.a?` <span class="co">${esc(r.a)}</span>`:''}</span><span class="nx">${t.length?`<b>${hm(t[0])}</b><small>${w<1?'まもなく':w<60?`あと${w}分`:`${Math.floor(w/60)}時間${w%60}分後`}</small>`:`<small>${old(r.f)?'時刻表の期限切れ':'きょうは終了'}</small>`}</span></button>`+(o?more(r,t,py):'')}).join('')+(cut?`<button class="pill full" data-full="${esc(p.i)}">ほかの行き先を出す（${cut}）</button>`:'')+(old(p.f)?`<p class="note end">${p.f?'この会社の時刻表は'+md(p.f.e)+'までです。':'きょうの時刻表がデータに入っていません。'}新しい時刻表が公開されると、自動で入れ替わります。</p>`:live&&x.r.some(y=>!y.t.length)?`<p class="note end">きょうは終了：${esc([...new Set(x.r.filter(y=>!y.t.length).map(y=>y.r.h))].slice(0,12).join('、'))}</p>`:'')+'</div>'}
function more(r,t,py){const q=B.dest.trim().normalize('NFKC');
 return`<div class="more"><p class="pay"><mark class="${py.c}">${py.t||py.m}</mark>${esc(py.s)}</p>${r.q==1?'<p class="note">予約がいる便があります。乗る前に、会社か市町村の案内を確かめてください。</p>':r.q==2?'<p class="note">高速バスや空港行きなど、長い距離のバスです。予約がいることがあります。</p>':''}<ul class="times" aria-label="次の発車">${t.slice(0,8).map(m=>`<li>${hm(m)}</li>`).join('')}</ul><p class="note">止まる所と、かかる時間（時刻表の目安）</p><ul class="via" style="--c:${r.c}">${r.v.map(v=>`<li class="${q&&hit(v[0],q)?'hit':''}">${esc(v[0])}<span>${v[1]<100?v[1]+'分':`${Math.floor(v[1]/60)}時間${v[1]%60}分`}</span></li>`).join('')}</ul></div>`}
function kokuNear(){return(B.kok?.stops||[]).map(s=>({...s,m:mtr(s)})).filter(s=>s.m<1200).sort((a,b)=>a.m-b.m)}
// 国際興業バスの走る地域だけで、公式ページへのボタンを出す
const inKoku=()=>B.ref.lat>35.6&&B.ref.lat<36.05&&B.ref.lon>139.4&&B.ref.lon<139.95;
// 停留所はあるのに、時刻のデータがない会社
function missing(){const g=new Map(),hide=(K.idx?.hide||[]).map(h=>new RegExp(h));for(const s of B.miss){const m=mtr(s);if(m<1000)for(const o of s.o){if(hide.some(h=>h.test(coName(o))))continue;const e=g.get(o);if(!e||m<e.m)g.set(o,{o,n:s.n,m})}}return[...g.values()].sort((a,b)=>a.m-b.m).slice(0,8)}
const coName=o=>o.replace(/\((株|有|一社|同)\)|株式会社|有限会社/g,'').trim();
function missList(){const a=missing();$('missbox').hidden=!a.length;
 $('miss').innerHTML=a.map(x=>`<div class="mi"><span><strong>${esc(coName(x.o))}</strong><span>${esc(x.n)}（約${Math.max(10,Math.round(x.m/10)*10)}m）</span></span><a class="pill" target="_blank" rel="noopener" href="https://www.google.com/search?q=${encodeURIComponent(coName(x.o)+' バス '+x.n+' 時刻表')}" aria-label="${esc(coName(x.o))}の時刻を検索">時刻を検索</a></div>`).join('')}
function koku(){$('koku').hidden=!inKoku();const a=kokuNear(),names=[];const l=a.filter(s=>!names.includes(s.n)&&names.push(s.n)).slice(0,4);
 $('kn').textContent='時刻は公式ページで見ます（会社のデータに使用条件があり、このアプリには載せられません）。'+(l.length?'停留所の名前を押すとコピーされるので、公式ページの検索に貼り付けられます。':B.kok?.stops?.length?'近くに国際興業の停留所は見つかりません。':'');
 $('kstops').innerHTML=l.map(s=>`<div class="stop${B.sel==s.i?' on':''}" id="s-${esc(s.i)}"><button class="sh" data-c="${esc(s.n)}" data-p="${esc(s.i)}"><span class="no k">国</span><span><strong>${esc(s.n)}</strong><span>約${Math.max(10,Math.round(s.m/10)*10)}m・歩いて${walk(s.m)}分${s.r?.length?'・'+esc(s.r.slice(0,6).join('、')):''}</span></span></button></div>`).join('')}
function pin(o,txt,cls,on,label,alt){const w=Math.max(34,18+txt.length*10);
 return L.marker([o.lat,o.lon],{icon:L.divIcon({className:`pin ${cls}${on?' on':''}`,html:esc(txt)+(on?`<em>${esc(label)}</em>`:''),iconSize:[w,34],iconAnchor:[w/2,42]}),alt,title:alt,zIndexOffset:on?1000:cls?-50:0,keyboard:true}).on('click',()=>select(o.i,true))}
function pins(){if(!map)return;layer.clearLayers();
 for(const s of kokuNear().slice(0,40))pin(s,'国','k',B.sel==s.i,s.n+'（国際興業）',s.n+' 国際興業').addTo(layer);
 for(const x of B.err?[]:listed().slice(0,40)){const f=x.r.find(y=>B.open==x.p.i+'~'+y.r.k)||x.r[0];pin(x.p,lab(x.p)||(x.p.r[0].t?'電停':'バス'),'',B.sel==x.p.i,f.t.length?`${f.r.h} ${hm(f.t[0])}`:x.p.n,`${x.p.n} ${f.r.h}`).addTo(layer)}
 if(B.me){meMark=L.marker([B.me.lat,B.me.lon],{icon:L.divIcon({className:'me',iconSize:[22,22]}),interactive:false,zIndexOffset:-100,alt:'現在地'}).addTo(layer)}}
function select(i,scroll){B.sel=i;const k=listed().findIndex(x=>x.p.i==i);if(k>=B.max)B.max=k+1;bus();
 const el=document.getElementById('s-'+i);if(scroll)el?.scrollIntoView({block:'nearest',behavior:'smooth'});
 const o=B.poles.find(p=>p.i==i)||B.kok?.stops.find(s=>s.i==i);if(o&&!map.getBounds().pad(-.18).contains([o.lat,o.lon]))map.panTo([o.lat,o.lon])}
$('stops').onclick=e=>{const s=e.target.closest('.sh'),b=e.target.closest('.sb'),u=e.target.closest('[data-full]');if(u){B.full=u.dataset.full;bus();return}
 if(s){select(s.dataset.p);$('map').scrollIntoView({block:'nearest',behavior:'smooth'})}
 if(b){const k=b.dataset.k;B.open=B.open==k?null:k;B.sel=k.split('~')[0];bus();document.querySelector(`.sb[data-k="${CSS.escape(k)}"]`)?.focus({preventScroll:true})}};
$('kstops').onclick=async e=>{const s=e.target.closest('.sh');if(!s)return;let ok=0;try{await navigator.clipboard.writeText(s.dataset.c);ok=1}catch{}select(s.dataset.p);$('kn').textContent=ok?`「${s.dataset.c}」をコピーしました。下の公式ページを開いて、検索欄に貼り付けてください。`:`「${s.dataset.c}」を、下の公式ページの検索欄に入れてください。`};
$('moreb').onclick=()=>{B.max+=8;bus()};
let dt;$('dest').addEventListener('input',e=>{clearTimeout(dt);dt=setTimeout(()=>{B.dest=e.target.value;B.open=null;B.full=null;B.max=8;bus()},250)});
$('dest').addEventListener('keydown',e=>{if(e.key=='Enter'&&!e.isComposing)e.target.blur()});
$('here').onclick=()=>{const c=map.getCenter();$('spot').value='';if(B.geo=='ok')B.geo='spot';search({lat:c.lat,lon:c.lng},false)};
const GEO={
 wait:'<p>現在地を調べています。iPhoneに確認が出たら「許可」を押してください。</p>',
 denied:'<p><b>現在地が使えない設定になっています。</b>今は池袋駅東口の周りを出しています。駅名を下の「ほかの場所で見る」に入れても探せます。現在地を使うには、iPhoneの設定で次のようにします。</p><ol><li>「設定」を開き、「プライバシーとセキュリティ」、「位置情報サービス」の順に進む</li><li>位置情報サービスをオンにし、一覧の「SafariのWebサイト」を「使用中のみ」にする</li><li>この画面に戻り、「現在地」を押す</li></ol>',
 fail:'<p>現在地を取れませんでした。空の見える所で、もう一度「現在地」を押してください。今は池袋駅東口の周りを出しています。駅名を下の「ほかの場所で見る」に入れても探せます。</p>',
 none:'<p>この端末では現在地を使えません。下の「ほかの場所で見る」に駅名を入れて探してください。</p>'};
function geoMsg(k){B.geo=k;$('geo').hidden=!GEO[k];$('geo').innerHTML=GEO[k]||''}
function locate(){
 if(!navigator.geolocation){geoMsg('none');return search(B.ref)}
 geoMsg('wait');
 navigator.geolocation.getCurrentPosition(async p=>{if(B.geo!='wait')return;geoMsg('ok');B.me={lat:p.coords.latitude,lon:p.coords.longitude};await search(B.me)},
  e=>{if(B.geo!='wait')return;geoMsg(e.code==1?'denied':'fail');if(!B.poles.length&&!B.ref.name)search(EAST)},{enableHighAccuracy:true,timeout:12000,maximumAge:20000})}
$('gps').onclick=()=>{$('spot').value='';locate()};
picker($('spot'),$('sug-spot'),()=>B.ref.name||'',o=>{geoMsg('spot');search(o)});

/* ---------- 画面の切り替え ---------- */
function tab(t){for(const k of['train','bus']){$(k).hidden=t!=k;$('tab-'+k).setAttribute('aria-selected',t==k)}store.set('tab',t);
 if(t=='bus'){if(!map){initMap();search(EAST);locate()}else map.invalidateSize()}}
$('tab-train').onclick=()=>tab('train');$('tab-bus').onclick=()=>tab('bus');
// 開きっぱなしでも時刻が古くならないようにする
let last=jst().min;
setInterval(()=>{const n=jst().min;if(n!=last&&!document.hidden){last=n;if(!$('bus').hidden&&B.idx)bus()}},5000);
document.addEventListener('visibilitychange',()=>{if(document.hidden)return;const n=jst().min;if(n==last)return;last=n;
 if(!$('bus').hidden){if(B.geo=='ok')locate();else bus()}else if(T.mode=='now'&&T.to&&!T.edit)plan()});
form();favs();if(T.to)plan();else trips();tab(store.get('tab','train'));
