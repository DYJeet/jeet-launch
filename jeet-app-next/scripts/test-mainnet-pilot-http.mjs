// Built candidate + local TLS RPC fixtures + real local SQLite. No hosted/Solana traffic or owner wallet.
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { createServer as httpsServer } from 'node:https';
import { request as httpRequest } from 'node:http';
import { mkdtemp,writeFile,readFile,symlink,mkdir,cp,readdir } from 'node:fs/promises';
import { join,resolve } from 'node:path';
import { chromium,request as httpClient } from 'playwright';
import { createHash } from 'node:crypto';
import { AccountRole,address,getAddressEncoder,createTransactionMessage,setTransactionMessageFeePayerSigner,setTransactionMessageLifetimeUsingBlockhash,
 appendTransactionMessageInstructions,compileTransaction,getBase64EncodedWireTransaction,signTransactionMessageWithSigners,getSignatureFromTransaction,getTransactionDecoder } from '@solana/kit';
import { pilotFixture } from './fixtures/mainnet-pilot.mjs';
const fixture=await pilotFixture(),root=process.cwd(),dir=await mkdtemp('/tmp/jeet-pilot-http-');
const children=[],servers=[],rpcCalls=[],checks=[];let browser,http;
const reuse=process.env.JEET_MAINNET_PILOT_HTTP_REUSE;
let recovered;
if(reuse){
 recovered=JSON.parse(await readFile(join(reuse,'public-profile.json'),'utf8'));
 fixture.env=recovered.env;fixture.program=recovered.env.NEXT_PUBLIC_JEET_MAINNET_PROGRAM_ID;fixture.programData=recovered.programData;fixture.control=recovered.control;
 fixture.values=recovered.accountFixture.map(a=>({...a,lamports:BigInt(a.lamports)}));fixture.g=Buffer.from(fixture.values[2].data[0],'base64');
 const files=execFileSync('git',['ls-files','src','next.config.ts','package.json','package-lock.json','tsconfig.json'],{encoding:'utf8'}).trim().split('\n');
 for(const file of files){const a=await readFile(join(root,file)),b=await readFile(join(reuse,'jeet-app-next',file));assert.equal(createHash('sha256').update(a).digest('hex'),createHash('sha256').update(b).digest('hex'),'Built product source differs: '+file);}
 const phase=JSON.parse(await readFile(join(reuse,'http-phase.json'),'utf8'));assert.equal(phase.status,'PASS_HTTP_BROWSER_PENDING');checks.push(...phase.checks);
}
const pause=ms=>new Promise(r=>setTimeout(r,ms));
function start(args,cwd,env={}){
 const child=spawn(process.execPath,args,{cwd,env:{...process.env,...env},stdio:['ignore','pipe','pipe']});let output='';
 child.stdout.on('data',b=>output+=b);child.stderr.on('data',b=>output+=b);child.diagnostics=()=>output;children.push(child);return child;
}
async function listen(server){server.listen(0,'127.0.0.1');await once(server,'listening');servers.push(server);return server.address().port;}
function proxy(req,res,port){const out=httpRequest({host:'127.0.0.1',port,path:req.url,method:req.method,headers:req.headers},r=>{res.writeHead(r.statusCode,r.headers);r.pipe(res);});out.on('error',()=>{res.writeHead(503);res.end();});req.pipe(out);}
async function wire(opcode,signed){const message=appendTransactionMessageInstructions([{programAddress:fixture.program,data:Uint8Array.of(opcode),accounts:[{address:fixture.owner.address,signer:fixture.owner,role:AccountRole.READONLY_SIGNER}]}],
 setTransactionMessageLifetimeUsingBlockhash({blockhash:address('11111111111111111111111111111111'),lastValidBlockHeight:123n},setTransactionMessageFeePayerSigner(fixture.owner,createTransactionMessage({version:0}))));
 return getBase64EncodedWireTransaction(signed?await signTransactionMessageWithSigners(message):compileTransaction(message));}
try{
 execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-keyout',join(dir,'fixture-key.pem'),'-out',join(dir,'fixture-ca.pem'),'-days','1','-subj','/CN=localhost','-addext','subjectAltName=DNS:localhost,IP:127.0.0.1'],{stdio:'ignore'});
 const tls={key:await readFile(join(dir,'fixture-key.pem')),cert:await readFile(join(dir,'fixture-ca.pem'))};
 const trusted = await readFile(process.env.NODE_EXTRA_CA_CERTS ?? '/etc/ssl/certs/ca-certificates.crt');
 await writeFile(join(dir,'combined-trusted-ca.pem'),Buffer.concat([trusted,Buffer.from('\n'),tls.cert]));
 const rpcPort=await listen(httpsServer(tls,async(req,res)=>{
  let raw='';for await(const b of req)raw+=b;const body=JSON.parse(raw);rpcCalls.push(body.method);let result;
  switch(body.method){
   case 'getGenesisHash':result='5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d';break;
   case 'getMultipleAccounts':assert.deepEqual(body.params[0],[fixture.program,fixture.programData,fixture.control]);result={context:{slot:100},value:fixture.values};break;
   case 'getAccountInfo':result={context:{slot:100},value:body.params[0]===fixture.program?fixture.values[0]:null};break;
   case 'getSlot':result=100;break;
   case 'getFirstAvailableBlock':result=0;break;
   case 'getSignaturesForAddress':result=[];break;
   case 'getMinimumBalanceForRentExemption':result=1000000;break;
   case 'getBalance':result={context:{slot:100},value:10000000};break;
   case 'simulateTransaction':result={context:{slot:100},value:{err:null,logs:[]}};break;
   case 'sendTransaction':result=getSignatureFromTransaction(getTransactionDecoder().decode(Buffer.from(body.params[0],'base64')));break;
   default:throw Error('Unexpected synthetic RPC method '+body.method);
  }
  res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({jsonrpc:'2.0',id:body.id,result},(_,v)=>typeof v==='bigint'?Number(v):v));
 }));
 const token='nonsecret-pilot-http-fixture-backend-token';
 const backend=start(['scripts/shared-index-server.mjs'],root,{NODE_ENV:'test',JEET_SHARED_MAINNET_PROGRAM_ID:fixture.program,JEET_SHARED_DB:join(dir,'index.sqlite'),JEET_SHARED_BACKEND_TOKEN:token,PORT:'0'});
 const backendPort=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error(backend.diagnostics())),8000);backend.stdout.on('data',b=>{for(const line of b.toString().split('\n'))try{const r=JSON.parse(line);if(r.status==='ready'){clearTimeout(timer);resolve(r.port);}}catch{}});});
 const indexPort=await listen(httpsServer(tls,(req,res)=>proxy(req,res,backendPort)));
 let nextPort;const port=await listen(httpsServer(tls,(req,res)=>proxy(req,res,nextPort)));const origin='https://127.0.0.1:'+port;
 const {createServer}=await import('node:net');const reservation=createServer();reservation.listen(0,'127.0.0.1');await once(reservation,'listening');nextPort=reservation.address().port;await new Promise(r=>reservation.close(r));
 const env={...fixture.env,NODE_ENV:'production',NODE_EXTRA_CA_CERTS:join(dir,'combined-trusted-ca.pem'),JEET_MAINNET_PILOT_ORIGIN:origin,VERCEL_URL:'127.0.0.1:'+port,
 JEET_MAINNET_READ_RPC:'https://127.0.0.1:'+rpcPort,JEET_SHARED_BACKEND_URL:'https://127.0.0.1:'+indexPort,JEET_SHARED_BACKEND_TOKEN:token};
 const tree=reuse?recovered.sourceTree:execFileSync('git',['write-tree'],{encoding:'utf8'}).trim();
 let app;
 if(reuse){app=join(reuse,'jeet-app-next');console.log('PILOT_REUSED_BUILD '+app);}else{
 const repo=execFileSync('git',['rev-parse','--show-toplevel'],{encoding:'utf8'}).trim();
 const archive=execFileSync('git',['-C',repo,'archive','--format=tar',tree,'jeet-app-next'],{maxBuffer:100*1024*1024});
 execFileSync('tar',['-xf','-','-C',dir],{input:archive});app=join(dir,'jeet-app-next');await symlink(resolve('node_modules'),join(app,'node_modules'),'dir');
 try{await mkdir(join(app,'.next/cache'),{recursive:true});await cp(join(root,'.next/cache'),join(app,'.next/cache'),{recursive:true});}catch{/* Cache optional. */}
 await writeFile(join(dir,'public-profile.json'),JSON.stringify({env,programData:fixture.programData,control:fixture.control,accountFixture:fixture.values,sourceTree:tree},(_,v)=>typeof v==='bigint'?v.toString():v,2));
 const build=start(['node_modules/next/dist/bin/next','build','--webpack'],app,env);console.log('PILOT_BUILD_STARTED '+dir);
 const buildTimer=setTimeout(()=>build.kill('SIGTERM'),420000);const [code]=await once(build,'exit');clearTimeout(buildTimer);await writeFile(join(dir,'build.log'),build.diagnostics());assert.equal(code,0,build.diagnostics().slice(-5000));checks.push('Exact staged candidate builds with a complete synthetic private pilot profile');
 }
 const server=start(['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port',String(nextPort)],app,env);
 for(let n=0;n<100;n++){if(server.exitCode!==null)throw Error(server.diagnostics());try{if((await fetch('http://127.0.0.1:'+nextPort,{headers:{host:'127.0.0.1:'+port}})).ok)break;}catch{}if(n===99)throw Error('Next startup timeout');await pause(250);}
 http=await httpClient.newContext({ignoreHTTPSErrors:true});const post=(path,data)=>http.post(origin+path,{data,headers:{'content-type':'application/json',origin}});
 const environment=await http.get(origin+'/api/wallet/environment');assert.equal(environment.status(),200,await environment.text());assert.equal((await environment.json()).program,fixture.program);
 if(!reuse){
 const send=(method,tx)=>post('/api/wallet/rpc',{jsonrpc:'2.0',id:1,method,params:[tx,{encoding:'base64',preflightCommitment:'confirmed',commitment:'confirmed',maxRetries:0,sigVerify:false}]});
 const unsigned=await wire(20,false);assert.equal((await send('simulateTransaction',unsigned)).status(),200);
 const sendsBefore=rpcCalls.filter(m=>m==='sendTransaction').length;assert.equal((await send('sendTransaction',unsigned)).status(),503);assert.equal(rpcCalls.filter(m=>m==='sendTransaction').length,sendsBefore);
 assert.equal((await send('sendTransaction',await wire(20,true))).status(),200);checks.push('Built server validates exact artifact, permits synthetic owner simulation and forwards only genuinely signed fixture wire to local RPC');
 fixture.g[9]=0;fixture.values[2].data[0]=fixture.g.toString('base64');
 const simulationsBefore=rpcCalls.filter(m=>m==='simulateTransaction').length;assert.equal((await send('simulateTransaction',await wire(19,false))).status(),503);assert.equal(rpcCalls.filter(m=>m==='simulateTransaction').length,simulationsBefore);
 assert.equal((await send('simulateTransaction',unsigned)).status(),200);assert.equal((await post('/api/local-assets',{})).status(),400);
 fixture.g[9]=1;fixture.values[2].data[0]=fixture.g.toString('base64');assert.equal((await post('/api/local-assets',{})).status(),400);
 assert.equal((await http.get(origin+'/api/wallet/environment',{headers:{origin:'https://foreign.example'}})).status(),503);checks.push('Closed control blocks new exposure and uploads while ordinary redemption reaches local simulation; foreign origins fail');
 await writeFile(join(dir,'http-phase.json'),JSON.stringify({status:'PASS_HTTP_BROWSER_PENDING',sourceTree:tree,checks},null,2));
 }
 browser=await chromium.launch({executablePath:process.env.JEET_CHROMIUM_BIN??'/usr/bin/chromium',headless:true,args:process.env.JEET_CHROMIUM_ARGS_JSON?JSON.parse(process.env.JEET_CHROMIUM_ARGS_JSON):['--no-sandbox']});
 const context=await browser.newContext({ignoreHTTPSErrors:true});await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
 for(const viewport of [{width:1365,height:900},{width:390,height:844}]){const page=await context.newPage();await page.setViewportSize(viewport);const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(({owner,publicKey})=>{
   let connected=false;const listeners=new Set();
   const account={address:owner,publicKey:Uint8Array.from(publicKey),chains:['solana:mainnet'],features:['solana:signTransaction']};
   const notify=()=>listeners.forEach(fn=>fn({accounts:connected?[account]:[]}));
   const wallet={version:'1.0.0',name:'JeeT synthetic Mainnet reader',icon:'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciLz4=',chains:['solana:mainnet'],get accounts(){return connected?[account]:[];},features:{
    'standard:connect':{version:'1.0.0',connect:async()=>{connected=true;notify();return{accounts:[account]};}},
    'standard:disconnect':{version:'1.0.0',disconnect:async()=>{connected=false;notify();}},
    'standard:events':{version:'1.0.0',on:(_,fn)=>{listeners.add(fn);return()=>listeners.delete(fn);}},
    'solana:signTransaction':{version:'1.0.0',supportedTransactionVersions:[0,'legacy'],signTransaction:async()=>{throw Error('Synthetic reader cannot sign; browser test must never submit a transaction.');}}
   }};
   const register=api=>api.register(wallet);window.addEventListener('wallet-standard:app-ready',e=>register(e.detail));window.dispatchEvent(new CustomEvent('wallet-standard:register-wallet',{detail:register}));
  },{owner:fixture.env.NEXT_PUBLIC_JEET_MAINNET_CONTAINMENT_AUTHORITY,publicKey:Array.from(getAddressEncoder().encode(address(fixture.env.NEXT_PUBLIC_JEET_MAINNET_CONTAINMENT_AUTHORITY)))});

  await page.goto(origin+'/create');await page.getByRole('heading',{name:'Create a Mainnet pilot coin'}).waitFor();await page.getByText(/Private Mainnet owner-only pilot · real SOL/).first().waitFor();await page.getByText(/Private owner-only Mainnet pilot. Transactions use real SOL/).waitFor();
  console.log('BROWSER_CREATE_STATE',JSON.stringify({buttons:await page.locator('button').allTextContents(),fields:await page.locator('input').count(),text:(await page.locator('body').innerText()).slice(-2400)}));
  if(!await page.getByLabel('Token name',{exact:true}).count())await page.getByRole('button',{name:'Connect JeeT synthetic Mainnet reader',exact:true}).click();
  await page.getByLabel('Token name',{exact:true}).waitFor();await page.getByLabel('Token name',{exact:true}).fill('Pilot Fixture');await page.getByLabel('Ticker',{exact:true}).fill('PILOT');assert(await page.locator('input').count()>0);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(errors,[]);
  const html=await page.content();assert(!html.includes(token));assert(!html.includes(env.PINATA_JWT));await page.close();}
 await context.close();checks.push('Desktop and mobile emulation render operational creation, real-SOL warning and no overflow/hydration errors; no server fixture credential appears in HTML');
 for(const file of await readdir(join(app,'.next/static'),{recursive:true})){if(file.endsWith('.js')){const content=await readFile(join(app,'.next/static',file),'utf8');assert(!content.includes(token)&&!content.includes(env.PINATA_JWT),'Server fixture credential entered a client bundle.');}}
 const report={status:'PASS',sourceTree:tree,browserVersion:browser.version(),scope:'Built local HTTPS candidate, synthetic Mainnet RPC and disposable software signatures; real local SQLite backend',checks,
 realSolanaRequests:0,publicBlockchainTransactions:0,ownerWalletUsed:false,hostedDeployments:0,hostedProtectedAcceptance:'BLOCKED: no share links or deployment-protection bypass attempted',logs:dir};
 await writeFile(join(dir,'report.json'),JSON.stringify(report,null,2)+'\n');console.log('PILOT_HTTP_RESULT '+JSON.stringify(report));
 if(process.env.JEET_MAINNET_PILOT_HTTP_REPORT)await writeFile(process.env.JEET_MAINNET_PILOT_HTTP_REPORT,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
}finally{
 await browser?.close();await http?.dispose();for(const server of servers.reverse()){server.closeAllConnections();server.close();}
 for(const child of children.reverse()){if(child.exitCode!==null||child.signalCode!==null)continue;const done=once(child,'exit');child.kill('SIGTERM');const timer=setTimeout(()=>child.kill('SIGKILL'),5000);await done;clearTimeout(timer);}
 console.log('PILOT_HTTP_LOGS '+dir);
}
