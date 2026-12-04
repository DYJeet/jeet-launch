// Release preparation only. Setting these gates in a deployment requires separate owner authorization.
import { finalMainnetSigner, TREASURY } from './mainnet-identity.ts';
export type MainnetPilotProfile = {
  program: string; containmentAuthority: string; upgradeAuthority: string;
  executableSha256: string; executableBytes: number; maximumDebitLamports: bigint;
};
type Env = Record<string, string | undefined>;
export function mainnetPilotPublicProfile(env: Env): MainnetPilotProfile | null {
  if (env.NEXT_PUBLIC_JEET_WALLET_NETWORK !== 'mainnet' || env.NEXT_PUBLIC_JEET_MAINNET_MODE !== 'pilot') return null;
  try {
    const program = finalMainnetSigner(env.NEXT_PUBLIC_JEET_MAINNET_PROGRAM_ID ?? '');
    const containmentAuthority = finalMainnetSigner(env.NEXT_PUBLIC_JEET_MAINNET_CONTAINMENT_AUTHORITY ?? '');
    const upgradeAuthority = finalMainnetSigner(env.NEXT_PUBLIC_JEET_MAINNET_UPGRADE_AUTHORITY ?? '');
    if (new Set([program, containmentAuthority, upgradeAuthority, TREASURY]).size !== 4) return null;
    const hash = env.NEXT_PUBLIC_JEET_MAINNET_EXECUTABLE_SHA256 ?? '';
    const bytes = env.NEXT_PUBLIC_JEET_MAINNET_EXECUTABLE_BYTES ?? '';
    const budget = env.NEXT_PUBLIC_JEET_MAINNET_MAX_DEBIT_LAMPORTS ?? '';
    if (!/^[a-f0-9]{64}$/.test(hash) || !/^[1-9]\d{1,7}$/.test(bytes) || Number(bytes) < 46 || Number(bytes) > 10 * 1024 * 1024 - 45 ||
        !/^[1-9]\d{0,19}$/.test(budget) || BigInt(budget) > (1n << 64n) - 1n) return null;
    return { program, containmentAuthority, upgradeAuthority, executableSha256: hash, executableBytes: Number(bytes), maximumDebitLamports: BigInt(budget) };
  } catch { return null; }
}
// Use literal NEXT_PUBLIC accesses so Next freezes only these public values into the client bundle.
export function compiledMainnetPilotProfile() {
  return mainnetPilotPublicProfile({
    NEXT_PUBLIC_JEET_WALLET_NETWORK: process.env.NEXT_PUBLIC_JEET_WALLET_NETWORK,
    NEXT_PUBLIC_JEET_MAINNET_MODE: process.env.NEXT_PUBLIC_JEET_MAINNET_MODE,
    NEXT_PUBLIC_JEET_MAINNET_PROGRAM_ID: process.env.NEXT_PUBLIC_JEET_MAINNET_PROGRAM_ID,
    NEXT_PUBLIC_JEET_MAINNET_CONTAINMENT_AUTHORITY: process.env.NEXT_PUBLIC_JEET_MAINNET_CONTAINMENT_AUTHORITY,
    NEXT_PUBLIC_JEET_MAINNET_UPGRADE_AUTHORITY: process.env.NEXT_PUBLIC_JEET_MAINNET_UPGRADE_AUTHORITY,
    NEXT_PUBLIC_JEET_MAINNET_EXECUTABLE_SHA256: process.env.NEXT_PUBLIC_JEET_MAINNET_EXECUTABLE_SHA256,
    NEXT_PUBLIC_JEET_MAINNET_EXECUTABLE_BYTES: process.env.NEXT_PUBLIC_JEET_MAINNET_EXECUTABLE_BYTES,
    NEXT_PUBLIC_JEET_MAINNET_MAX_DEBIT_LAMPORTS: process.env.NEXT_PUBLIC_JEET_MAINNET_MAX_DEBIT_LAMPORTS,
  });
}
function httpsOrigin(value: string) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) throw Error('Exact HTTPS origin required.');
  return url;
}
export function mainnetPilotConfigurationReady(env: Env) {
  const profile = mainnetPilotPublicProfile(env);
  if (!profile || env.JEET_MAINNET_PILOT !== '1' || env.NEXT_PUBLIC_JEET_PUBLIC_BETA !== '0' ||
      env.JEET_MAINNET_READ_PREVIEW === '1' || env.JEET_DEVNET_WALLET === '1' || env.JEET_LOCAL_WALLET === '1' ||
      env.JEET_MAINNET_PROGRAM_ID !== profile.program || env.JEET_SHARED_MAINNET_PROGRAM_ID !== profile.program ||
      !/^[a-f0-9]{40}$/.test(env.JEET_MAINNET_RELEASE_COMMIT ?? '') || !/^[a-f0-9]{64}$/.test(env.JEET_MAINNET_ACCEPTANCE_SHA256 ?? '') ||
      env.JEET_METADATA_STORAGE !== 'pinata' || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(env.PINATA_JWT ?? '') ||
      (env.JEET_SHARED_BACKEND_TOKEN?.length ?? 0) < 32 || (env.JEET_SHARED_BACKEND_TOKEN?.length ?? 0) > 256) return false;
  try {
    const origin = httpsOrigin(env.JEET_MAINNET_PILOT_ORIGIN ?? '');
    const backend = httpsOrigin(env.JEET_SHARED_BACKEND_URL ?? '');
    if (/devnet/i.test(backend.hostname) || backend.origin === origin.origin) return false;
    const rpc = new URL(env.JEET_MAINNET_READ_RPC ?? '');
    if (rpc.protocol !== 'https:' || rpc.username || rpc.password || rpc.hash) return false;
    // The first operational profile is private Preview only. No Mainnet Production build is permitted.
    if (env.VERCEL === '1' && (env.VERCEL_ENV !== 'preview' || env.VERCEL_URL !== origin.host ||
        env.VERCEL_PROJECT_ID !== 'prj_vGtdBgWX5aCwfKN3FUK9xzBja6x8')) return false;
    return true;
  } catch { return false; }
}
export function assertPilotWallet(profile: MainnetPilotProfile, wallet: string, debit?: bigint) {
  if (wallet !== profile.containmentAuthority) throw Error('The private Mainnet pilot permits only its containment-authority wallet.');
  if (debit !== undefined && (typeof debit !== 'bigint' || debit < 0n || debit > profile.maximumDebitLamports)) throw Error('Transaction exceeds the approved pilot expenditure bound.');
}
