import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync} from 'node:crypto';
import {getAddressDecoder,getCompiledTransactionMessageDecoder} from '@solana/kit';
import {mainnetReleaseIdentityBytes} from '../../src/lib/mainnet-release-identity.ts';
import {MAINNET_GENESIS} from '../../src/lib/wallet-environment.ts';
import {quoteMainnetDeployment} from './mainnet-deployment-quote.mjs';
const key=()=>getAddressDecoder().decode(generateKeyPairSync('ed25519').publicKey.export({type:'spki',format:'der'}).subarray(-32));
function fixture(){const program=key(),containmentAuthority=key(),binary=Buffer.alloc(2051,12);Buffer.from('7f454c46','hex').copy(binary);binary.set(mainnetReleaseIdentityBytes(program,containmentAuthority),8);
 return {binary,expectedHash:createHash('sha256').update(binary).digest('hex'),program,containmentAuthority,payer:key(),upgradeAuthority:key(),buffer:key(),capacity:4096};}
function mock({genesis=MAINNET_GENESIS,fee=5000n,height=100n}={}){
 const calls=[];const rpc=new Proxy({}, {get:(_,name)=>(...args)=>({send:async()=>{calls.push({name,args});switch(name){case 'getGenesisHash':return genesis;case 'getMinimumBalanceForRentExemption':return args[0]*10n;case 'getLatestBlockhash':return {value:{blockhash:'11111111111111111111111111111111',lastValidBlockHeight:250n}};case 'getFeeForMessage':return {value:fee};case 'getBlockHeight':return height;default:throw Error('Forbidden RPC '+name);}}})});return {rpc,calls};}
test('exact unsigned loader/control messages are priced and role budgets conserve every rent and fee',async()=>{
 const input=fixture(),m=mock(),q=await quoteMainnetDeployment(m.rpc,input,{minimumIntervalMs:0});
 assert(!q.signed&&!q.authorizedToSubmit);assert.equal(q.fees.length,q.plan.rows.length+1);assert.equal(q.feeQuotation.pricedMessages,6);assert(q.fees.some(row=>row.feeBasis.startsWith('equivalent')));
 assert.deepEqual(m.calls.filter(c=>c.name==='getMinimumBalanceForRentExemption').map(c=>c.args[0]),[36n,4141n,2088n,10n]);
 assert.equal(q.funding.combinedConservativeGrossLamports,62750n+5000n*BigInt(q.fees.length));
 assert.equal(q.funding.containmentConservativeGrossLamports,5100n);
 const row=q.closedControlInitialization,decoded=getCompiledTransactionMessageDecoder().decode(Buffer.from(row.messageBase64,'base64'));
 assert.deepEqual(row.requiredSigners,[input.containmentAuthority]);assert.deepEqual([...decoded.instructions[0].data],[24]);assert.equal(decoded.instructions.length,1);
 assert(m.calls.every(c=>!['sendTransaction','requestAirdrop','simulateTransaction'].includes(c.name)));
});
test('wrong network, unavailable fee and insufficient blockhash lifetime fail closed',async()=>{
 const wrong=mock({genesis:'wrong'});await assert.rejects(quoteMainnetDeployment(wrong.rpc,fixture(),{minimumIntervalMs:0}),/another network/);assert.equal(wrong.calls.length,1);
 for(const fee of [null,0n,-1n,5000])await assert.rejects(quoteMainnetDeployment(mock({fee}).rpc,fixture(),{minimumIntervalMs:0}),/Fee unavailable/);
 await assert.rejects(quoteMainnetDeployment(mock({height:219n}).rpc,fixture(),{minimumIntervalMs:0}),/lifetime/);
});
