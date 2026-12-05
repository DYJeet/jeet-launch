import test from 'node:test';import assert from 'node:assert/strict';
import {generateKeyPairSync,createHash,createPublicKey} from 'node:crypto';
import {getAddressDecoder,getAddressEncoder,getTransactionDecoder,getSignatureFromTransaction} from '@solana/kit';
import {MAINNET_GENESIS} from '../../src/lib/wallet-environment.ts';import {mainnetReleaseIdentityBytes} from '../../src/lib/mainnet-release-identity.ts';
import {quoteMainnetDeployment} from './mainnet-deployment-quote.mjs';import {deploymentSigningBatch,deploymentBatchHash,signDeploymentBatch} from './mainnet-deployment-signatures.mjs';import {broadcastDeploymentBatch,verifyDeploymentPhase} from './mainnet-deployment-broadcast.mjs';
async function fixture(){const keys={},roles={};for(const name of ['program','containmentAuthority','payer','upgradeAuthority','buffer']){keys[name]=generateKeyPairSync('ed25519').privateKey;roles[name]=getAddressDecoder().decode(createPublicKey(keys[name]).export({type:'spki',format:'der'}).subarray(-32));}
 const binary=Buffer.alloc(2051,12);Buffer.from('7f454c46','hex').copy(binary);binary.set(mainnetReleaseIdentityBytes(roles.program,roles.containmentAuthority),8);
 const calls=[],state={genesis:MAINNET_GENESIS,fee:5000n,balance:99999999n,height:100n,drop:false,simulationError:null,status:'finalized',accounts:[null,null,null]};
 const rpc=new Proxy({}, {get:(_,name)=>(...args)=>({send:async()=>{calls.push({name,args});switch(name){case 'getGenesisHash':return state.genesis;case 'getMinimumBalanceForRentExemption':return 1000000n;case 'getLatestBlockhash':return {value:{blockhash:'11111111111111111111111111111111',lastValidBlockHeight:250n}};case 'getFeeForMessage':return {value:state.fee};case 'getBlockHeight':return state.height;case 'getMultipleAccounts':return {value:state.accounts};case 'getBalance':return {value:state.balance};case 'simulateTransaction':assert.equal(args[1].sigVerify,true);return {value:{err:state.simulationError}};case 'sendTransaction':if(state.drop)throw Error('provider timeout');return getSignatureFromTransaction(getTransactionDecoder().decode(Buffer.from(args[0],'base64')));case 'getSignatureStatuses':return {value:args[0].map(()=>state.status?{confirmationStatus:state.status,err:null}:null)};case 'getTransaction':return {meta:{err:null,fee:5000n}};default:throw Error('Unexpected '+name);}}})});
 const quote=await quoteMainnetDeployment(rpc,{...roles,binary,expectedHash:createHash('sha256').update(binary).digest('hex'),capacity:4096},{minimumIntervalMs:0});quote.sourceCommit='a'.repeat(40);
 const batch=await deploymentSigningBatch(quote,binary,quote.sourceCommit,[0]),digest=deploymentBatchHash(batch),parts=['payer','buffer'].map(role=>signDeploymentBatch(batch,keys[role],digest));
 const approval={version:1,authorized:true,genesis:MAINNET_GENESIS,sourceCommit:quote.sourceCommit,artifactSha256:quote.plan.artifactSha256,roles:batch.roles,capacity:4096,rent:quote.plan.rent,operationId:'b'.repeat(64),maximumGrossLamports:'10000000',expiresAt:Date.now()+600000};
 const journal=[];return {keys,state,calls,args:{rpc,quote,binary,sourceCommit:quote.sourceCommit,indices:[0],parts,approval,journal,record:async()=>{}}};}
const sends=f=>f.calls.filter(c=>c.name==='sendTransaction').length;
test('bounded signed broadcast journals before send, verifies final fee and resumes finalized signatures without resend',async()=>{
 const f=await fixture();f.args.record=async row=>{if(row.type==='reserved')assert.equal(sends(f),0);};
 const result=await broadcastDeploymentBatch(f.args);assert.equal(result.status,'FINALIZED');assert.equal(sends(f),1);assert.equal(f.args.journal.length,2);assert.equal(f.args.journal[0].grossLamports,'1005000');
 assert.equal((await broadcastDeploymentBatch(f.args)).status,'ALREADY_FINALIZED');assert.equal(sends(f),1);
 const options=f.calls.find(c=>c.name==='sendTransaction').args[1];assert.equal(options.maxRetries,0n);assert.equal(options.skipPreflight,false);
});
test('authorization, network, budget, rent, expiry, fee, balance, occupied account and simulation failures send nothing',async()=>{
 const cases=[f=>f.args.approval.authorized=false,f=>f.state.genesis='wrong',f=>f.args.approval.maximumGrossLamports='100',f=>f.args.approval.capacity=8192,f=>f.args.approval.expiresAt=0,f=>f.state.height=249n,f=>f.state.fee=6000n,f=>f.state.balance=1n,f=>f.state.accounts[0]={owner:'wrong'},f=>f.state.accounts[2]={owner:'wrong'},f=>f.state.simulationError={InstructionError:[0,'bad']}];
 for(const change of cases){const f=await fixture();change(f);await assert.rejects(broadcastDeploymentBatch(f.args));assert.equal(sends(f),0);}
});
test('journal flush failure prevents send; uncertain sends retain reservation and cannot be automatically retried',async()=>{
 const failed=await fixture();failed.args.record=async()=>{throw Error('disk full');};await assert.rejects(broadcastDeploymentBatch(failed.args),/disk full/);assert.equal(sends(failed),0);
 const f=await fixture();f.state.drop=true;await assert.rejects(broadcastDeploymentBatch(f.args),/outcome unknown/);assert.equal(sends(f),1);assert.equal(f.args.journal.length,1);
 f.state.status=null;await assert.rejects(broadcastDeploymentBatch(f.args),/unresolved/);assert.equal(sends(f),1);
 f.state.status='finalized';assert.equal((await broadcastDeploymentBatch(f.args)).status,'ALREADY_FINALIZED');assert.equal(sends(f),1);
});
test('tampered signatures and mixed phases are refused before network submission',async()=>{
 const f=await fixture();f.args.parts[0].signatures[0].signatureBase64=Buffer.alloc(64).toString('base64');await assert.rejects(broadcastDeploymentBatch(f.args),/signature/);assert.equal(sends(f),0);
 const mixed=await fixture();mixed.args.indices=[0,1];const b=await deploymentSigningBatch(mixed.args.quote,mixed.args.binary,mixed.args.sourceCommit,[0,1]);mixed.args.parts=[];await assert.rejects(broadcastDeploymentBatch(mixed.args),/one loader phase/);assert.equal(sends(mixed),0);
});

test('write and handoff enforce real buffer ownership/authority/bytes; final deployment readback rejects altered ELF or authority',async()=>{
 const f=await fixture(),p=f.args.quote.plan,encode=getAddressEncoder(),loader='BPFLoaderUpgradeab1e11111111111111111111111';
 const buffer=(payload,authority)=>{const bytes=Buffer.alloc(f.args.binary.length+37);bytes.writeUInt32LE(1);bytes[4]=1;bytes.set(encode.encode(authority),5);bytes.set(payload,37);f.state.accounts=[null,null,{owner:loader,executable:false,lamports:1000000n,data:[bytes.toString('base64'),'base64']}];return bytes;};
 async function select(index){f.args.indices=[index];const b=await deploymentSigningBatch(f.args.quote,f.args.binary,f.args.sourceCommit,[index]);f.args.parts=b.rows[0].requiredSigners.map(address=>{const role=Object.entries(b.roles).find(([,key])=>key===address)[0];return signDeploymentBatch(b,f.keys[role],deploymentBatchHash(b));});}
 buffer(Buffer.alloc(f.args.binary.length),p.payer);await select(1);assert.equal((await broadcastDeploymentBatch(f.args)).status,'FINALIZED');
 const bytes=buffer(f.args.binary,p.payer);assert.equal((await verifyDeploymentPhase(f.args.rpc,f.args.quote,f.args.binary,[1])).status,'FINALIZED_ACCOUNT_VERIFIED');
 bytes[37]^=1;f.state.accounts[2].data[0]=bytes.toString('base64');await assert.rejects(verifyDeploymentPhase(f.args.rpc,f.args.quote,f.args.binary,[1]),/uploaded/);
 const handoff=await fixture(),hp=handoff.args.quote.plan;const full=Buffer.alloc(handoff.args.binary.length+37);full.writeUInt32LE(1);full[4]=1;full.set(encode.encode(hp.payer),5);full.set(handoff.args.binary,37);handoff.state.accounts=[null,null,{owner:loader,executable:false,data:[full.toString('base64'),'base64']}];
 const index=hp.rows.length-2;handoff.args.indices=[index];const b=await deploymentSigningBatch(handoff.args.quote,handoff.args.binary,handoff.args.sourceCommit,[index]);handoff.args.parts=['payer','upgradeAuthority'].map(role=>signDeploymentBatch(b,handoff.keys[role],deploymentBatchHash(b)));assert.equal((await broadcastDeploymentBatch(handoff.args)).status,'FINALIZED');
 full.set(encode.encode(hp.upgradeAuthority),5);handoff.state.accounts[2].data[0]=full.toString('base64');await verifyDeploymentPhase(handoff.args.rpc,handoff.args.quote,handoff.args.binary,[index]);
 const head=Buffer.alloc(36),pd=Buffer.alloc(45+p.capacity);head.writeUInt32LE(2);head.set(encode.encode(p.programData),4);pd.writeUInt32LE(3);pd[12]=1;pd.set(encode.encode(p.upgradeAuthority),13);pd.set(f.args.binary,45);
 f.state.accounts=[{owner:loader,executable:true,data:[head.toString('base64'),'base64']},{owner:loader,executable:false,data:[pd.toString('base64'),'base64']},null];
 await verifyDeploymentPhase(f.args.rpc,f.args.quote,f.args.binary,[p.rows.length-1]);pd[45]^=1;f.state.accounts[1].data[0]=pd.toString('base64');await assert.rejects(verifyDeploymentPhase(f.args.rpc,f.args.quote,f.args.binary,[p.rows.length-1]));
});
