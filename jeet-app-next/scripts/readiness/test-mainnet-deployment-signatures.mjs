import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,createPrivateKey} from 'node:crypto';
import {getAddressDecoder,getTransactionDecoder} from '@solana/kit';
import {mainnetReleaseIdentityBytes} from '../../src/lib/mainnet-release-identity.ts';
import {quoteMainnetDeployment} from './mainnet-deployment-quote.mjs';
import {MAINNET_GENESIS} from '../../src/lib/wallet-environment.ts';
import {deploymentSigningBatch,deploymentBatchHash,signDeploymentBatch,assembleDeploymentBatch} from './mainnet-deployment-signatures.mjs';
async function fixture(){const keys={},roles={};for(const role of ['program','containmentAuthority','payer','upgradeAuthority','buffer']){keys[role]=generateKeyPairSync('ed25519').privateKey;roles[role]=getAddressDecoder().decode(generatePublic(keys[role]));}
 const binary=Buffer.alloc(2051,12);Buffer.from('7f454c46','hex').copy(binary);binary.set(mainnetReleaseIdentityBytes(roles.program,roles.containmentAuthority),8);
 const rpc=new Proxy({}, {get:(_,name)=>(...args)=>({send:async()=>{switch(name){case 'getGenesisHash':return MAINNET_GENESIS;case 'getMinimumBalanceForRentExemption':return 1000000n;case 'getLatestBlockhash':return {value:{blockhash:'11111111111111111111111111111111',lastValidBlockHeight:250n}};case 'getFeeForMessage':return {value:5000n};case 'getBlockHeight':return 100n;default:throw Error('Forbidden RPC '+name);}}})});
 return {keys,binary,quote:await quoteMainnetDeployment(rpc,{...roles,binary,expectedHash:createHash('sha256').update(binary).digest('hex'),capacity:4096},{minimumIntervalMs:0})};}
import {createPublicKey} from 'node:crypto';
const generatePublic=key=>createPublicKey(key).export({type:'spki',format:'der'}).subarray(-32);
test('encrypted owner-format keys sign exact reconstructed loader rows without private export; all wire signatures verify',async()=>{
 const f=await fixture();f.quote.sourceCommit='a'.repeat(40);const batch=await deploymentSigningBatch(f.quote,f.binary,'a'.repeat(40),[0,1,f.quote.plan.rows.length-2,f.quote.plan.rows.length-1]),digest=deploymentBatchHash(batch);
 const parts=[];for(const role of ['program','payer','upgradeAuthority','buffer']){const pem=f.keys[role].export({type:'pkcs8',format:'pem',cipher:'aes-256-cbc',passphrase:'SYNTHETIC TEST ONLY'});const encrypted=createPrivateKey({key:pem,format:'pem',passphrase:'SYNTHETIC TEST ONLY'});parts.push(signDeploymentBatch(batch,encrypted,digest));}
 const wires=assembleDeploymentBatch(batch,parts,digest);assert.equal(wires.length,4);for(const row of wires)assert(getTransactionDecoder().decode(Buffer.from(row.wireBase64,'base64')).messageBytes.length>0);
 await assert.rejects(deploymentSigningBatch(f.quote,Buffer.alloc(f.binary.length),'a'.repeat(40),[0]));
 const changed=structuredClone(f.quote);changed.plan.rows[1].messageBase64=changed.plan.rows[0].messageBase64;await assert.rejects(deploymentSigningBatch(changed,f.binary,'a'.repeat(40),[1]),/reconstructed/);
 assert.throws(()=>signDeploymentBatch(batch,f.keys.payer,'0'.repeat(64)),/hash/);assert.throws(()=>signDeploymentBatch(batch,f.keys.containmentAuthority,digest),/does not require/);
 assert.throws(()=>assembleDeploymentBatch(batch,parts.slice(1),digest),/Missing/);
 const forged=structuredClone(parts);forged[0].signatures[0].signatureBase64=Buffer.alloc(64).toString('base64');assert.throws(()=>assembleDeploymentBatch(batch,forged,digest),/signature/);
 const switched=structuredClone(batch);switched.rows[0].requiredSigners.reverse();assert.throws(()=>assembleDeploymentBatch(switched,parts,deploymentBatchHash(switched)));
});
test('batch selection rejects duplicate/oversized/administrative indices and mismatched fee bindings',async()=>{
 const f=await fixture();f.quote.sourceCommit='a'.repeat(40);for(const indices of [[],[0,0],[-1],[f.quote.plan.rows.length],Array(17).fill(0)])await assert.rejects(deploymentSigningBatch(f.quote,f.binary,'a'.repeat(40),indices));
 f.quote.fees[0].messageSha256='0'.repeat(64);await assert.rejects(deploymentSigningBatch(f.quote,f.binary,'a'.repeat(40),[0]));
});

test('public-file CLI prepares and assembles the reviewed batch while owner CLI refuses hosted execution',async()=>{
 const {mkdtemp,writeFile,readFile,rm}=await import('node:fs/promises'),{tmpdir}=await import('node:os'),{join}=await import('node:path'),{execFileSync,spawnSync}=await import('node:child_process');
 const root=await mkdtemp(join(tmpdir(),'jeet-synthetic-signature-cli-'));const f=await fixture(),source='b'.repeat(40);f.quote.sourceCommit=source;
 try{
  const quote=join(root,'quote.json'),elf=join(root,'fixture.so'),batchFile=join(root,'batch.json'),wire=join(root,'wire.json');
  const json=v=>JSON.stringify(v,(_,n)=>typeof n==='bigint'?n.toString():n);
  await writeFile(quote,json(f.quote));await writeFile(elf,f.binary);
  const run=args=>execFileSync(process.execPath,['--experimental-strip-types','scripts/readiness/mainnet-deployment-files.mjs',...args],{encoding:'utf8',stdio:['ignore','pipe','pipe']});
  const summary=JSON.parse(run(['batch',quote,elf,source,'0',batchFile])),batch=JSON.parse(await readFile(batchFile,'utf8'));
  assert.equal(summary.batchSha256,deploymentBatchHash(batch));const approval=join(root,'approval.json');run(['approval',quote,source,String(f.quote.funding.deploymentPayerConservativeGrossLamports),approval]);assert.equal(JSON.parse(await readFile(approval,'utf8')).authorized,false);const paths=[];
  for(const role of ['payer','buffer']){const path=join(root,role+'.json');await writeFile(path,json(signDeploymentBatch(batch,f.keys[role],summary.batchSha256)));paths.push(path);}
  run(['assemble',batchFile,summary.batchSha256,wire,...paths]);assert.equal(JSON.parse(await readFile(wire,'utf8')).authorizedToBroadcast,false);
  assert.throws(()=>run(['assemble',batchFile,summary.batchSha256,wire,...paths]));
  const blocked=spawnSync(process.execPath,['--experimental-strip-types','scripts/readiness/owner-sign-deployment.mjs',quote,elf,source,'0','payer','NO_KEY','0'.repeat(64),'NO_OUTPUT'],{env:{...process.env,CI:'1'},encoding:'utf8'});
  assert.equal(blocked.status,1);assert.match(blocked.stderr,/Do not load owner keys in hosted/);
 }finally{await rm(root,{recursive:true,force:true});} // Only this freshly created disposable synthetic fixture directory.
});
