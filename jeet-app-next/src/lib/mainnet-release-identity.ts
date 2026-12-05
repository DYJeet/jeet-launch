// Public read-only executable record. No signer, wallet or RPC.
import { address, getAddressEncoder, getAddressDecoder } from '@solana/kit';
import { TREASURY } from './mainnet-identity.ts';
const MAGIC = new TextEncoder().encode('JEETID01');
export const MAINNET_RELEASE_IDENTITY_BYTES = 104;
export function mainnetReleaseIdentityBytes(program: string, containmentAuthority: string) {
  const encode = getAddressEncoder(), bytes = new Uint8Array(MAINNET_RELEASE_IDENTITY_BYTES);
  bytes.set(MAGIC); bytes.set(encode.encode(address(program)),8);
  bytes.set(encode.encode(address(containmentAuthority)),40);bytes.set(encode.encode(TREASURY),72);
  return bytes;
}
export function readMainnetReleaseIdentity(bytes: Uint8Array) {
  let found = -1;
  for (let at = bytes.indexOf(MAGIC[0]); at >= 0; at = bytes.indexOf(MAGIC[0],at+1)) {
    if (at+MAINNET_RELEASE_IDENTITY_BYTES > bytes.length || !MAGIC.every((b,i)=>bytes[at+i]===b)) continue;
    if (found !== -1) throw Error('Ambiguous Mainnet executable identity record.');
    found = at;
  }
  if (found < 0) throw Error('Mainnet executable identity record is missing.');
  const decode = getAddressDecoder();
  return { schema: 'JEETID01' as const, offset: found,
    program: decode.decode(bytes.subarray(found+8,found+40)),
    containmentAuthority: decode.decode(bytes.subarray(found+40,found+72)),
    treasury: decode.decode(bytes.subarray(found+72,found+104)) };
}
export function assertMainnetReleaseIdentity(bytes: Uint8Array, program: string, containmentAuthority?: string) {
  const record = readMainnetReleaseIdentity(bytes);
  if (record.program !== program || record.treasury !== TREASURY ||
      (containmentAuthority !== undefined && record.containmentAuthority !== containmentAuthority))
    throw Error('Mainnet executable identity record differs from the approved program, containment authority or treasury.');
  return record;
}
