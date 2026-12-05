// Exact SBF simulation on disposable loopback validators. No public RPC or owner keys.
import assert from 'node:assert/strict';
import {assertMainnetReleaseIdentity} from '../../src/lib/mainnet-release-identity.ts';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, writeFile, readFile, open } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { address, AccountRole, generateKeyPairSigner, createTransactionMessage,
  setTransactionMessageFeePayerSigner, setTransactionMessageLifetimeUsingBlockhash,
  appendTransactionMessageInstructions, compileTransaction, getBase64EncodedWireTransaction,
  getProgramDerivedAddress } from '@solana/kit';
const [validator, elf, report, candidateProgram, candidateHash] = process.argv.slice(2);
assert(Boolean(candidateProgram)===Boolean(candidateHash), 'Provide both public program and expected hash for a new fixture.');
assert(validator && elf && report, 'Provide validator, exact fixture ELF and new report path.');
const program = address(candidateProgram??'36VASLSKLFD2KokjXG7V28veZvXEsyHRKefLonPaAKzv');
const system = address('11111111111111111111111111111111');
const expectedHash = candidateHash??'179071216484a1fd58d17cf029dc74809feaa630f0ae20e3174906532db7a83e';
assert.match(expectedHash,/^[a-f0-9]{64}$/);
const executable=await readFile(elf);assert.equal(createHash('sha256').update(executable).digest('hex'), expectedHash);
const compiledIdentity=candidateProgram?assertMainnetReleaseIdentity(executable,program):undefined;
const payer = await generateKeyPairSigner();
const [control,bump] = await getProgramDerivedAddress({programAddress:program,seeds:['release-control']});
const dir = await mkdtemp('/tmp/jeet-containment-matrix-');
const checks=[];
const rpc = async (method,params=[]) => {
 const response=await fetch('http://127.0.0.1:9927',{method:'POST',headers:{'content-type':'application/json'},
 body:JSON.stringify({jsonrpc:'2.0',id:1,method,params}),signal:AbortSignal.timeout(4000)});
 const body=await response.json();assert(!body.error,JSON.stringify(body.error));return body.result;
};
for(const mode of [0,1,2]) {
 const data=Buffer.concat([Buffer.from('JEETCTL1'),Buffer.from([bump,mode])]);
 const account=(pubkey,owner,bytes,lamports)=>({pubkey,account:{owner,lamports,executable:false,rentEpoch:0,data:[bytes.toString('base64'),'base64']}});
 const c=dir+'/control-'+mode+'.json',p=dir+'/payer.json';
 await writeFile(c,JSON.stringify(account(control,program,data,10000000)));
 await writeFile(p,JSON.stringify(account(payer.address,system,Buffer.alloc(0),1000000000)));
 const log=await open(dir+'/validator-'+mode+'.log','w');
 const child=spawn(validator,['--log','--bind-address','127.0.0.1','--rpc-port','9927','--faucet-port','9929',
 '--dynamic-port-range','13101-13201','--ledger',dir+'/ledger-'+mode,'--bpf-program',program,elf,'--account',control,c,'--account',payer.address,p],
 {stdio:['ignore',log.fd,log.fd]});await log.close();
 let startupError;child.on('error',e=>startupError=e);
 try {
  for(let i=0;;i++) { if(startupError||child.exitCode!==null||i===120)throw Error('Local validator startup failed: '+dir);
   try {if(await rpc('getHealth')==='ok')break;}catch{} await new Promise(r=>setTimeout(r,250)); }
  for(let i=0;;i++) {
   const funded=(await rpc('getAccountInfo',[payer.address,{encoding:'base64',commitment:'confirmed'}])).value;
   if(funded?.lamports===1000000000 && await rpc('getSlot',[{commitment:'confirmed'}])>=2)break;
   assert(i<120,'Confirmed genesis payer did not become visible.');await new Promise(r=>setTimeout(r,250));
  }
  const lifetime=(await rpc('getLatestBlockhash',[{commitment:'confirmed'}])).value;
  const simulate=async(tag,write=false,extra=[])=>{
   const ix={programAddress:program,data:Uint8Array.of(tag,...extra),accounts:[
    {address:payer.address,signer:payer,role:AccountRole.READONLY_SIGNER},
    {address:control,role:write?AccountRole.WRITABLE:AccountRole.READONLY}]};
   const tx=compileTransaction(appendTransactionMessageInstructions([ix],setTransactionMessageLifetimeUsingBlockhash(lifetime,
    setTransactionMessageFeePayerSigner(payer,createTransactionMessage({version:0})))));
   return (await rpc('simulateTransaction',[getBase64EncodedWireTransaction(tx),{encoding:'base64',commitment:'confirmed',sigVerify:false}])).value.err;
  };
  for(const tag of [0,2,16,19,21,22,23]) {
   const err=await simulate(tag);
   if(mode<2)assert.deepEqual(err,{InstructionError:[0,{Custom:1700}]});
   else {assert(err);assert.notDeepEqual(err,{InstructionError:[0,{Custom:1700}]});}
   checks.push({mode,tag,result:mode<2?'exposure denied before handler':'public gate admits to rejecting malformed handler'});
  }
  for(const [tag,code] of [[20,1500],[10,1300]]) {
   assert.deepEqual(await simulate(tag),{InstructionError:[0,{Custom:code}]});
   checks.push({mode,tag,result:'redemption/claim reaches its own handler; legitimate account lifecycle is separately replayed'});
  }
  assert.deepEqual(await simulate(25,true,[2]),{InstructionError:[0,'MissingRequiredSignature']});
  const state=(await rpc('getAccountInfo',[control,{encoding:'base64',commitment:'confirmed'}])).value;
  assert.equal(Buffer.from(state.data[0],'base64').toString('hex'),data.toString('hex'));
  checks.push({mode,result:'unauthorized reopen denied and control bytes unchanged'});
 }finally {
  if(child.exitCode===null&&child.pid){const done=once(child,'exit');child.kill('SIGTERM');const timer=setTimeout(()=>child.kill('SIGKILL'),5000);await done;clearTimeout(timer);}
 }
}
const evidence={status:'PASS',network:'disposable local validator simulation',executableSha256:expectedHash,
 program,compiledIdentity,fixtureOnly:true,genesisControlInjection:true,ownerAuthoritySigned:false,publicBlockchainTransactions:0,
 simulatedTransactions:checks.length,checks,logs:dir};
await writeFile(report,JSON.stringify(evidence,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:evidence.status,checks:checks.length,report}));
