// build_key.py が作ったファイルを、鍵を知っている人だけが開ける形（AES-256-GCM）にする
// 使い方: ODPT_TOKEN=鍵 node scripts/lock.mjs 元のフォルダ 出す先のフォルダ
import {createCipheriv,pbkdf2Sync,randomBytes} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {readFileSync,writeFileSync,readdirSync,mkdirSync,rmSync} from 'node:fs';
const [src,out]=process.argv.slice(2),tok=(process.env.ODPT_TOKEN||'').trim();
if(tok.length<20){console.log('鍵が短すぎる');process.exit(3)}
const meta={v:1,salt:'norikae-bus/k1',iter:310000},key=pbkdf2Sync(tok,meta.salt,meta.iter,32,'sha256');
rmSync(out,{recursive:true,force:true});mkdirSync(out+'/c',{recursive:true});mkdirSync(out+'/t');
let n=0,b=0;
function put(name){ // 名前も一緒に確かめるので、別のファイルと入れ替えられない
 const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key,iv);c.setAAD(Buffer.from(name));
 const x=Buffer.concat([iv,c.update(gzipSync(readFileSync(`${src}/${name}.json`),{level:9})),c.final(),c.getAuthTag()]);
 writeFileSync(`${out}/${name}.bin`,x);n++;b+=x.length}
put('index');for(const d of['c','t'])for(const f of readdirSync(`${src}/${d}`))put(`${d}/${f.replace(/\.json$/,'')}`);
meta.gen=JSON.parse(readFileSync(src+'/index.json','utf8')).gen;meta.made=Date.now();
writeFileSync(out+'/meta.json',JSON.stringify(meta));console.log('暗号にしたファイル',n,'合計(MB)',(b/1e6).toFixed(1));
