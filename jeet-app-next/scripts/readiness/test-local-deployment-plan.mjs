// Executes loader messages ONLY on a validator spawned here at loopback, using marked disposable test keys.
import assert from 'node:assert/strict';
import { spawn,execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { readFile,writeFile,stat,mkdtemp,open } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { address,createSolanaRpc,createKeyPairSignerFromBytes,getAddressDecoder,getTransactionDecoder,
 getBase64EncodedWireTransaction,getSignatureFromTransaction,partiallySignTransaction,compileTransaction,
 createTransactionMessage,setTransactionMessageFeePayerSigner,setTransactionMessageLifetimeUsingBlockhash,appendTransactionMessageInstructions } from '@solana/kit';
import { mainnetDeploymentPlan } from './mainnet-deployment-plan.mjs';
import { assertMainnetReleaseIdentity } from '../../src/lib/mainnet-release-identity.ts';
import { mainnetReleaseControl,releaseControlInstruction } from '../../src/lib/mainnet-release-control.ts';
import { verifyMainnetPilotState } from '../../src/lib/mainnet-pilot-state.ts';
const [validator,fixtureDirectory,reportPath,executableDirectory=join(fixtureDirectory ?? "","executable")]=process.argv.slice(2);
assert(validator&&fixtureDirectory&&reportPath,'Provide validator, marked synthetic fixture directory and unused report path.');
const publicKeys=JSON.parse(await readFile(join(fixtureDirectory,'public-identities.json'),'utf8'));
assert.equal(publicKeys.kind,'SYNTHETIC TEST ONLY - NEVER OWNER IDENTITIES');assert.equal(publicKeys.publicNetworkApproved,false);
const roles=['program','containmentAuthority','deploymentPayer','initialUpgradeAuthority','buffer'],keys={};
for(const role of roles){const file=join(fixtureDirectory,role+'-synthetic.json');assert.equal((await stat(file)).mode&0o077,0,'Disposable signer file must be owner-only.');
 const signer=await createKeyPairSignerFromBytes(Uint8Array.from(JSON.parse(await readFile(file,'utf8'))));assert.equal(signer.address,publicKeys[role]);keys[role]=signer;}
const byAddress=new Map(Object.values(keys).map(s=>[s.address,s]));
const elf=join(executableDirectory,'jeet_launch_custody.so'),binary=await readFile(elf),manifest=JSON.parse(await readFile(join(executableDirectory,'build-manifest.json'),'utf8'));
const hash=b=>createHash('sha256').update(b).digest('hex');assert(binary.length<=1024*1024,'Bound local acceptance to a one-MiB test artifact.');assert.equal(hash(binary),manifest.sha256);assert.equal(manifest.program,keys.program.address);assert.equal(manifest.containmentAuthority,keys.containmentAuthority.address);assert.equal(manifest.profile.matchingBuilds,2);
const dir=await mkdtemp('/tmp/jeet-local-loader-'),log=await open(join(dir,'validator.log'),'w');
const child=spawn(validator,['--log','--bind-address','127.0.0.1','--rpc-port','9957','--faucet-port','9959','--dynamic-port-range','13800-13900','--ledger',join(dir,'ledger')],{stdio:['ignore',log.fd,log.fd]});await log.close();
let startupError;child.on('error',e=>startupError=e);
const rpc=createSolanaRpc('http://127.0.0.1:9957'),opts=()=>({abortSignal:AbortSignal.timeout(12000)}),sleep=ms=>new Promise(r=>setTimeout(r,ms));
const signatures=[],fees=[],checks=[];let genesis;
async function confirm(list,final=false){const deadline=Date.now()+90000;for(;;){let pending=false;
 for(let at=0;at<list.length;at+=32){const status=(await rpc.getSignatureStatuses(list.slice(at,at+32),{searchTransactionHistory:true}).send(opts())).value;
  for(const s of status){assert(!s?.err,'Local transaction failed');if(!s||(final?s.confirmationStatus!=='finalized':!['confirmed','finalized'].includes(s.confirmationStatus)))pending=true;}}
 if(!pending)return;assert(Date.now()<deadline,'Local confirmation timeout');await sleep(250);}}
async function broadcast(row){const count=row.requiredSigners.length;assert(count>0&&count<4);
 const tx=getTransactionDecoder().decode(Buffer.concat([Buffer.from([count]),Buffer.alloc(count*64),Buffer.from(row.messageBase64,'base64')]));
 const signed=await partiallySignTransaction(row.requiredSigners.map(k=>{assert(byAddress.has(k));return byAddress.get(k).keyPair;}),tx);
 const signature=getSignatureFromTransaction(signed);const fee=(await rpc.getFeeForMessage(row.messageBase64,{commitment:'confirmed'}).send(opts())).value;assert(fee!==null);
 const returned=await rpc.sendTransaction(getBase64EncodedWireTransaction(signed),{encoding:'base64',skipPreflight:false,preflightCommitment:'confirmed',maxRetries:0n}).send(opts());assert.equal(returned,signature);
 signatures.push(signature);fees.push(fee);return signature;}
async function instructionRow(instructions,payer=keys.containmentAuthority){const life=(await rpc.getLatestBlockhash({commitment:'confirmed'}).send(opts())).value;
 const tx=compileTransaction(appendTransactionMessageInstructions(instructions,setTransactionMessageLifetimeUsingBlockhash(life,setTransactionMessageFeePayerSigner(payer,createTransactionMessage({version:0})))));
 return{requiredSigners:Object.keys(tx.signatures),messageBase64:Buffer.from(tx.messageBytes).toString('base64')};}
const account=async key=>(await rpc.getAccountInfo(key,{encoding:'base64',commitment:'confirmed'}).send(opts())).value;
try{
 for(let i=0;;i++){if(startupError||child.exitCode!==null||i===120)throw Error('Spawned local validator unavailable: '+dir);try{if(await rpc.getHealth().send(opts())==='ok'&&await rpc.getSlot({commitment:'confirmed'}).send(opts())>=2n)break;}catch{}await sleep(250);}
 genesis=await rpc.getGenesisHash().send(opts());assert(!['5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d','EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG'].includes(genesis),'Refusing public-network testing');
 assert.equal(await account(keys.program.address),null);assert.equal(await account(keys.buffer.address),null);
 for(const [role,amount] of [['deploymentPayer',20000000000n],['containmentAuthority',500000000n],['initialUpgradeAuthority',5000000n]]){
  const sig=await rpc.requestAirdrop(keys[role].address,amount).send(opts());await confirm([sig]);}
 const rentValues=await Promise.all([36n,BigInt(binary.length+45),BigInt(binary.length+37)].map(n=>rpc.getMinimumBalanceForRentExemption(n,{commitment:'confirmed'}).send(opts())));
 const lifetime=(await rpc.getLatestBlockhash({commitment:'confirmed'}).send(opts())).value;
 const plan=await mainnetDeploymentPlan({binary,expectedHash:manifest.sha256,program:keys.program.address,containmentAuthority:keys.containmentAuthority.address,payer:keys.deploymentPayer.address,
 upgradeAuthority:keys.initialUpgradeAuthority.address,buffer:keys.buffer.address,capacity:binary.length,rent:{program:rentValues[0],programData:rentValues[1],temporaryBuffer:rentValues[2]},lifetime});
 await confirm([await broadcast(plan.rows[0])]);console.log('LOCAL_BUFFER_CREATED');checks.push('Atomic buffer create/initialize accepted by actual local loader with separate buffer signer');
 const writes=plan.rows.filter(r=>r.name==='write-buffer');const written=[];
 for(let i=0;i<writes.length;i+=4)written.push(...await Promise.all(writes.slice(i,i+4).map(broadcast)));
 await confirm(written);console.log('LOCAL_UPLOAD_ACCEPTED',written.length);const buffered=await account(keys.buffer.address);assert.equal(buffered.owner,'BPFLoaderUpgradeab1e11111111111111111111111');
 const bytes=Buffer.from(buffered.data[0],'base64');assert.equal(bytes.readUInt32LE(),1);assert.equal(bytes[4],1);assert.equal(getAddressDecoder().decode(bytes.subarray(5,37)),keys.deploymentPayer.address);assert.equal(hash(bytes.subarray(37)),manifest.sha256);
 checks.push('Every uploaded byte read back from real buffer matches reproducible ELF before authority handoff');
 await confirm([await broadcast(plan.rows.at(-2))]);assert.equal(getAddressDecoder().decode(Buffer.from((await account(keys.buffer.address)).data[0],'base64').subarray(5,37)),keys.initialUpgradeAuthority.address);
 checks.push('Checked authority handoff succeeds with separate current/new signers');
 const deployment=await broadcast(plan.rows.at(-1));await confirm([deployment],true);
 const loaded=(await rpc.getMultipleAccounts([keys.program.address,plan.programData],{encoding:'base64',commitment:'finalized'}).send(opts())).value;
 const loader='BPFLoaderUpgradeab1e11111111111111111111111';
 assert(loaded[0]?.executable&&loaded[0].owner===loader&&loaded[1]&&!loaded[1].executable&&loaded[1].owner===loader);
 const ph=Buffer.from(loaded[0].data[0],'base64'),pd=Buffer.from(loaded[1].data[0],'base64');
 assert.equal(ph.length,36);assert.equal(ph.readUInt32LE(),2);assert.equal(getAddressDecoder().decode(ph.subarray(4)),plan.programData);
 assert.equal(pd.readUInt32LE(),3);assert.equal(pd[12],1);assert.equal(getAddressDecoder().decode(pd.subarray(13,45)),keys.initialUpgradeAuthority.address);
 assert.equal(hash(pd.subarray(45,45+binary.length)),manifest.sha256);assert(pd.subarray(45+binary.length).every(n=>n===0));
 const compiledIdentity=assertMainnetReleaseIdentity(pd.subarray(45,45+binary.length),manifest.program,publicKeys.containmentAuthority);
 const verified={kind:'local fixture loader verification only',programData:plan.programData,compiledIdentity,sha256:manifest.sha256,upgradeAuthority:keys.initialUpgradeAuthority.address};
 console.log('LOCAL_PROGRAM_VERIFIED',manifest.sha256);
 const remainder=await account(keys.buffer.address);assert(!remainder||remainder.lamports===0n);
 checks.push('Atomic program create/deploy finalized; exact loader, ProgramData, executable hash and upgrade authority verified; upload buffer drained');
 const control=await mainnetReleaseControl(keys.program.address);
 await confirm([await broadcast(await instructionRow([await releaseControlInstruction(keys.program.address,keys.containmentAuthority,'initialize')]))]);
 let gate=Buffer.from((await account(control)).data[0],'base64');assert.equal(gate[9],0);
 const unauthorized=await instructionRow([await releaseControlInstruction(keys.program.address,keys.deploymentPayer,2)],keys.deploymentPayer);
 const invalid=getTransactionDecoder().decode(Buffer.concat([Buffer.from([unauthorized.requiredSigners.length]),Buffer.alloc(64*unauthorized.requiredSigners.length),Buffer.from(unauthorized.messageBase64,'base64')]));
 const denied=await rpc.simulateTransaction(getBase64EncodedWireTransaction(invalid),{encoding:'base64',commitment:'confirmed',sigVerify:false}).send(opts());assert(denied.value.err);assert.match(JSON.stringify(denied.value.err,(_,v)=>typeof v==='bigint'?v.toString():v),/missingrequiredsignature/i);
 assert.equal(Buffer.from((await account(control)).data[0],'base64').toString('hex'),gate.toString('hex'));
 await confirm([await broadcast(await instructionRow([await releaseControlInstruction(keys.program.address,keys.containmentAuthority,1)]))],true);
 const profile={program:keys.program.address,containmentAuthority:keys.containmentAuthority.address,upgradeAuthority:keys.initialUpgradeAuthority.address,executableSha256:manifest.sha256,executableBytes:binary.length,maximumDebitLamports:1000000n};
 await verifyMainnetPilotState(rpc,profile);checks.push('Actual SBF initializes closed, rejects unauthorized reopening, and passes client pilot hash/authority checks only after authorized local mode 1');
 await confirm([await broadcast(await instructionRow([await releaseControlInstruction(keys.program.address,keys.containmentAuthority,0)]))],true);
 await assert.rejects(verifyMainnetPilotState(rpc,profile));assert.equal((await verifyMainnetPilotState(rpc,profile,true)).mode,0);checks.push('Actual SBF closure is visible to pilot verification while closed-redemption inspection remains available');
 await confirm(signatures,true);
 const feeSamples=[];for(const index of [0,1,plan.rows.length-1]){const tx=await rpc.getTransaction(signatures[index],{encoding:'json',commitment:'finalized',maxSupportedTransactionVersion:0}).send(opts());assert(tx?.meta&&!tx.meta.err);assert.equal(tx.meta.fee,fees[index]);feeSamples.push({index,signature:signatures[index],actualFeeLamports:tx.meta.fee});}
 const result={status:'PASS',scope:'Actual spawned local validator loader execution; disposable synthetic identities only',syntheticOnly:true,sourceCommit:manifest.sourceCommit,program:manifest.program,
 executableSha256:manifest.sha256,executableBytes:binary.length,matchingBuilds:2,localGenesis:genesis,validator:execFileSync(validator,['--version'],{encoding:'utf8'}).trim(),
 signedLocalValidatorTransactions:signatures.length,localAirdrops:3,publicBlockchainTransactions:0,mainnetDeployment:false,writeTransactions:writes.length,maximumWireBytes:Math.max(...plan.rows.map(r=>r.wireBytes)),
 localQuotedTransactionFeesLamports:fees.reduce((a,b)=>a+b,0n),mainnetFundingQuote:false,actualLocalFeeSamples:feeSamples,verifiedDeployment:verified,checks,signatures,logs:dir};
 await writeFile(reportPath,JSON.stringify(result,(_,v)=>typeof v==='bigint'?v.toString():v,2)+'\n',{flag:'wx'});console.log(JSON.stringify({status:'PASS',checks:checks.length,localTransactions:signatures.length,reportPath}));
}finally{
 if(child.exitCode===null&&child.pid){const done=once(child,'exit');child.kill('SIGTERM');const timer=setTimeout(()=>child.kill('SIGKILL'),5000);await done;clearTimeout(timer);}
 console.log('LOCAL_DEPLOYMENT_LOGS '+dir);
}
