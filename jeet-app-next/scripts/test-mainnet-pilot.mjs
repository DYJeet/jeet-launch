import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { AccountRole,address,generateKeyPairSigner,createTransactionMessage,setTransactionMessageFeePayerSigner,
 setTransactionMessageLifetimeUsingBlockhash,appendTransactionMessageInstructions,compileTransaction,getBase64EncodedWireTransaction,signTransactionMessageWithSigners } from '@solana/kit';
import { pilotFixture } from './fixtures/mainnet-pilot.mjs';
import { mainnetPilotPublicProfile,mainnetPilotConfigurationReady,assertPilotWallet } from '../src/lib/mainnet-pilot-policy.ts';
import { verifyMainnetPilotState } from '../src/lib/mainnet-pilot-state.ts';
import { validateMainnetPilotWire } from '../src/lib/mainnet-pilot-wire.ts';

test('pilot requires complete isolated settings; existing Preview and Production stay closed',async()=>{
 const f=await pilotFixture();assert(mainnetPilotConfigurationReady(f.env));assert.deepEqual(mainnetPilotPublicProfile(f.env),f.profile);
 for(const patch of [{JEET_MAINNET_PILOT:''},{JEET_MAINNET_READ_PREVIEW:'1'},{VERCEL_ENV:'production'},{VERCEL_PROJECT_ID:'wrong-project'},
 {VERCEL_URL:'other.example'},{JEET_SHARED_MAINNET_PROGRAM_ID:f.owner.address},{JEET_MAINNET_RELEASE_COMMIT:''},{JEET_MAINNET_ACCEPTANCE_SHA256:''},
 {JEET_SHARED_BACKEND_URL:'https://jeet-launch-shared-devnet.example'},{JEET_SHARED_BACKEND_TOKEN:''},{JEET_METADATA_STORAGE:'local-workspace'},
 {NEXT_PUBLIC_JEET_MAINNET_MAX_DEBIT_LAMPORTS:'18446744073709551616'},{NEXT_PUBLIC_JEET_MAINNET_CONTAINMENT_AUTHORITY:f.program}])assert(!mainnetPilotConfigurationReady({...f.env,...patch}),JSON.stringify(Object.keys(patch)));
 assert.equal(mainnetPilotPublicProfile({...f.env,NEXT_PUBLIC_JEET_MAINNET_MODE:''}),null);
 assert.throws(()=>assertPilotWallet(f.profile,f.upgrade.address));assert.throws(()=>assertPilotWallet(f.profile,f.owner.address,1000001n));
 assertPilotWallet(f.profile,f.owner.address,1000000n);
});
test('finalized loader bytes, authority and owner-only release gate must all match',async()=>{
 const f=await pilotFixture();assert.equal((await verifyMainnetPilotState(f.rpc,f.profile)).mode,1);
 const reject=()=>assert.rejects(verifyMainnetPilotState(f.rpc,f.profile));
 f.values[0].owner=f.program;await reject();f.values[0].owner=f.loader;
 for(const [index,offset] of [[1,12],[1,13],[1,45],[1,f.d.length-1],[2,8],[2,9]]){
  const original=f.values[index].data[0];const data=Buffer.from(original,'base64');data[offset]^=1;f.values[index].data[0]=data.toString('base64');await reject();f.values[index].data[0]=original;
 }
 f.g[9]=0;f.values[2].data[0]=f.g.toString('base64');await reject();assert.equal((await verifyMainnetPilotState(f.rpc,f.profile,true)).mode,0);
 f.g[9]=2;f.values[2].data[0]=f.g.toString('base64');await assert.rejects(verifyMainnetPilotState(f.rpc,f.profile,true));
});
async function wire(f,{payer=f.owner,target=f.program,opcode=20,signed=false}={}) {
 const msg=appendTransactionMessageInstructions([{programAddress:address(target),data:Uint8Array.of(opcode),accounts:[{address:payer.address,role:AccountRole.READONLY_SIGNER,signer:payer}]}],
 setTransactionMessageLifetimeUsingBlockhash({blockhash:address('11111111111111111111111111111111'),lastValidBlockHeight:123n},setTransactionMessageFeePayerSigner(payer,createTransactionMessage({version:0}))));
 return getBase64EncodedWireTransaction(signed?await signTransactionMessageWithSigners(msg):compileTransaction(msg));
}
test('pilot relay requires owner payer and genuine signatures, rejects administrative and unknown programs',async()=>{
 const f=await pilotFixture();const unsigned=await wire(f);assert((await validateMainnetPilotWire(unsigned,f.profile,false)).allowClosed);
 await assert.rejects(validateMainnetPilotWire(unsigned,f.profile,true),/signatures/);
 assert((await validateMainnetPilotWire(await wire(f,{signed:true}),f.profile,true)).allowClosed);
 assert(!(await validateMainnetPilotWire(await wire(f,{opcode:19}),f.profile,false)).allowClosed);
 await assert.rejects(validateMainnetPilotWire(await wire(f,{opcode:25}),f.profile,false),/administrative/);
 await assert.rejects(validateMainnetPilotWire(await wire(f,{payer:await generateKeyPairSigner()}),f.profile,false),/wallet/);
 await assert.rejects(validateMainnetPilotWire(await wire(f,{target:(await generateKeyPairSigner()).address}),f.profile,false),/Unsupported/);
});
test('compiled private profile opens only its exact origin and server settings',async()=>{
 const f=await pilotFixture();const result=spawnSync(process.execPath,['--input-type=module','-e',`
 import assert from 'node:assert/strict';
 const {localWalletConfiguration}=await import('./src/lib/local-wallet-server.ts');
 const {PUBLIC_BETA_READ_ONLY,publicBetaServerReadOnly,assertTransactionsEnabled}=await import('./src/lib/public-beta.ts');
 const request=(headers={})=>new Request('https://candidate.example/api/wallet/environment',{headers:{host:'candidate.example',origin:'https://candidate.example',...headers}});
 assert(!PUBLIC_BETA_READ_ONLY&&!publicBetaServerReadOnly());assertTransactionsEnabled();
 assert.equal(localWalletConfiguration(request()).environment.network,'mainnet');
 assert.throws(()=>localWalletConfiguration(request({origin:'https://foreign.example'})));
 process.env.JEET_MAINNET_PILOT='';assert(publicBetaServerReadOnly());assert.throws(assertTransactionsEnabled);assert.throws(()=>localWalletConfiguration(request()));
 `],{cwd:process.cwd(),env:{...process.env,...f.env},encoding:'utf8'});assert.equal(result.status,0,result.stderr);
});

test('Mainnet executor signs exact synthetic messages, enforces the gross budget, and rejects changed code before submission',()=>{
 const result=spawnSync(process.execPath,['--input-type=module','-e',`
 import assert from 'node:assert/strict';
 import {AccountRole,getTransactionDecoder,getSignatureFromTransaction} from '@solana/kit';
 import {pilotFixture} from './scripts/fixtures/mainnet-pilot.mjs';
 const f=await pilotFixture();Object.assign(process.env,f.env);
 const {WalletTransactionExecutor}=await import('./src/lib/wallet-transactions.ts');
 const genesis='5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d';
 let signing=0,sends=0;
 const signer={...f.owner,signTransactions:async(...args)=>{signing++;return f.owner.signTransactions(...args);}};
 const state={status:'connected',connected:{account:{address:f.owner.address,chains:['solana:mainnet']},signer,supportedTransactionVersions:new Set([0])}};
 const call=value=>({send:async()=>value});
 const rpc={...f.rpc,getGenesisHash:()=>call(genesis),getLatestBlockhash:()=>call({value:{blockhash:genesis,lastValidBlockHeight:100n}}),
 simulateTransaction:()=>call({value:{err:null}}),getFeeForMessage:()=>call({value:5000n}),getBalance:()=>call({value:100000000n}),getBlockHeight:()=>call(1n),
 sendTransaction:wire=>({send:async()=>{sends++;return getSignatureFromTransaction(getTransactionDecoder().decode(Buffer.from(wire,'base64')));}}),
 getSignatureStatuses:()=>call({value:[{err:null,confirmationStatus:'finalized'}]})};
 const data=new Map(),notices=[];const store={get:k=>data.get(k)??null,put:(k,v)=>data.set(k,v),remove:k=>data.delete(k)};
 const executor=new WalletTransactionExecutor({network:'mainnet',chain:'solana:mainnet',genesis,program:f.program,rpcPath:'/api/wallet/rpc'},'https://candidate.example/api/wallet/rpc',()=>state,store,n=>notices.push(n),100,rpc);
 const instructions=async payer=>[{programAddress:f.program,data:Uint8Array.of(20),accounts:[{address:payer.address,role:AccountRole.READONLY_SIGNER,signer:payer}]}];
 await assert.rejects(executor.execute(instructions,999999n),/expenditure bound/);assert.equal(signing,0);assert.equal(sends,0);
 const sig=await executor.execute(instructions,900000n);assert(sig);assert.equal(signing,1);assert.equal(sends,1);assert.equal(data.size,0);assert(notices.some(n=>n.phase==='confirmed'));
 const before=f.values[1].data[0];const altered=Buffer.from(before,'base64');altered[45]^=1;f.values[1].data[0]=altered.toString('base64');
 await assert.rejects(executor.execute(instructions,900000n),/executable differs/);assert.equal(signing,1);assert.equal(sends,1);
 `],{cwd:process.cwd(),env:{...process.env},encoding:'utf8'});assert.equal(result.status,0,result.stderr);
});
