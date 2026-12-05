// Unsigned offline loader-v3 message construction only. No RPC, wallet, signing or submission.
// ABI: https://docs.rs/solana-loader-v3-interface/latest/src/solana_loader_v3_interface/instruction.rs.html
import assert from 'node:assert/strict';
import { assertMainnetReleaseIdentity } from '../../src/lib/mainnet-release-identity.ts';
import { createHash } from 'node:crypto';
import { address, AccountRole, getAddressEncoder, getProgramDerivedAddress,
 createTransactionMessage, setTransactionMessageFeePayer, setTransactionMessageLifetimeUsingBlockhash,
 appendTransactionMessageInstructions, compileTransaction, getTransactionEncoder } from '@solana/kit';
import { getCreateAccountInstructionDataEncoder } from '@solana-program/system';
import { finalMainnetSigner, TREASURY } from '../../src/lib/mainnet-identity.ts';
const LOADER=address('BPFLoaderUpgradeab1e11111111111111111111111');
const SYSTEM=address('11111111111111111111111111111111');
const RENT=address('SysvarRent111111111111111111111111111111111');
const CLOCK=address('SysvarC1ock11111111111111111111111111111111');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const meta=(address,role=AccountRole.READONLY)=>({address,role});
const tag=n=>{const data=Buffer.alloc(4);data.writeUInt32LE(n);return data;};
const ix=(data,accounts)=>({programAddress:LOADER,data,accounts});
const u64=n=>typeof n==='bigint'&&n>=0n&&n<1n<<64n;
export async function mainnetDeploymentPlan({binary,expectedHash,program,containmentAuthority,payer,upgradeAuthority,buffer,capacity,rent,lifetime}) {
 binary=Buffer.from(binary);
 const roles=[program,containmentAuthority,payer,upgradeAuthority,buffer].map(finalMainnetSigner);
 assert.equal(new Set([...roles,TREASURY]).size,6,'Use distinct owner roles, treasury and a fresh temporary buffer signer.');
 assert(binary.length>45&&binary.length<=10*1024*1024-45&&binary.subarray(0,4).toString('hex')==='7f454c46','Expected a bounded ELF.');
 assert.match(expectedHash,/^[a-f0-9]{64}$/);assert.equal(sha(binary),expectedHash,'Artifact hash differs.');
 const encode=getAddressEncoder();
 const compiledIdentity=assertMainnetReleaseIdentity(binary,program,containmentAuthority);
 assert(Number.isSafeInteger(capacity)&&capacity>=binary.length&&capacity<=10*1024*1024-45,'Invalid ProgramData capacity.');
 assert(rent&&['program','programData','temporaryBuffer'].every(k=>u64(rent[k])&&rent[k]>0n),'Exact positive rent quotes required.');
 assert(lifetime&&typeof lifetime.lastValidBlockHeight==='bigint'&&lifetime.lastValidBlockHeight>0n,'Fresh blockhash lifetime required.');
 const [programData]=await getProgramDerivedAddress({programAddress:LOADER,seeds:[encode.encode(program)]});
 assert(!roles.includes(programData),'Loader PDA aliases a signer.');
 const compile=instructions=>{
  const message=appendTransactionMessageInstructions(instructions,setTransactionMessageLifetimeUsingBlockhash(lifetime,
   setTransactionMessageFeePayer(payer,createTransactionMessage({version:'legacy'}))));
  const tx=compileTransaction(message);return {wireBytes:getTransactionEncoder().encode(tx).length,
   requiredSigners:Object.keys(tx.signatures),messageBase64:Buffer.from(tx.messageBytes).toString('base64'),messageSha256:sha(tx.messageBytes)};
 };
 const rows=[];
 const add=(name,instructions,extra={})=>{const row={name,...compile(instructions),...extra};assert(row.wireBytes<=1232,name+' exceeds the packet limit.');rows.push(row);return row;};
 const create=(key,space,lamports)=>({programAddress:SYSTEM,accounts:[meta(payer,AccountRole.WRITABLE_SIGNER),meta(key,AccountRole.WRITABLE_SIGNER)],
  data:getCreateAccountInstructionDataEncoder().encode({lamports,space:BigInt(space),programAddress:LOADER})});
 add('create-and-initialize-buffer',[create(buffer,binary.length+37,rent.temporaryBuffer),ix(tag(0),[meta(buffer,AccountRole.WRITABLE),meta(payer)])]);
 const write=(offset,length)=>{const data=Buffer.alloc(16+length);data.writeUInt32LE(1);data.writeUInt32LE(offset,4);data.writeBigUInt64LE(BigInt(length),8);binary.copy(data,16,offset,offset+length);
  return ix(data,[meta(buffer,AccountRole.WRITABLE),meta(payer,AccountRole.READONLY_SIGNER)]);};
 // Measure actual legacy wire overhead rather than assuming a chunk fits every signer configuration.
 let maxChunk=Math.min(1024,binary.length);
 while(maxChunk>0&&compile([write(0,maxChunk)]).wireBytes>1232)maxChunk--;
 assert(maxChunk>0,'No upload payload fits.');
 for(let offset=0;offset<binary.length;offset+=maxChunk){const length=Math.min(maxChunk,binary.length-offset);add('write-buffer',[write(offset,length)],{offset,length,payloadSha256:sha(binary.subarray(offset,offset+length))});}
 // Checked authority handoff requires both current and new authorities; never omit the new signer.
 add('checked-buffer-authority-handoff',[ix(tag(7),[meta(buffer,AccountRole.WRITABLE),meta(payer,AccountRole.READONLY_SIGNER),meta(upgradeAuthority,AccountRole.READONLY_SIGNER)])]);
 const deploy=Buffer.alloc(12);deploy.writeUInt32LE(2);deploy.writeBigUInt64LE(BigInt(capacity),4);
 const compute={programAddress:address('ComputeBudget111111111111111111111111111111'),accounts:[],data:Buffer.from([2,192,92,21,0])}; // 1,400,000 units; no priority-price instruction.
 add('create-program-and-deploy',[compute,create(program,36,rent.program),ix(deploy,[meta(payer,AccountRole.WRITABLE_SIGNER),meta(programData,AccountRole.WRITABLE),meta(program,AccountRole.WRITABLE),meta(buffer,AccountRole.WRITABLE),meta(RENT),meta(CLOCK),meta(SYSTEM),meta(upgradeAuthority,AccountRole.READONLY_SIGNER)])]);
 const closeFor=authority=>compile([ix(tag(5),[meta(buffer,AccountRole.WRITABLE),meta(payer,AccountRole.WRITABLE),meta(authority,AccountRole.READONLY_SIGNER)])]);
 const close=closeFor(upgradeAuthority),closeBefore=closeFor(payer);
 assert(close.wireBytes<=1232);
 return {kind:'unsigned offline Mainnet deployment plan',authorizedToSubmit:false,signed:false,networkVerified:false,
  program,programData,containmentAuthority,payer,upgradeAuthority,buffer,treasury:TREASURY,compiledIdentity,artifactSha256:expectedHash,binaryLength:binary.length,capacity,
  initialBufferAuthority:payer,finalBufferAuthority:upgradeAuthority,maxChunkBytes:maxChunk,transactionCount:rows.length,
  rent:{...rent,persistent:rent.program+rent.programData,conservativeConcurrentFundingBeforeFees:rent.program+rent.programData+rent.temporaryBuffer},
  feesPriced:false,priorityFeeLamports:'0',requiresFreshGenesisAndIdentityPreflight:true,requiresBufferByteReadbackBeforeHandoff:true,
  requiresClosedControlInitializationBeforePilot:true,rows,
  failureBeforeHandoffClose:{...closeBefore,requiresSeparateApproval:true,condition:'Only before authority handoff while payer controls the upload buffer.'},
  failureAfterHandoffClose:{...close,requiresSeparateApproval:true,condition:'Only while the owned upload buffer still exists; never closes ProgramData.'},
  limitations:['Messages expire with their blockhash; rebuild and reprice before approval.','Program rent and buffer rent must be quoted for these exact sizes and selected capacity.','Program execution and owner-control proofs are separate release gates.','Closing an upload buffer requires its current authority; before handoff that is the payer.']};
}
