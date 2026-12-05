// Run only on owner-controlled hardware, after explicit authorization for the exact bounded operation.
import assert from 'node:assert/strict';
import {readFileSync,lstatSync,writeFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createPrivateKey,createPublicKey} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {createInterface} from 'node:readline/promises';
import {getAddressDecoder} from '@solana/kit';
import {deploymentSigningBatch,deploymentBatchHash,signDeploymentBatch} from './mainnet-deployment-signatures.mjs';
const [quoteFile,elf,sourceCommit,selected,role,keyFile,expectedHash,output]=process.argv.slice(2);
let password,keyBytes;
try{
 assert(quoteFile&&elf&&sourceCommit&&selected&&role&&keyFile&&expectedHash&&output,'Usage: owner-sign-deployment.mjs QUOTE_JSON ELF SOURCE_COMMIT ROWS_COMMA_SEPARATED ROLE ENCRYPTED_PEM REVIEWED_BATCH_SHA256 UNUSED_RECEIPT_JSON');
 assert(!process.env.CODESPACES&&!process.env.GITHUB_ACTIONS&&!process.env.CI&&!process.env.VERCEL&&!/^\/(?:workspace|workspaces)(?:\/|$)/.test(process.cwd()),'Do not load owner keys in hosted/cloud execution environments.');
 assert(process.stdin.isTTY&&process.stdout.isTTY,'An owner-local interactive terminal is required.');
 assert(['program','payer','upgradeAuthority','buffer'].includes(role),'Only the selected loader role can sign; containment opening is excluded.');
 assert.match(expectedHash,/^[a-f0-9]{64}$/);
 const bounded=(path,max)=>{assert(lstatSync(path).isFile()&&lstatSync(path).size<=max,'Input exceeds bounded file format.');return readFileSync(path);};
 const quote=JSON.parse(bounded(quoteFile,4*1024*1024)),binary=bounded(elf,10*1024*1024);
 const indices=selected.split(',').map(value=>{assert(/^\d+$/.test(value));return Number(value);});
 const batch=await deploymentSigningBatch(quote,binary,sourceCommit,indices);
 assert.equal(deploymentBatchHash(batch),expectedHash,'Reviewed batch hash differs; do not accept a replacement hash without reviewing the changed operation.');
 const keyPath=resolve(keyFile),info=lstatSync(keyPath),parent=lstatSync(dirname(keyPath));
 assert(info.isFile()&&!info.isSymbolicLink()&&info.uid===process.getuid()&&(info.mode&0o077)===0,'Encrypted key must be an owner-only regular file.');
 assert(parent.isDirectory()&&!parent.isSymbolicLink()&&parent.uid===process.getuid()&&(parent.mode&0o077)===0,'Keep encrypted signing keys in an owner-only directory.');
 keyBytes=bounded(keyPath,16384);assert(keyBytes.subarray(0,38).toString().startsWith('-----BEGIN ENCRYPTED PRIVATE KEY-----'),'Only encrypted owner-local PEM keys are accepted.');
 console.log(JSON.stringify({kind:batch.kind,sourceCommit,artifactSha256:batch.artifactSha256,roles:batch.roles,lastValidBlockHeight:batch.lastValidBlockHeight,
  role,funding:batch.funding,rows:batch.rows.map(({index,name,requiredSigners,feeLamports,messageSha256})=>({index,name,requiredSigners,feeLamports,messageSha256})),reviewedBatchSha256:expectedHash,statement:batch.statement},null,2));
 const prompt=createInterface({input:process.stdin,output:process.stdout});
 let answer;try{answer=await prompt.question('After separately authorizing this operation, type SIGN '+expectedHash+' to produce signatures only: ');}finally{prompt.close();}
 assert.equal(answer,'SIGN '+expectedHash,'Signing canceled.');
 // getpass reads /dev/tty without echo. The local pipe goes only to this parent process; no argv/env/disk secret.
 const result=spawnSync('python3',['-c','import getpass,sys; tty=open("/dev/tty","r+"); p=getpass.getpass("Encrypted local key password: ",stream=tty); tty.close(); sys.stdout.buffer.write(p.encode("utf-8"))'],{stdio:['inherit','pipe','inherit'],maxBuffer:1024});
 assert.equal(result.status,0,'Password entry failed.');password=result.stdout;assert(password.length>0&&password.length<=1024);
 const key=createPrivateKey({key:keyBytes,format:'pem',passphrase:password});
 const publicDer=createPublicKey(key).export({type:'spki',format:'der'});assert.equal(getAddressDecoder().decode(publicDer.subarray(-32)),batch.roles[role],'Encrypted key differs from the selected role.');
 const receipt=signDeploymentBatch(batch,key,expectedHash);
 writeFileSync(output,JSON.stringify(receipt,null,2)+'\n',{flag:'wx',mode:0o600});
 console.log('Public detached signature receipt saved. No transaction was broadcast. Recheck signatures, current blockhash, fees and preflight before a separately authorized submission.');
}catch(error){console.error('Signing stopped: '+error.message);process.exitCode=1;}
finally{password?.fill(0);keyBytes?.fill(0);}
