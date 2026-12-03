// Deterministic fuzz of the actual client arithmetic against a separate
// explicit marginal-price oracle. This does not execute the Solana program.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { potential, validateV5, v5Quote, v5Budget } from '../src/lib/v5-pricing.ts';
const U64=(1n<<64n)-1n;
function generator(seed) { let state=seed>>>0;return max=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state%max;}; }

test('seeded production-pricing fuzz conserves reserves and lifetime fee custody across mixed trades',()=>{
  let operations=0;
  for(const seed of [0x65_35,0xdeadbeef,0xffffffff,1]) {
    const random=generator(seed);
    for(let curve=0;curve<40;curve++) {
      const lots=2+random(127),quantum=10n**BigInt(random(10));
      const start=BigInt(101+random(100000)),end=start+BigInt(random(200000));
      const p=validateV5({inventory:BigInt(lots)*quantum,quantum,start,end});
      // Separate O(n) marginal oracle; production uses logarithmic floorSum.
      const reserves=[0n];
      for(let i=0;i<lots;i++)reserves.push(reserves[i]+start+((end-start)*BigInt(i)+BigInt(lots-2))/BigInt(lots-1));
      let sold=0,held=0n,platform=0n,creator=0n,inflow=0n,outflow=0n;
      for(let step=0;step<100;step++) {
        const sell=sold===lots||(sold>0&&random(2)===0);
        const n=1+random(sell?sold:lots-sold);
        const target=sold+(sell?-n:n),amount=BigInt(n)*quantum;
        const raw=sell?reserves[sold]-reserves[target]:reserves[target]-reserves[sold];
        const q=v5Quote(p,BigInt(sold)*quantum,amount,platform,creator,sell);
        assert.equal(q.raw,raw);
        assert.equal(q.total,(raw+99n)/100n);
        if(sell){held-=raw;outflow+=q.user;}else{held+=raw;inflow+=q.user;}
        platform+=q.platform;creator+=q.creator;sold=target;
        assert.equal(held,reserves[sold]);
        assert.equal(held,potential(p,BigInt(sold)*quantum));
        assert.equal(inflow,outflow+held+platform+creator);
        assert.equal(platform,(13n*(platform+creator)+19n)/20n);
        assert(creator>=0n&&platform>=0n&&q.user>0n);
        if(!sell) {
          const budget=v5Budget(p,BigInt(sold-n)*quantum,q.user,platform-q.platform,creator-q.creator);
          assert.equal(budget.amount,amount);
          assert.equal(budget.user,q.user);
        }
        operations++;
      }
      if(sold) {
        const q=v5Quote(p,BigInt(sold)*quantum,BigInt(sold)*quantum,platform,creator,true);
        assert.equal(q.raw,held);outflow+=q.user;platform+=q.platform;creator+=q.creator;held-=q.raw;
      }
      assert.equal(held,0n);assert.equal(inflow-outflow,platform+creator);
    }
  }
  assert.equal(operations,16000);
});

test('pricing rejects malformed supply, fractional lots, exhausted inventory, and overflow before submission',()=>{
  const p={inventory:1000n,quantum:10n,start:101n,end:1000n};
  for(const patch of [{quantum:0n},{inventory:999n},{start:0n},{end:100n},{inventory:U64+1n}])
    assert.throws(()=>validateV5({...p,...patch}));
  for(const args of [[0n,0n],[0n,1n],[0n,1010n],[1000n,10n],[0n,-10n]])
    assert.throws(()=>v5Quote(p,...args));
  assert.throws(()=>v5Quote(p,0n,10n,0n,0n,true));
  assert.throws(()=>v5Quote(p,0n,10n,U64,0n));
  assert.throws(()=>validateV5({inventory:U64-1n,quantum:1n,start:U64,end:U64}));
});
