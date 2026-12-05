// Public deployment files only. Quote uses approved read-only RPC; batch/assemble are offline. Never sends transactions.
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {readFile,writeFile,lstat} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {createServerWalletRpc} from '../../src/lib/wallet-rpc-server.ts';
import {quoteMainnetDeployment} from './mainnet-deployment-quote.mjs';
import {deploymentSigningBatch,deploymentBatchHash,assembleDeploymentBatch} from './mainnet-deployment-signatures.mjs';
const text=(value)=>JSON.stringify(value,(_,v)=>typeof v==='bigint'?v.toString():v,2)+'\n';
async function load(path,max=4*1024*1024){assert((await lstat(path)).size<=max,'Input exceeds bounded format.');return readFile(path);}
async function json(path){return JSON.parse((await load(path)).toString());}
try{
 const [mode,...args]=process.argv.slice(2);
 if(mode==='quote'){
  assert.equal(args.length,4,'quote PUBLIC_CONFIG_JSON ELF SOURCE_COMMIT UNUSED_QUOTE_JSON');
  const [config,elf,sourceCommit,output]=args,input=await json(config),binary=await load(elf,10*1024*1024),manifest=await json(join(dirname(elf),'build-manifest.json'));
  assert.match(sourceCommit,/^[a-f0-9]{40}$/);assert.equal(manifest.sourceCommit,sourceCommit);assert.equal(manifest.program,input.program);assert.equal(manifest.containmentAuthority,input.containmentAuthority);
  assert.equal(manifest.sha256,input.expectedHash);assert.equal(manifest.byteLength,binary.length);assert.equal(manifest.profile?.matchingBuilds,2);
  assert.equal(manifest.profile?.feature,'mainnet');assert.equal(manifest.profile?.builder,'4.4.0');assert.equal(manifest.profile?.platformTools,'v1.57');assert.equal(manifest.profile?.arch,'v0');
  const url=new URL(process.env.JEET_MAINNET_READ_RPC??'https://api.mainnet-beta.solana.com/');assert(url.protocol==='https:'&&!url.username&&!url.password&&!url.hash,'Approved HTTPS Mainnet RPC required.');
  const report=await quoteMainnetDeployment(createServerWalletRpc(url.href),{...input,binary});
  await writeFile(output,text({...report,sourceCommit,ownerIdentityVerified:false}),{flag:'wx',mode:0o600});console.log(text({status:'QUOTE_ONLY',output,funding:report.funding,requiresOwnerProofsAndSeparateApproval:true}));
 }else if(mode==='batch'){
  assert.equal(args.length,5,'batch QUOTE_JSON ELF SOURCE_COMMIT ROWS_COMMA_SEPARATED UNUSED_BATCH_JSON');
  const [quoteFile,elf,sourceCommit,selection,output]=args,quote=await json(quoteFile);assert.equal(quote.sourceCommit,sourceCommit);
  const indices=selection.split(',').map(n=>{assert(/^\d+$/.test(n));return Number(n);});
  const batch=await deploymentSigningBatch(quote,await load(elf,10*1024*1024),sourceCommit,indices);
  await writeFile(output,text(batch),{flag:'wx',mode:0o600});console.log(text({output,batchSha256:deploymentBatchHash(batch),funding:batch.funding,rows:batch.rows.map(r=>({index:r.index,name:r.name,requiredSigners:r.requiredSigners}))}));
 }else if(mode==='approval'){
  assert.equal(args.length,4,'approval QUOTE_JSON SOURCE_COMMIT MAXIMUM_GROSS_LAMPORTS UNUSED_APPROVAL_JSON');
  const [quoteFile,sourceCommit,maximumGrossLamports,output]=args,q=await json(quoteFile);assert.equal(q.sourceCommit,sourceCommit);assert.match(maximumGrossLamports,/^[1-9][0-9]*$/);
  assert(BigInt(maximumGrossLamports)>=BigInt(q.funding.deploymentPayerConservativeGrossLamports)&&BigInt(maximumGrossLamports)<1n<<64n);
  const p=q.plan,approval={version:1,authorized:false,genesis:q.genesis,sourceCommit,artifactSha256:p.artifactSha256,
   roles:{program:p.program,containmentAuthority:p.containmentAuthority,payer:p.payer,upgradeAuthority:p.upgradeAuthority,buffer:p.buffer},capacity:p.capacity,
   rent:{program:String(p.rent.program),programData:String(p.rent.programData),temporaryBuffer:String(p.rent.temporaryBuffer)},operationId:randomBytes(32).toString('hex'),maximumGrossLamports,expiresAt:Date.now()+3600000};
  await writeFile(output,text(approval),{flag:'wx',mode:0o600});console.log('UNAUTHORIZED public approval template saved. It grants no deployment/spending permission.');
 }else if(mode==='assemble'){
  assert(args.length>=4&&args.length<=8,'assemble BATCH_JSON REVIEWED_BATCH_SHA256 UNUSED_WIRE_JSON RECEIPT_JSON...');
  const [batchFile,digest,output,...files]=args;assert.match(digest,/^[a-f0-9]{64}$/);
  const wires=assembleDeploymentBatch(await json(batchFile),await Promise.all(files.map(json)),digest);
  await writeFile(output,text({batchSha256:digest,authorizedToBroadcast:false,rows:wires}),{flag:'wx',mode:0o600});console.log('All required signatures verified; wire file saved. No transaction broadcast.');
 }else assert.fail('Use quote, batch, approval or assemble. No deploy/send command exists.');
}catch(error){console.error(error instanceof assert.AssertionError?error.message:'Deployment file preparation failed; inspect local files/provider status without exposing credentials.');process.exitCode=1;}
