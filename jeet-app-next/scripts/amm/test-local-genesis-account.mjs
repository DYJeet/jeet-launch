import test from 'node:test';
import assert from 'node:assert/strict';
import { localGenesisAccount } from './local-genesis-account.mjs';
test('u64 rent epoch is normalized locally without changing captured economics or bytes', () => {
 const raw='{"pubkey":"fixture","account":{"lamports":2500000000,"owner":"owner","executable":false,"data":["AA==","base64"],"rentEpoch":18446744073709551615}}';
 const parsed=JSON.parse(raw); const actual=localGenesisAccount(raw);
 assert.deepEqual(actual,{...parsed,account:{...parsed.account,rentEpoch:0}});
 assert.equal(JSON.parse(JSON.stringify(actual)).account.rentEpoch,0);
});
test('unsafe captured balances fail instead of being rounded', () => {
 assert.throws(()=>localGenesisAccount('{"pubkey":"fixture","account":{"lamports":9007199254740993}}'),/lamports must remain exact/);
});
