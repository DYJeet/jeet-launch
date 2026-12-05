// Owner-device offline signing bridge. This module has no RPC, transaction sender or key export.
import assert from 'node:assert/strict';
import { createHash, createPublicKey, sign, verify } from 'node:crypto';
import { getAddressDecoder,getAddressEncoder,getCompiledTransactionMessageDecoder } from '@solana/kit';
import { mainnetDeploymentPlan } from './mainnet-deployment-plan.mjs';
import { MAINNET_GENESIS } from '../../src/lib/wallet-environment.ts';
const hash=b=>createHash('sha256').update(b).digest('hex');
const stringify=value=>JSON.stringify(value,(_,v)=>typeof v==='bigint'?v.toString():v);
export const deploymentBatchHash=batch=>hash(Buffer.from(stringify(batch)));
export async function deploymentSigningBatch(quote,binary,sourceCommit,indices){
 assert.equal(quote.genesis,MAINNET_GENESIS);assert.equal(quote.authorizedToSubmit,false);assert.match(sourceCommit,/^[a-f0-9]{40}$/);assert.equal(quote.sourceCommit,sourceCommit,'Quote source differs from the reviewed artifact source.');
 assert(Array.isArray(indices)&&indices.length>0&&indices.length<=16&&indices.every((n,i)=>i===0||n>indices[i-1]),'Select one to sixteen distinct loader rows in execution order.');
 const p=quote.plan;
 const first=getCompiledTransactionMessageDecoder().decode(Buffer.from(p.rows[0].messageBase64,'base64'));
 const plan=await mainnetDeploymentPlan({binary,expectedHash:p.artifactSha256,program:p.program,containmentAuthority:p.containmentAuthority,payer:p.payer,upgradeAuthority:p.upgradeAuthority,buffer:p.buffer,capacity:p.capacity,
  rent:Object.fromEntries(Object.entries(p.rent).map(([k,v])=>[k,BigInt(v)])),
  lifetime:{blockhash:first.lifetimeToken,lastValidBlockHeight:BigInt(quote.lastValidBlockHeight)}});
 // Regenerate every instruction; do not sign caller-supplied message bytes merely because their hash is present.
 assert(stringify(p)===stringify(plan),'Quoted loader plan differs from independently reconstructed instructions.');
 assert.equal(quote.fees.length,plan.rows.length+1);
 const rows=indices.map(index=>{assert(Number.isSafeInteger(index)&&index>=0&&index<plan.rows.length,'Only loader rows are supported; control opening is excluded.');const row=plan.rows[index],fee=quote.fees[index];
  assert.equal(fee.messageSha256,row.messageSha256);assert.equal(fee.name,row.name);assert(BigInt(fee.feeLamports)>0n);
  return {index,...row,feeLamports:BigInt(fee.feeLamports).toString()};});
 const quotedFees=rows.reduce((sum,row)=>sum+BigInt(row.feeLamports),0n);
 const accountFunding=rows.reduce((sum,row)=>sum+(row.name==='create-and-initialize-buffer'?BigInt(plan.rent.temporaryBuffer):row.name==='create-program-and-deploy'?BigInt(plan.rent.persistent):0n),0n);
 return {version:1,kind:'owner-local unsigned loader signing batch',genesis:MAINNET_GENESIS,sourceCommit,artifactSha256:plan.artifactSha256,
  roles:{program:plan.program,containmentAuthority:plan.containmentAuthority,payer:plan.payer,upgradeAuthority:plan.upgradeAuthority,buffer:plan.buffer},
  lastValidBlockHeight:String(quote.lastValidBlockHeight),rows,authorizedToBroadcast:false,
  funding:{payer:plan.payer,quotedTransactionFeesLamports:quotedFees.toString(),conservativeAccountFundingLamports:accountFunding.toString(),conservativeGrossLamports:(quotedFees+accountFunding).toString()},
  statement:'Signing authorizes these exact loader messages. Do not broadcast without separate bounded owner authorization and fresh online preflight.'};
}
export function signDeploymentBatch(batch,key,expectedBatchHash){
 assert.equal(deploymentBatchHash(batch),expectedBatchHash,'Reviewed batch hash differs.');
 assert.equal(batch.version,1);assert.equal(batch.genesis,MAINNET_GENESIS);assert.equal(batch.authorizedToBroadcast,false);
 assert(Array.isArray(batch.rows)&&batch.rows.length>0&&batch.rows.length<=16);
 const pub=createPublicKey(key),der=pub.export({type:'spki',format:'der'});
 assert.equal(pub.asymmetricKeyType,'ed25519');assert.equal(der.length,44);
 const signer=getAddressDecoder().decode(der.subarray(-32));
 assert(Object.values(batch.roles).includes(signer),'Key does not match any approved batch role.');
 const rows=batch.rows.filter(row=>row.requiredSigners.includes(signer));assert(rows.length,'This batch does not require that role.');
 return {version:1,batchSha256:expectedBatchHash,signer,signatures:rows.map(row=>{
  const message=Buffer.from(row.messageBase64,'base64');assert.equal(hash(message),row.messageSha256);
  const signature=sign(null,message,key);assert(verify(null,message,pub,signature));
  return {index:row.index,messageSha256:row.messageSha256,signatureBase64:signature.toString('base64')};
 })};
}
export function assembleDeploymentBatch(batch,parts,expectedBatchHash){
 assert.equal(deploymentBatchHash(batch),expectedBatchHash);assert(Array.isArray(parts)&&parts.length>0&&parts.length<=5);
 const identities=new Set();for(const part of parts){assert.equal(part.version,1);assert.equal(part.batchSha256,expectedBatchHash);assert(!identities.has(part.signer),'Duplicate signer receipt.');identities.add(part.signer);
  assert(Array.isArray(part.signatures)&&part.signatures.length>0&&new Set(part.signatures.map(s=>s.index)).size===part.signatures.length);
  for(const s of part.signatures){const row=batch.rows.find(r=>r.index===s.index);assert(row&&row.requiredSigners.includes(part.signer)&&row.messageSha256===s.messageSha256);}}
 return batch.rows.map(row=>{
  assert(row.requiredSigners.length>0&&row.requiredSigners.length<128);
  const message=Buffer.from(row.messageBase64,'base64');assert.equal(hash(message),row.messageSha256);
  const decoded=getCompiledTransactionMessageDecoder().decode(message);
  assert.equal(decoded.header.numSignerAccounts,row.requiredSigners.length);
  assert.deepEqual(decoded.staticAccounts.slice(0,row.requiredSigners.length),row.requiredSigners);
  const signatures=row.requiredSigners.map(signer=>{const receipt=parts.find(p=>p.signer===signer)?.signatures.find(s=>s.index===row.index);assert(receipt,'Missing required signer');
   const signature=Buffer.from(receipt.signatureBase64,'base64');assert.equal(signature.length,64);
   const pub=Buffer.concat([Buffer.from('302a300506032b6570032100','hex'),Buffer.from(getAddressEncoder().encode(signer))]);
   assert(verify(null,message,{key:pub,type:'spki',format:'der'},signature),'Invalid transaction signature');return signature;});
  const wire=Buffer.concat([Buffer.from([signatures.length]),...signatures,message]);assert.equal(wire.length,row.wireBytes);assert(wire.length<=1232);
  return {index:row.index,messageSha256:row.messageSha256,wireBase64:wire.toString('base64')};
 });
}
