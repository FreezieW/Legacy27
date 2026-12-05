import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as S from '../server/v40/store.mjs';
import * as R from '../server/v40/competitive.mjs';
async function test(S,R,c,assert){
 const a='00000000-0000-4000-8000-000000000001',b='00000000-0000-4000-8000-000000000002',m='00000000-0000-4000-8000-000000000003';
 const req=S.friendTransition(null,a,b,'request');
 assert(req.requester===a&&req.state==='pending','request');
 function throws(fn){let yes=false;try{fn()}catch{yes=true}assert(yes,'expected rejection');}
 throws(()=>S.friendTransition(req,b,a,'request'));throws(()=>S.friendTransition(req,a,b,'accept'));
 assert(S.friendTransition(req,b,a,'accept').state==='accepted','recipient accepts');
 assert(S.friendTransition(req,b,a,'decline')===null&&S.friendTransition(req,a,b,'cancel')===null,'decline/cancel');
 throws(()=>S.friendTransition(req,b,a,'cancel'));throws(()=>S.friendTransition(null,a,a,'request'));
 assert(S.friendTransition({...req,state:'accepted'},a,b,'remove')===null,'remove');
 let status='active',progress=new Map([[a,R.newProfile(c)],[b,R.newProfile(c)]]),weeks=new Map(),settlements=0,commands=[];
 const fake={async query(sql,args=[]){
   commands.push(sql);
   if(sql.startsWith('SELECT id,mode,status'))return {rows:[{id:m,mode:'rivals',status,week:'2026-12-03',weekend:'2026-12-04'}]};
   if(sql.startsWith('SELECT user_id,side'))return {rows:[{user_id:a,side:0},{user_id:b,side:1}]};
   if(sql.startsWith('SELECT progress FROM legacy_v40_profiles'))return {rows:[{progress:progress.get(args[0])}]};
   if(sql.startsWith('SELECT progress FROM legacy_v40_weeks'))return {rows:[{progress:weeks.get(args[0])??R.newWeek(progress.get(args[0]))}]};
   if(sql.startsWith('UPDATE legacy_v40_profiles'))progress.set(args[0],JSON.parse(args[1]));
   if(sql.startsWith('UPDATE legacy_v40_weeks'))weeks.set(args[0],JSON.parse(args[2]));
   if(sql.startsWith('UPDATE legacy_v40_matches')){status=args[1];settlements++;}
   return {rows:[]};
 }};
 const service=new S.CompetitiveStore({pool:fake,tx:fn=>fn(fake),config:c});
 const first=await service.settle(m,[3,1]),second=await service.settle(m,[99,0]);
 assert(!first.duplicate&&second.duplicate&&settlements===1&&weeks.get(a).wins===1&&weeks.get(b).wins===0,'idempotent settlement logic');
 assert(progress.get(a).qualification===c.rivals.qualificationPoints[0],'server win points');
 // Mocked SQL is a unit test, not a PostgreSQL transaction/concurrency test.
}

await test(S,R,JSON.parse(readFileSync(new URL('../server/v40/config.json',import.meta.url),'utf8')),assert);
console.log('V40 store unit tests passed (mock SQL, not PostgreSQL integration)');
