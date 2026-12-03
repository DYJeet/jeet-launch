// Deterministic model-based fuzz against the actual persistent SQLite limiter.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { PersistentRequestLimiter } from '../src/lib/shared-backend.ts';

test('seeded quota fuzz matches an independent ledger across scopes, clock rollback and repeated database reopen',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'jeet-quota-fuzz-'));
 const quotas={readClient:3,readGlobal:7,writeClient:2,writeGlobal:5,uploadClient:2,uploadGlobal:3,uploadDaily:5};
 let limiter;
 try {
  for(const seed of [6535,0xdeadbeef,0xffffffff]) {
   let state=seed>>>0,wall=0,highwater=0;
   const random=max=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state%max;};
   const ledger=new Map(),path=join(dir,String(seed)+'.sqlite');
   limiter=new PersistentRequestLimiter(path,quotas);
   for(let i=0;i<2000;i++) {
    wall=Math.max(0,wall+(random(5)===0?-random(7200000):random(120000)));
    highwater=Math.max(highwater,wall);
    const scope=['read','write','upload'][random(3)],client=random(6).toString(16).repeat(64);
    const duration=scope==='upload'?3600000:60000;
    const window=Math.floor(highwater/duration),day=Math.floor(highwater/86400000);
    const entries=[[`${scope}:${window}:*`,quotas[scope+'Global']],
      [`${scope}:${window}:${client}`,quotas[scope+'Client']],
      ...(scope==='upload'?[[`day:${day}:*`,quotas.uploadDaily]]:[])];
    const expected=entries.every(([key,limit])=>(ledger.get(key)??0)<limit);
    assert.equal(limiter.admit(client,scope,wall),expected,`seed=${seed} step=${i} scope=${scope}`);
    if(expected)for(const [key] of entries)ledger.set(key,(ledger.get(key)??0)+1);
    if(i%73===0){limiter.close();limiter=new PersistentRequestLimiter(path,quotas);}
   }
   limiter.close();limiter=undefined;
  }
 }finally{limiter?.close();await rm(dir,{recursive:true,force:true});}
});
