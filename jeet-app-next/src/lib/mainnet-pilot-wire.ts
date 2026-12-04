// Server-side relay restriction; owner signatures remain mandatory for real submissions.
import { address, getTransactionDecoder, getTransactionEncoder, getCompiledTransactionMessageDecoder,
  getPublicKeyFromAddress, verifySignature } from '@solana/kit';
import { assertPilotWallet, type MainnetPilotProfile } from './mainnet-pilot-policy.ts';
export async function validateMainnetPilotWire(base64: string, profile: MainnetPilotProfile, signed: boolean) {
  const wire = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
  if (!wire.length || wire.length > 1232) throw Error('Invalid pilot transaction size.');
  const transaction = getTransactionDecoder().decode(wire);
  const canonical = getTransactionEncoder().encode(transaction);
  if (wire.length !== canonical.length || wire.some((b,i) => b !== canonical[i])) throw Error('Noncanonical pilot wire.');
  const message = getCompiledTransactionMessageDecoder().decode(transaction.messageBytes);
  if (message.version !== 0 || (message.addressTableLookups?.length ?? 0) !== 0 || !message.instructions.length)
    throw Error('Pilot messages require explicit v0 static accounts and instructions.');
  const payer = message.staticAccounts[0];
  assertPilotWallet(profile, payer);
  const allowed = new Set([profile.program, '11111111111111111111111111111111',
    'ComputeBudget111111111111111111111111111111', 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
    'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL', 'metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s',
    'CPMMoo8L3F4NbTegBCKVNunggL7H1ZpdTHKxQB5qKP1C']);
  let hasRedemption = false, closedRedemptionOnly = true;
  for (const instruction of message.instructions) {
    const target = message.staticAccounts[instruction.programAddressIndex];
    if (!allowed.has(target)) throw Error('Unsupported program in private pilot transaction.');
    if (target === profile.program) {
      const opcode = instruction.data?.[0];
      if (opcode === undefined || ![0,2,10,16,17,18,19,20,21,22,23].includes(opcode)) throw Error('Pilot relay rejects legacy and administrative instructions.');
      if (opcode === 10 || opcode === 20) hasRedemption = true;
      else closedRedemptionOnly = false;
    } else if (target !== 'ComputeBudget111111111111111111111111111111') closedRedemptionOnly = false;
  }
  if (signed) {
    const signers = message.staticAccounts.slice(0,message.header.numSignerAccounts);
    for (const signer of signers) {
      const signature = transaction.signatures[address(signer)];
      if (!signature || !await verifySignature(await getPublicKeyFromAddress(address(signer)), signature, transaction.messageBytes))
        throw Error('Valid signatures are required before pilot submission.');
    }
  }
  return { payer, transaction, allowClosed: hasRedemption && closedRedemptionOnly };
}
