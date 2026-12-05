// Re-read finalized executable, loader authority and on-chain pilot gate before signing and submission.
import { address, createSolanaRpc, getAddressDecoder, getAddressEncoder, getProgramDerivedAddress } from '@solana/kit';
import { assertMainnetReleaseIdentity } from './mainnet-release-identity.ts';
import type { MainnetPilotProfile } from './mainnet-pilot-policy.ts';
const LOADER = address('BPFLoaderUpgradeab1e11111111111111111111111');
export async function verifyMainnetPilotState(rpc: ReturnType<typeof createSolanaRpc>, profile: MainnetPilotProfile, allowClosed = false) {
  const program = address(profile.program), encode = getAddressEncoder(), decode = getAddressDecoder();
  const [programData] = await getProgramDerivedAddress({ programAddress: LOADER, seeds: [encode.encode(program)] });
  const [control, bump] = await getProgramDerivedAddress({ programAddress: program, seeds: ['release-control'] });
  const snapshot = await rpc.getMultipleAccounts([program, programData, control], { encoding: 'base64', commitment: 'finalized' })
    .send({ abortSignal: AbortSignal.timeout(12000) });
  const [executable, state, gate] = snapshot.value;
  if (!executable?.executable || executable.owner !== LOADER || !state || state.executable || state.owner !== LOADER ||
      !gate || gate.executable || gate.owner !== program) throw Error('Mainnet pilot loader or release-control ownership differs.');
  const from = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const p = from(executable.data[0]), d = from(state.data[0]), g = from(gate.data[0]);
  const u32 = (b: Uint8Array, offset = 0) => new DataView(b.buffer, b.byteOffset, b.byteLength).getUint32(offset, true);
  if (p.length !== 36 || u32(p) !== 2 || decode.decode(p.subarray(4)) !== programData ||
      d.length < 45 + profile.executableBytes || u32(d) !== 3 || d[12] !== 1 ||
      decode.decode(d.subarray(13,45)) !== profile.upgradeAuthority ||
      g.length !== 10 || new TextDecoder().decode(g.subarray(0,8)) !== 'JEETCTL1' || g[8] !== bump || (g[9] !== 1 && !(allowClosed && g[9] === 0)) ||
      d.subarray(45 + profile.executableBytes).some(n => n !== 0)) throw Error('Mainnet pilot requires the exact upgrade authority and owner-only on-chain mode.');
  const elf = d.slice(45,45 + profile.executableBytes);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', elf));
  const hash = Array.from(digest, n => n.toString(16).padStart(2,'0')).join('');
  if (hash !== profile.executableSha256) throw Error('Mainnet executable differs from the approved pilot artifact.');
  assertMainnetReleaseIdentity(elf, profile.program, profile.containmentAuthority);
  return { observedSlot: snapshot.context.slot, programData, control, mode: g[9] as 0 | 1 };
}
