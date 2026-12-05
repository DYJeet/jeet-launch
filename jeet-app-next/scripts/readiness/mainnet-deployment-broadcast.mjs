// Bounded sender for reconstructed, already signed owner-approved loader messages. Never loads private keys.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {getAddressDecoder,getTransactionDecoder,getSignatureFromTransaction} from '@solana/kit';
import {deploymentSigningBatch,deploymentBatchHash,assembleDeploymentBatch} from './mainnet-deployment-signatures.mjs';
import {MAINNET_GENESIS} from '../../src/lib/wallet-environment.ts';
const LOADER='BPFLoaderUpgradeab1e11111111111111111111111';
const hash=b=>createHash('sha256').update(b).digest('hex');
const opts=()=>({abortSignal:AbortSignal.timeout(12000)});
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const amount=n=>{assert(/^(0|[1-9][0-9]*)$/.test(String(n)));return BigInt(n);};
export async function broadcastDeploymentBatch({rpc,quote,binary,sourceCommit,indices,parts,approval,journal,record,now=Date.now,pause=ms=>new Promise(r=>setTimeout(r,ms))}){
 const batch=await deploymentSigningBatch(quote,binary,sourceCommit,indices),digest=deploymentBatchHash(batch);
 assert.equal(approval?.version,1);assert.equal(approval.authorized,true,'Explicit bounded owner authorization is required.');
 assert.equal(approval.genesis,MAINNET_GENESIS);assert.equal(approval.sourceCommit,sourceCommit);assert.equal(approval.artifactSha256,batch.artifactSha256);
 assert(same(approval.roles,batch.roles),'Approved signing roles differ.');assert.equal(approval.capacity,quote.plan.capacity);
 for(const name of ['program','programData','temporaryBuffer'])assert.equal(amount(approval.rent[name]),amount(quote.plan.rent[name]),'Approved account funding differs.');
 assert.match(approval.operationId,/^[a-f0-9]{64}$/);assert(Number.isSafeInteger(approval.expiresAt)&&approval.expiresAt>now()&&approval.expiresAt-now()<=86400000,'Approval expired or exceeds one day.');
 const budget=amount(approval.maximumGrossLamports);assert(budget>0n&&budget<1n<<64n);
 assert(Array.isArray(journal)&&typeof record==='function','Durable append-only journal required.');
 assert.equal(new Set(batch.rows.map(r=>r.name)).size,1,'Submit only one loader phase at a time.');
 if(batch.rows[0].name!=='write-buffer')assert.equal(batch.rows.length,1);
 const plan=quote.plan,wire=assembleDeploymentBatch(batch,parts,digest);
 const historical=journal.filter(r=>r.type==='reserved');
 for(const item of journal){assert.equal(item.operationId,approval.operationId);assert.equal(item.artifactSha256,batch.artifactSha256);assert(same(item.roles,batch.roles));}
 assert.equal(new Set(historical.map(r=>r.index)).size,historical.length,'Duplicate journal reservation; reconcile manually.');
 let reserved=historical.reduce((sum,r)=>sum+amount(r.grossLamports),0n);assert(reserved<=budget);
 assert.equal(await rpc.getGenesisHash().send(opts()),MAINNET_GENESIS,'Wrong network; nothing sent.');
 const existing=historical.filter(r=>indices.includes(r.index));
 if(existing.length){
  const statuses=(await rpc.getSignatureStatuses(existing.map(r=>r.signature),{searchTransactionHistory:true}).send(opts())).value;
  assert.equal(statuses.length,existing.length);
  assert(statuses.every(s=>s&&!s.err&&s.confirmationStatus==='finalized'),'An earlier attempt is unresolved or failed; do not create replacement signatures.');
  assert.equal(existing.length,indices.length,'Mixed old/new batch: prepare a batch containing only unattempted rows.');
  return {status:'ALREADY_FINALIZED',batchSha256:digest,signatures:existing.map(r=>r.signature),broadcasts:0};
 }
 const lifetime=async()=>{const height=await rpc.getBlockHeight({commitment:'confirmed'}).send(opts());assert(typeof height==='bigint'&&height+8n<BigInt(batch.lastValidBlockHeight),'Blockhash lifetime exhausted; nothing further sent.');assert(approval.expiresAt>now(),'Approval expired.');};
 await lifetime();
 const accounts=(await rpc.getMultipleAccounts([batch.roles.program,plan.programData,batch.roles.buffer],{encoding:'base64',commitment:'finalized'}).send(opts())).value;
 assert.equal(accounts.length,3);assert(!accounts[0]&&!accounts[1],'Program/ProgramData already exists; reconcile deployment instead of deploying again.');
 const phase=batch.rows[0].name,buffer=accounts[2];let data;
 const rentChecks=phase==='create-and-initialize-buffer'?[['temporaryBuffer',binary.length+37]]:phase==='create-program-and-deploy'?[['program',36],['programData',plan.capacity+45]]:[];
 for(const [name,size] of rentChecks)assert.equal(await rpc.getMinimumBalanceForRentExemption(BigInt(size),{commitment:'finalized'}).send(opts()),amount(plan.rent[name]),'Live account rent differs; reprice.');
 if(phase==='create-and-initialize-buffer')assert(!buffer,'Buffer already exists; reconcile instead of paying to recreate it.');
 else{
  assert(buffer&&buffer.owner===LOADER&&!buffer.executable,'Unexpected buffer owner/type.');data=Buffer.from(buffer.data[0],'base64');
  assert.equal(data.length,37+binary.length);assert.equal(data.readUInt32LE(),1);assert.equal(data[4],1);
  assert.equal(getAddressDecoder().decode(data.subarray(5,37)),phase==='create-program-and-deploy'?batch.roles.upgradeAuthority:batch.roles.payer,'Buffer authority differs.');
  if(phase==='write-buffer')for(const row of batch.rows){const current=data.subarray(37+row.offset,37+row.offset+row.length);assert(current.length===row.length&&current.every(v=>v===0),'Upload range is not empty; reconcile already written/conflicting bytes.');}
  else assert.equal(hash(data.subarray(37)),batch.artifactSha256,'Whole buffer readback differs before authority handoff/deployment.');
 }
 const costs=[];
 for(const row of batch.rows){
  const fee=(await rpc.getFeeForMessage(row.messageBase64,{commitment:'confirmed'}).send(opts())).value;
  assert(typeof fee==='bigint'&&fee===amount(row.feeLamports),'Live fee differs; obtain a fresh quote and signatures.');
  const funding=row.name==='create-and-initialize-buffer'?amount(plan.rent.temporaryBuffer):row.name==='create-program-and-deploy'?amount(plan.rent.persistent):0n;
  costs.push(fee+funding);
 }
 const total=costs.reduce((a,b)=>a+b,0n);assert(reserved+total<=budget,'Cumulative deployment debit ceiling exceeded.');
 const balance=(await rpc.getBalance(batch.roles.payer,{commitment:'confirmed'}).send(opts())).value;assert(typeof balance==='bigint'&&balance>=total,'Insufficient payer balance for this entire batch.');
 // Simulate every independent row against current state before any message in this phase is sent.
 for(const row of wire){const result=(await rpc.simulateTransaction(row.wireBase64,{encoding:'base64',commitment:'confirmed',sigVerify:true,replaceRecentBlockhash:false}).send(opts())).value;assert(!result.err,'Signed simulation failed; nothing in this batch sent.');}
 const signatures=[];
 for(let n=0;n<wire.length;n++){
  await lifetime();const row=wire[n],signature=getSignatureFromTransaction(getTransactionDecoder().decode(Buffer.from(row.wireBase64,'base64')));
  // Persist and fsync BEFORE send. A crash/timeout consumes this reservation until reconciled; never auto-resend.
  const reservation={type:'reserved',operationId:approval.operationId,artifactSha256:batch.artifactSha256,roles:batch.roles,index:row.index,messageSha256:row.messageSha256,signature,grossLamports:costs[n].toString(),batchSha256:digest};
  await record(reservation);journal.push(reservation);reserved+=costs[n];signatures.push(signature);
  try{const returned=await rpc.sendTransaction(row.wireBase64,{encoding:'base64',skipPreflight:false,preflightCommitment:'confirmed',maxRetries:0n}).send(opts());assert.equal(returned,signature);}
  catch{throw Error('Send outcome unknown; reservation retained. Reconcile its saved signature before any further deployment action.');}
 }
 const deadline=now()+90000;
 for(;;){const statuses=(await rpc.getSignatureStatuses(signatures,{searchTransactionHistory:true}).send(opts())).value;assert.equal(statuses.length,signatures.length);assert(statuses.every(s=>!s?.err),'A submitted transaction failed; stop and reconcile.');
  if(statuses.every(s=>s?.confirmationStatus==='finalized'))break;assert(now()<deadline,'Finalization timeout; do not resend. Reconcile saved signatures.');await pause(1000);}
 for(let n=0;n<signatures.length;n++){
  const tx=await rpc.getTransaction(signatures[n],{encoding:'json',commitment:'finalized',maxSupportedTransactionVersion:0}).send(opts());assert(tx?.meta&&!tx.meta.err&&tx.meta.fee===amount(batch.rows[n].feeLamports),'Finalized transaction fee/status differs.');
  const receipt={type:'finalized',operationId:approval.operationId,artifactSha256:batch.artifactSha256,roles:batch.roles,index:wire[n].index,signature:signatures[n],feeLamports:tx.meta.fee.toString()};await record(receipt);journal.push(receipt);
 }
 return {status:'FINALIZED',batchSha256:digest,signatures,broadcasts:signatures.length,conservativeReservedLamports:reserved.toString(),requiresPostPhaseAccountVerification:true};
}

export async function verifyDeploymentPhase(rpc,quote,binary,indices){
 const plan=quote.plan,phase=plan.rows[indices[0]].name;
 assert(indices.every(index=>plan.rows[index]?.name===phase));
 const [program,pd,buffer]=(await rpc.getMultipleAccounts([plan.program,plan.programData,plan.buffer],{encoding:'base64',commitment:'finalized'}).send(opts())).value;
 if(phase==='create-program-and-deploy'){
  assert(program?.executable&&program.owner===LOADER&&pd&&!pd.executable&&pd.owner===LOADER);
  const head=Buffer.from(program.data[0],'base64'),data=Buffer.from(pd.data[0],'base64');assert.equal(head.length,36);assert.equal(head.readUInt32LE(),2);assert.equal(getAddressDecoder().decode(head.subarray(4)),plan.programData);
  assert(data.length===45+plan.capacity&&data.readUInt32LE()===3&&data[12]===1);assert.equal(getAddressDecoder().decode(data.subarray(13,45)),plan.upgradeAuthority);
  assert.equal(hash(data.subarray(45,45+binary.length)),plan.artifactSha256);assert(data.subarray(45+binary.length).every(n=>n===0));assert(!buffer||buffer.lamports===0n);
 }else{
  assert(!program&&!pd);assert(buffer&&!buffer.executable&&buffer.owner===LOADER);const data=Buffer.from(buffer.data[0],'base64');assert.equal(data.length,binary.length+37);assert.equal(data.readUInt32LE(),1);assert.equal(data[4],1);
  assert.equal(getAddressDecoder().decode(data.subarray(5,37)),phase==='checked-buffer-authority-handoff'?plan.upgradeAuthority:plan.payer);
  if(phase==='write-buffer')for(const index of indices){const row=plan.rows[index];assert(data.subarray(37+row.offset,37+row.offset+row.length).equals(binary.subarray(row.offset,row.offset+row.length)),'Finalized uploaded bytes differ.');}
  else if(phase==='checked-buffer-authority-handoff')assert.equal(hash(data.subarray(37)),plan.artifactSha256);
  else assert(data.subarray(37).every(n=>n===0),'New buffer was not empty.');
 }
 return {phase,program:plan.program,artifactSha256:plan.artifactSha256,status:'FINALIZED_ACCOUNT_VERIFIED'};
}
