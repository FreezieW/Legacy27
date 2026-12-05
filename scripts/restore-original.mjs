import {readFileSync,readdirSync,mkdirSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const dir=new URL('../original/parts/',import.meta.url);
const names=readdirSync(dir).filter(x=>/^\d{3}\.part$/.test(x)).sort();
if(names.length!==12)throw new Error('V39 archive incomplete');
const data=Buffer.concat(names.map(n=>readFileSync(new URL(n,dir))));
if(createHash('sha256').update(data).digest('hex')!=='bd8bef011952cdfc348526d386e64e4a931fefbc6ef48ade444f72706bfdcf4e')throw new Error('V39 checksum mismatch');
const out=new URL('../public/',import.meta.url);mkdirSync(out,{recursive:true});writeFileSync(new URL('index.html',out),data);console.log('V39 original SHA-256 verified');
