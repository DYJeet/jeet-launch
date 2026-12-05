// Owner-local Phantom message proof only. No transaction construction, RPC, key access or sender.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir,writeFile,lstat} from 'node:fs/promises';
import {join} from 'node:path';
import {getBase58Decoder} from '@solana/kit';
import {validateCeremony,verifyRoleSignature} from './mainnet-identities.mjs';
const html=`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>JeeT owner control proof</title><link rel="stylesheet" href="/ceremony.css"><h1>JeeT owner control proof</h1><p>Off-chain message only. No transaction, funding, deployment or trading authorization.</p><button id="connect">Connect installed Phantom</button><p id="wallet"></p><label>Role <select id="role"><option value="containmentAuthority">Containment authority</option><option value="treasury">Existing approved treasury</option></select></label><pre id="statement"></pre><button id="sign" disabled>Sign this control-proof message</button><p id="status" role="status"></p><script src="/ceremony.js"></script></html>`;
const js=`let challenge,provider;const el=id=>document.getElementById(id),role=()=>el('role').value;function show(){el('statement').textContent=challenge.messages[role()];el('sign').disabled=!provider?.publicKey||provider.publicKey.toString()!==challenge.addresses[role()];}fetch('/challenge').then(r=>{if(!r.ok)throw Error('Challenge unavailable or expired');return r.json();}).then(c=>{challenge=c;show();}).catch(e=>el('status').textContent=e.message);el('role').onchange=()=>{if(challenge)show();};el('connect').onclick=async()=>{try{provider=window.phantom?.solana;if(!provider?.isPhantom)throw Error('Use Chrome with the installed Phantom extension.');await provider.connect();el('wallet').textContent=provider.publicKey.toString();show();}catch(e){el('status').textContent=e.message;}};el('sign').onclick=async()=>{el('sign').disabled=true;try{const selected=role(),expected=challenge.addresses[selected];if(provider.publicKey.toString()!==expected)throw Error('Selected wallet differs from this role.');const signed=await provider.signMessage(new TextEncoder().encode(challenge.messages[selected]),'utf8');if(provider.publicKey.toString()!==expected)throw Error('Wallet changed while signing.');const r=await fetch('/proof',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({role:selected,address:expected,signature:Array.from(signed.signature)})});if(!r.ok)throw Error('Proof rejected or an existing receipt needs review.');el('status').textContent='Verified public signature saved locally. No transaction submitted.';}catch(e){el('status').textContent=e.message;}finally{show();}};`;
export async function startOwnerWalletProof({challenge,sourceCommit,outputDirectory,port=8787,hostname='localhost',onRejected=()=>{}}){
 validateCeremony(challenge,sourceCommit);assert(['localhost','127.0.0.1'].includes(hostname));
 await mkdir(outputDirectory,{mode:0o700,recursive:true});const info=await lstat(outputDirectory);assert(info.isDirectory()&&!info.isSymbolicLink()&&(info.mode&0o077)===0&&info.uid===process.getuid(),'Public proof output directory must be owner-only.');
 let origin;
 const server=createServer(async(req,res)=>{try{
  assert.equal(req.headers.host,new URL(origin).host,'Foreign Host');validateCeremony(challenge,sourceCommit);
  res.setHeader('cache-control','no-store');res.setHeader('x-content-type-options','nosniff');res.setHeader('content-security-policy',"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
  if(req.method==='GET'&&req.url==='/'){res.setHeader('content-type','text/html; charset=utf-8');return res.end(html);}
  if(req.method==='GET'&&req.url==='/ceremony.css'){res.setHeader('content-type','text/css');return res.end('body{font-family:system-ui;max-width:60rem;margin:1.5rem;padding:0 1rem;overflow-wrap:anywhere}pre{white-space:pre-wrap;overflow-wrap:anywhere}button,select{min-height:44px;max-width:100%}');}
  if(req.method==='GET'&&req.url==='/ceremony.js'){res.setHeader('content-type','application/javascript');return res.end(js);}
  if(req.method==='GET'&&req.url==='/challenge'){res.setHeader('content-type','application/json');return res.end(JSON.stringify(challenge));}
  assert(req.method==='POST'&&req.url==='/proof');assert.equal(req.headers.origin,origin,'Foreign Origin');assert(req.headers['content-type']?.startsWith('application/json'));
  const chunks=[];let length=0;for await(const chunk of req){length+=chunk.length;assert(length<=8192);chunks.push(chunk);}
  const body=JSON.parse(Buffer.concat(chunks));assert(['containmentAuthority','treasury'].includes(body.role));assert.equal(body.address,challenge.addresses[body.role]);
  assert(Array.isArray(body.signature)&&body.signature.length===64&&body.signature.every(n=>Number.isInteger(n)&&n>=0&&n<=255));
  assert(verifyRoleSignature(body.address,challenge.messages[body.role],Uint8Array.from(body.signature)),'Invalid signature');
  const signature=getBase58Decoder().decode(Uint8Array.from(body.signature));
  await writeFile(join(outputDirectory,body.role+'-proof.json'),JSON.stringify({[body.role]:signature},null,2)+'\n',{flag:'wx',mode:0o600});
  res.setHeader('content-type','application/json');res.end(JSON.stringify({verified:true,role:body.role,transactionSubmitted:false}));
 }catch(error){onRejected(error.message);res.statusCode=400;res.end('Proof request rejected. Check wallet, origin, challenge validity and existing receipt.');}});
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});origin='http://'+hostname+':'+server.address().port;
 return {server,origin};
}
if(import.meta.main){try{
 assert(!process.env.CODESPACES&&!process.env.CI&&!process.env.VERCEL&&!/^\/(?:workspace|workspaces)(?:\/|$)/.test(process.cwd()),'Run this wallet proof page on the owner Chromebook, not in a cloud environment.');
 const [file,sourceCommit,outputDirectory]=process.argv.slice(2);assert(file&&sourceCommit&&outputDirectory,'Provide public challenge JSON, full source commit and unused owner-local output directory.');
 const raw=await readFile(file);assert(raw.length<=32000);const {origin}=await startOwnerWalletProof({challenge:JSON.parse(raw),sourceCommit,outputDirectory});console.log('Open '+origin+' in Chromebook Chrome with installed Phantom. Off-chain message proof only. Ctrl+C stops the local server.');
}catch{console.error('Owner-local proof setup failed. Verify the public challenge and local output directory.');process.exitCode=1;}}
