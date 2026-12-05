import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSigner } from '@solana/kit';
import { mainnetReleaseIdentityBytes,readMainnetReleaseIdentity,assertMainnetReleaseIdentity } from '../src/lib/mainnet-release-identity.ts';
test('stable record binds all three identities and rejects omission, substitution, duplicates and truncation',async()=>{
 const program=(await generateKeyPairSigner()).address,authority=(await generateKeyPairSigner()).address;
 const record=mainnetReleaseIdentityBytes(program,authority),elf=new Uint8Array(160);elf.set(record,16);
 assert.equal(assertMainnetReleaseIdentity(elf,program,authority).offset,16);
 assert.equal(readMainnetReleaseIdentity(elf).containmentAuthority,authority);
 assert.throws(()=>assertMainnetReleaseIdentity(elf,authority,program),/differs/);
 const changed=elf.slice();changed[16+72]^=1;assert.throws(()=>assertMainnetReleaseIdentity(changed,program,authority),/treasury/);
 assert.throws(()=>readMainnetReleaseIdentity(record.subarray(0,103)),/missing/);
 assert.throws(()=>readMainnetReleaseIdentity(new Uint8Array(160)),/missing/);
 const duplicate=new Uint8Array(208);duplicate.set(record);duplicate.set(record,104);assert.throws(()=>readMainnetReleaseIdentity(duplicate),/Ambiguous/);
});
