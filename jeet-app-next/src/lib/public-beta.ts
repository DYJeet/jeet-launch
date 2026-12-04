import { compiledMainnetPilotProfile, mainnetPilotConfigurationReady } from './mainnet-pilot-policy.ts';
import { WALLET_NETWORK } from './wallet-program.ts';
import { publicWriteConfigurationReady } from './public-write-policy.ts';
// Fail closed by default. Live Production remains read-only; no environment changes are made by this candidate.
export const PUBLIC_BETA_READ_ONLY = (WALLET_NETWORK === "mainnet" && !compiledMainnetPilotProfile()) || process.env.NEXT_PUBLIC_JEET_PUBLIC_BETA === "1";
export const MAINNET_PILOT_ENABLED = WALLET_NETWORK === "mainnet" && !PUBLIC_BETA_READ_ONLY;
export const PUBLIC_BETA_MESSAGE = MAINNET_PILOT_ENABLED ? "Private Mainnet owner-only pilot · real SOL. Only the designated pilot wallet can sign; public trading is unavailable." : WALLET_NETWORK === "mainnet" ? "Private Mainnet release preview · signing, trading, creation, claims and migration are disabled pending release acceptance." : "Devnet beta · test tokens have no monetary value. Creation, signing, trading, claims and migration are disabled pending post-upgrade acceptance.";
export function assertTransactionsEnabled() {
  if (PUBLIC_BETA_READ_ONLY || (typeof window === 'undefined' && publicBetaServerReadOnly())) throw Error("Transaction operations are disabled by release controls. " + PUBLIC_BETA_MESSAGE);
}
export function publicBetaServerReadOnly() {
  return PUBLIC_BETA_READ_ONLY || (WALLET_NETWORK === 'mainnet' && !mainnetPilotConfigurationReady(process.env)) || (process.env.VERCEL === '1' && !publicWriteConfigurationReady(process.env));
}
