import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync } from 'node:crypto';
import { getAddressDecoder,getAddressEncoder,getCompiledTransactionMessageDecoder } from '@solana/kit';
import { mainnetReleaseIdentityBytes } from '../../src/lib/mainnet-release-identity.ts';
import { mainnetDeploymentPlan } from './mainnet-deployment-plan.mjs';
import { TREASURY } from '../../src/lib/mainnet-identity.ts';
const publicAddress=()=>getAddressDecoder().decode(generateKeyPairSync('ed25519').publicKey.export({type:'spki',format:'der'}).subarray(-32));
function input(length=278128) {
 const program=publicAddress(),containmentAuthority=publicAddress();const binary=Buffer.alloc(length,12);Buffer.from('7f454c46','hex').copy(binary);
 binary.set(mainnetReleaseIdentityBytes(program,containmentAuthority),8);
 return {binary,expectedHash:createHash('sha256').update(binary).digest('hex'),program,containmentAuthority,payer:publicAddress(),upgradeAuthority:publicAddress(),buffer:publicAddress(),capacity:length,
 rent:{program:833120n,programData:1413769080n,temporaryBuffer:1413728440n},lifetime:{blockhash:'11111111111111111111111111111111',lastValidBlockHeight:123n}};
}
const decode=row=>getCompiledTransactionMessageDecoder().decode(Buffer.from(row.messageBase64,'base64'));
test('full-sized distinct-role plan preserves every byte, signatures, packet limits and atomic initialization',async()=>{
 const values=input(),plan=await mainnetDeploymentPlan(values);
 assert(!plan.signed&&!plan.authorizedToSubmit&&!plan.networkVerified&&!plan.feesPriced);
 assert(plan.rows.every(r=>r.wireBytes<=1232));
 const writes=plan.rows.filter(r=>r.name==='write-buffer');let next=0;const payload=[];
 for(const row of writes){const msg=decode(row);const data=Buffer.from(msg.instructions[0].data);assert.equal(data.readUInt32LE(0),1);assert.equal(data.readUInt32LE(4),next);assert.equal(data.readBigUInt64LE(8),BigInt(row.length));payload.push(data.subarray(16));next+=row.length;assert.deepEqual(row.requiredSigners,[values.payer]);}
 assert.equal(next,values.binary.length);assert.deepEqual(Buffer.concat(payload),values.binary);
 const init=plan.rows[0];assert.equal(decode(init).instructions.length,2);assert.equal(Buffer.from(decode(init).instructions[1].data).readUInt32LE(),0);assert.deepEqual(new Set(init.requiredSigners),new Set([values.payer,values.buffer]));
 const handoff=plan.rows.at(-2);assert.equal(Buffer.from(decode(handoff).instructions[0].data).readUInt32LE(),7);assert.deepEqual(new Set(handoff.requiredSigners),new Set([values.payer,values.upgradeAuthority]));
 const final=plan.rows.at(-1);assert.equal(decode(final).instructions.length,3);const deployment=Buffer.from(decode(final).instructions[2].data);assert.equal(deployment.readUInt32LE(),2);assert.equal(deployment.readBigUInt64LE(4),BigInt(values.capacity));assert.deepEqual(new Set(final.requiredSigners),new Set([values.payer,values.program,values.upgradeAuthority]));
 assert.equal(plan.rent.conservativeConcurrentFundingBeforeFees,2828330640n);assert.equal(plan.failureAfterHandoffClose.requiresSeparateApproval,true);
 assert.deepEqual(plan.failureBeforeHandoffClose.requiredSigners,[values.payer]);assert.deepEqual(new Set(plan.failureAfterHandoffClose.requiredSigners),new Set([values.payer,values.upgradeAuthority]));
});
test('final short chunk and larger selected upgrade capacity remain distinct from buffer length',async()=>{
 const values=input(2051);values.capacity=4096;const plan=await mainnetDeploymentPlan(values);assert.equal(plan.capacity,4096);assert.equal(plan.binaryLength,2051);const writes=plan.rows.filter(r=>r.name==='write-buffer');assert(writes.at(-1).length<plan.maxChunkBytes);
});
test('identity substitution, authority aliasing, bad hashes, capacity and rent fail before a plan exists',async()=>{
 const values=input(1001);
 for(const patch of [{payer:values.upgradeAuthority},{buffer:values.program},{containmentAuthority:values.program},{expectedHash:'0'.repeat(64)},{capacity:1000},{capacity:10*1024*1024},{rent:{...values.rent,program:0n}},{program:'5PeRukdBmgnWVXvpz9cP1kxcQfDd4mF7h1h2xDb7To4Y'}])await assert.rejects(mainnetDeploymentPlan({...values,...patch}));
 const changed=Buffer.from(values.binary);changed.fill(0,4,36);await assert.rejects(mainnetDeploymentPlan({...values,binary:changed,expectedHash:createHash('sha256').update(changed).digest('hex')}),/identity record/);
});
