// Reproducible public owner tools. Never reads key directories, credentials, wallet data or environment secrets.
import assert from 'node:assert/strict';import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';import {resolve,join} from 'node:path';import {execFileSync} from 'node:child_process';import {createHash} from 'node:crypto';
import {build} from '../../workers/shared-devnet/node_modules/esbuild/lib/main.js';
const output=resolve(process.argv[2]??'');assert(process.argv[2],'Provide a new output directory outside the checkout.');
const root=process.cwd(),repo=execFileSync('git',['rev-parse','--show-toplevel'],{encoding:'utf8'}).trim();assert(!output.startsWith(repo+'/'),'Build the public kit outside Git, then save the reviewed archive.');
assert.equal(execFileSync('git',['status','--porcelain'],{encoding:'utf8'}).trim(),'','Owner kit requires a clean source checkpoint.');
await mkdir(output,{mode:0o700});
const entries=['owner-wallet-proof','owner-sign-deployment','owner-broadcast-deployment','mainnet-deployment-files','mainnet-identities','mainnet-readonly'];const sources=new Set();
for(const name of entries){const entry=resolve('scripts/readiness/'+name+'.mjs');const result=await build({entryPoints:[entry],outfile:join(output,name+'.mjs'),bundle:true,platform:'node',target:'node24',format:'esm',minify:true,metafile:true,legalComments:'eof',define:{'import.meta.main':'false'},plugins:[{name:'entry-cli-only',setup(builder){builder.onLoad({filter:/\.mjs$/},async args=>args.path===entry?{contents:(await readFile(args.path,'utf8')).replaceAll('import.meta.main','true'),loader:'js'}:undefined);}}]});for(const input of Object.keys(result.metafile.inputs))sources.add(input);}
await copyFile('scripts/readiness/chromebook-mainnet-keys.py',join(output,'chromebook-mainnet-keys.py'));sources.add('scripts/readiness/chromebook-mainnet-keys.py');
await copyFile('docs/OWNER-FINAL-SETUP.md',join(output,'OWNER-FINAL-SETUP.md'));sources.add('docs/OWNER-FINAL-SETUP.md');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex'),sourceSha256={};for(const file of [...sources].sort())sourceSha256[file]=sha(await readFile(file));
const manifest={kind:'public owner-local tools; no wallet keys or credentials',sourceCommit:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),sourceTree:execFileSync('git',['rev-parse','HEAD^{tree}'],{encoding:'utf8'}).trim(),nodeMajor:24,sourceSha256,files:{}};
for(const file of [...entries.map(n=>n+'.mjs'),'chromebook-mainnet-keys.py','OWNER-FINAL-SETUP.md'])manifest.files[file]=sha(await readFile(join(output,file)));
await writeFile(join(output,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');await writeFile(join(output,'SHA256SUMS'),Object.entries(manifest.files).map(([file,digest])=>digest+'  '+file).join('\n')+'\n');
console.log(JSON.stringify({status:'BUILT_PUBLIC_TOOLS',output,sourceCommit:manifest.sourceCommit,files:Object.keys(manifest.files).length}));
