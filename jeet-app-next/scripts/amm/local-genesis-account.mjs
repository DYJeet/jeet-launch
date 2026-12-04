// Local replay only: rentEpoch is validator bookkeeping, not account economics.
import assert from 'node:assert/strict';
export function localGenesisAccount(raw) {
  const source = JSON.parse(raw);
  assert(source && typeof source.pubkey === 'string' && source.account, 'Invalid captured account.');
  assert(Number.isSafeInteger(source.account.lamports) && source.account.lamports >= 0,
    'Captured account lamports must remain exact.');
  // Mainnet rent-exempt accounts can report u64::MAX. JSON.parse rounds that
  // number beyond u64; serializing it breaks Agave genesis deserialization.
  // Initialize only the local rent epoch to zero; retain bytes, owner and SOL.
  return { ...source, account: { ...source.account, rentEpoch: 0 } };
}
