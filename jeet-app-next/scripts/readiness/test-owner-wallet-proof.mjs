import test from 'node:test';import assert from 'node:assert/strict';import {generateKeyPairSync,sign} from 'node:crypto';import {mkdtemp,readFile,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {getAddressDecoder} from '@solana/kit';
import {makeCeremony} from './mainnet-identities.mjs';import {startOwnerWalletProof} from './owner-wallet-proof.mjs';
async function fixture(){const keys=Array.from({length:4},()=>generateKeyPairSync('ed25519')),entries=keys.map(k=>getAddressDecoder().decode(k.publicKey.export({type:'spki',format:'der'}).subarray(-32))),commit='a'.repeat(40),challenge=makeCeremony(commit,entries),dir=await mkdtemp(join(tmpdir(),'jeet-synthetic-proof-'));return{keys,commit,challenge,dir};}
test('loopback Phantom proof service verifies public detached signature and refuses foreign origins, altered roles and duplicates',async()=>{
 const f=await fixture(),{server,origin}=await startOwnerWalletProof({challenge:f.challenge,sourceCommit:f.commit,outputDirectory:f.dir,port:0,hostname:'127.0.0.1'});
 try{const html=await fetch(origin);assert.equal(html.status,200);assert((await html.text()).includes('No transaction'));
 const signature=Array.from(sign(null,Buffer.from(f.challenge.messages.containmentAuthority),f.keys[1].privateKey)),body={role:'containmentAuthority',address:f.challenge.addresses.containmentAuthority,signature};
 const post=(data,from=origin)=>fetch(origin+'/proof',{method:'POST',headers:{origin:from,'content-type':'application/json'},body:JSON.stringify(data)});
 assert.equal((await post(body,'https://foreign.example')).status,400);assert.equal((await post({...body,role:'treasury'})).status,400);assert.equal((await post({...body,signature:Array(64).fill(0)})).status,400);
 const valid=await post(body);assert.equal(valid.status,200);assert.equal((await valid.json()).transactionSubmitted,false);assert(JSON.parse(await readFile(join(f.dir,'containmentAuthority-proof.json'),'utf8')).containmentAuthority);
 assert.equal((await post(body)).status,400);
 }finally{await new Promise(resolve=>server.close(resolve));await rm(f.dir,{recursive:true,force:true});}
});
test('tampered and expired non-transaction statements fail before a server starts',async()=>{
 const f=await fixture();try{const changed=structuredClone(f.challenge);changed.messages.treasury='approve transfer';await assert.rejects(startOwnerWalletProof({challenge:changed,sourceCommit:f.commit,outputDirectory:f.dir,port:0}));
 const expired=makeCeremony(f.commit,Object.values(f.challenge.addresses).slice(0,4),Date.now()-86400001);await assert.rejects(startOwnerWalletProof({challenge:expired,sourceCommit:f.commit,outputDirectory:f.dir,port:0}));}finally{await rm(f.dir,{recursive:true,force:true});}
});
