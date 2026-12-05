// Read-only bounded fee/rent quotation. No key loading, signing or transaction submission.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { AccountRole, address, createTransactionMessage, setTransactionMessageFeePayer,
 setTransactionMessageLifetimeUsingBlockhash, appendTransactionMessageInstructions,
 compileTransaction, getTransactionEncoder } from '@solana/kit';
import { mainnetDeploymentPlan } from './mainnet-deployment-plan.mjs';
import { mainnetReleaseControl } from '../../src/lib/mainnet-release-control.ts';
import { MAINNET_GENESIS } from '../../src/lib/wallet-environment.ts';
const options=()=>({abortSignal:AbortSignal.timeout(12000)});
const valid=n=>typeof n==='bigint'&&n>=0n&&n<1n<<64n;
export async function quoteMainnetDeployment(rpc,input,{minimumIntervalMs=150}={}) {
 assert(Number.isSafeInteger(minimumIntervalMs)&&minimumIntervalMs>=0&&minimumIntervalMs<=60000);
 assert.equal(await rpc.getGenesisHash().send(options()),MAINNET_GENESIS,'Refusing a deployment quote on another network.');
 const bytes=Buffer.from(input.binary).length;
 assert(Number.isSafeInteger(input.capacity)&&input.capacity>=bytes&&input.capacity<=10*1024*1024-45);
 const sizes={program:36n,programData:BigInt(input.capacity+45),temporaryBuffer:BigInt(bytes+37),releaseControl:10n};
 const rents={};
 for(const [name,size] of Object.entries(sizes)){
  const n=await rpc.getMinimumBalanceForRentExemption(size,{commitment:'finalized'}).send(options());
  assert(valid(n)&&n>0n,'Invalid rent response.');rents[name]=n;
 }
 const lifetime=(await rpc.getLatestBlockhash({commitment:'finalized'}).send(options())).value;
 const plan=await mainnetDeploymentPlan({...input,rent:rents,lifetime});
 const control=await mainnetReleaseControl(address(input.program));
 // Initialization pays its rent from containment and always starts closed; no opening instruction is included.
 const message=appendTransactionMessageInstructions([{programAddress:address(input.program),data:Uint8Array.of(24),accounts:[
  {address:address(input.containmentAuthority),role:AccountRole.WRITABLE_SIGNER},
  {address:control,role:AccountRole.WRITABLE},
  {address:address('11111111111111111111111111111111'),role:AccountRole.READONLY},
 ]}],setTransactionMessageLifetimeUsingBlockhash(lifetime,setTransactionMessageFeePayer(address(input.containmentAuthority),createTransactionMessage({version:'legacy'}))));
 const tx=compileTransaction(message),wireBytes=getTransactionEncoder().encode(tx).length;
 assert(wireBytes<=1232);
 const initialization={name:'initialize-closed-release-control',wireBytes,requiredSigners:Object.keys(tx.signatures),
  messageBase64:Buffer.from(tx.messageBytes).toString('base64'),messageSha256:createHash('sha256').update(tx.messageBytes).digest('hex')};
 const rows=[...plan.rows,initialization],quotes=[];
 let writeQuote,pricedMessages=0;
 const lastWrite=plan.rows.findLastIndex(row=>row.name==='write-buffer');
 for(const [index,row] of rows.entries()){
  // Loader writes all have one Ed25519 signature, no precompile and no priority-price instruction.
  // Quote first and last writes; reuse their fee only for intermediate identical fee classes.
  const reused=row.name==='write-buffer'&&writeQuote&&index!==lastWrite;
  const fee=reused?writeQuote.fee:((await rpc.getFeeForMessage(row.messageBase64,{commitment:'finalized'}).send(options())).value);
  if(!reused)pricedMessages++;
  assert(valid(fee)&&fee>0n,'Fee unavailable; rebuild and reprice with a fresh blockhash.');
  if(row.name==='write-buffer'){if(writeQuote)assert.equal(fee,writeQuote.fee,'Loader write fee changed during quotation.');else writeQuote={fee,messageSha256:row.messageSha256};}
  quotes.push({name:row.name,messageSha256:row.messageSha256,feeLamports:fee,feeBasis:reused?'equivalent single-signature zero-priority loader write':'RPC getFeeForMessage',pricedMessageSha256:reused?writeQuote.messageSha256:row.messageSha256});
  if(!reused&&minimumIntervalMs)await new Promise(r=>setTimeout(r,minimumIntervalMs));
 }
 const height=await rpc.getBlockHeight({commitment:'finalized'}).send(options());
 assert(typeof height==='bigint'&&height>=0n&&height+32n<lifetime.lastValidBlockHeight,'Quote lifetime is too short; rebuild and reprice.');
 const loaderFees=quotes.slice(0,-1).reduce((sum,row)=>sum+row.feeLamports,0n),controlFee=quotes.at(-1).feeLamports;
 const payerMaximum=plan.rent.conservativeConcurrentFundingBeforeFees+loaderFees;
 const containmentMaximum=rents.releaseControl+controlFee;
 return {kind:'read-only Mainnet deployment funding quote',authorizedToSubmit:false,signed:false,
  quotedAt:new Date().toISOString(),genesis:MAINNET_GENESIS,blockHeight:height,lastValidBlockHeight:lifetime.lastValidBlockHeight,
  plan,closedControlInitialization:initialization,releaseControl:control,fees:quotes,feeQuotation:{pricedMessages,method:'First/last loader writes cross-checked; intermediate writes use the same single-signature zero-priority fee class. All other messages quoted individually.',requiresFreshBatchRepricingBeforeSubmission:true},
  funding:{persistentLoaderRentLamports:rents.program+rents.programData,temporaryBufferRentLamports:rents.temporaryBuffer,
   persistentControlRentLamports:rents.releaseControl,loaderTransactionFeesLamports:loaderFees,controlTransactionFeeLamports:controlFee,
   deploymentPayerConservativeGrossLamports:payerMaximum,containmentConservativeGrossLamports:containmentMaximum,
   combinedConservativeGrossLamports:payerMaximum+containmentMaximum,priorityFeeLamports:0n},
  excludes:['Pilot transactions and trading capital','Token and metadata accounts','Migration rent and external AMM creation fees','Retries, recovery transactions and subsequent upgrades'],
  limitations:['Read-only quote is not deployment approval.','Requote current owner-identity bytes, capacity and messages before approval; expired blockhashes require new messages.',
   'Buffer rent is temporary and separately identified; conservative funding adds concurrent rents and does not assume immediate refund availability.',
   'Verify owner proofs, free program/buffer addresses, build provenance and dependencies separately.','No release opening or public-trading instruction is included.']};
}
