// Owner-device execution only, after separate explicit authorization of the exact deployment and gross ceiling.
// This tool reads public signatures only; no private keys or passphrases.
import assert from 'node:assert/strict';import {readFile,open,mkdir,rmdir,lstat} from 'node:fs/promises';import {constants} from 'node:fs';import {createInterface} from 'node:readline/promises';
import {createServerWalletRpc} from '../../src/lib/wallet-rpc-server.ts';import {MAINNET_GENESIS} from '../../src/lib/wallet-environment.ts';
import {preflight} from './mainnet-readonly.mjs';import {deploymentSigningBatch,deploymentBatchHash} from './mainnet-deployment-signatures.mjs';import {broadcastDeploymentBatch,verifyDeploymentPhase} from './mainnet-deployment-broadcast.mjs';
let lock,fd;
try{
 const [quoteFile,elf,commit,selection,approvalFile,challengeFile,proofsFile,journalFile,...receipts]=process.argv.slice(2);
 assert(quoteFile&&elf&&commit&&selection&&approvalFile&&challengeFile&&proofsFile&&journalFile&&receipts.length>0&&receipts.length<=5,'Provide QUOTE ELF SOURCE_COMMIT ROWS APPROVAL_JSON CHALLENGE_JSON PROOFS_JSON JOURNAL_JSONL SIGNATURE_RECEIPT_JSON...');
 assert(!process.env.CODESPACES&&!process.env.GITHUB_ACTIONS&&!process.env.CI&&!process.env.VERCEL&&!/^\/(?:workspace|workspaces)(?:\/|$)/.test(process.cwd()),'Broadcast CLI must run on owner-controlled hardware.');assert(process.stdin.isTTY&&process.stdout.isTTY,'Owner interactive terminal required.');
 const load=async(path,max=4*1024*1024)=>{const info=await lstat(path);assert(info.isFile()&&!info.isSymbolicLink()&&info.size<=max);return readFile(path);};
 const json=async path=>JSON.parse(await load(path));const quote=await json(quoteFile),binary=await load(elf,10*1024*1024),approval=await json(approvalFile),parts=await Promise.all(receipts.map(json));
 const indices=selection.split(',').map(n=>{assert(/^\d+$/.test(n));return Number(n);});const batch=await deploymentSigningBatch(quote,binary,commit,indices),digest=deploymentBatchHash(batch);
 assert.equal(approval.authorized,true,'Approval must remain false until the owner explicitly authorizes the exact bounded operation.');
 console.log(JSON.stringify({operationId:approval.operationId,batchSha256:digest,artifactSha256:batch.artifactSha256,roles:batch.roles,indices,maximumCumulativeGrossLamports:approval.maximumGrossLamports,expiresAt:approval.expiresAt,phase:batch.rows[0].name},null,2));
 const prompt=createInterface({input:process.stdin,output:process.stdout});let answer;try{answer=await prompt.question('Only after explicit deployment authorization, type BROADCAST '+approval.operationId+' '+approval.maximumGrossLamports+': ');}finally{prompt.close();}
 assert.equal(answer,'BROADCAST '+approval.operationId+' '+approval.maximumGrossLamports);
 await mkdir(journalFile+'.lock',{mode:0o700});lock=journalFile+'.lock';
 fd=await open(journalFile,constants.O_RDWR|constants.O_CREAT|constants.O_APPEND|constants.O_NOFOLLOW,0o600);const info=await fd.stat();assert(info.isFile()&&info.uid===process.getuid()&&(info.mode&0o077)===0&&info.size<=4*1024*1024,'Journal must be a bounded owner-only file.');
 const text=await fd.readFile('utf8');assert(!text||text.endsWith('\n'),'Partial journal record; reconcile without truncating it.');const journal=text.trim()?text.trim().split('\n').map(line=>JSON.parse(line)):[];
 const record=async row=>{await fd.writeFile(JSON.stringify(row)+'\n');await fd.sync();};
 const url=new URL(process.env.JEET_MAINNET_READ_RPC??'https://api.mainnet-beta.solana.com/');assert(url.protocol==='https:'&&!url.username&&!url.password&&!url.hash);const rpc=createServerWalletRpc(url.href);
 assert.equal(await rpc.getGenesisHash().send({abortSignal:AbortSignal.timeout(12000)}),MAINNET_GENESIS);
 // Recheck owner/treasury proofs, reproducible manifest, empty deployment accounts and external dependency terms.
 // Never silently bypass preflight if it causes expiring messages to need a refresh.
 await preflight(rpc,[commit,challengeFile,proofsFile,elf,quote.plan.artifactSha256,String(quote.plan.capacity)]);
 const result=await broadcastDeploymentBatch({rpc,quote,binary,sourceCommit:commit,indices,parts,approval,journal,record});
 const verified=await verifyDeploymentPhase(rpc,quote,binary,indices);
 await record({type:'phase-verified',operationId:approval.operationId,artifactSha256:batch.artifactSha256,roles:batch.roles,indices,verified});
 console.log(JSON.stringify({result,verified,releaseControl:'Not opened by this tool; creation/buys/migration remain fail-closed until separately authorized control initialization/pilot.'},null,2));
}catch{console.error('Deployment execution stopped. Preserve the journal and reconcile saved signatures/accounts. No automatic retry or replacement is authorized.');process.exitCode=1;}
finally{await fd?.close();if(lock)await rmdir(lock);}
