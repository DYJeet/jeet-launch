// Local workerd acceptance of the exact temporary hosted recovery wrapper.
// No hosted endpoint, RPC, signer, or blockchain transaction is used.
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
const require = createRequire(resolve('workers/shared-devnet/package.json'));
const { build } = require('esbuild');
const { Miniflare } = require('miniflare');

test('exact recovery wrapper preserves SQLite quotas and marker through abort and removes diagnostics on restoration', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'jeet-recovery-runtime-'));
  const profile = JSON.parse(await readFile('workers/shared-devnet/wrangler.mainnet-read-preview.jsonc', 'utf8'));
  const token = 'isolated-local-recovery-acceptance-credential';
  let runtime;
  const bundle = async (entry, name) => {
    const output = join(dir, name);
    await build({entryPoints:[entry],outfile:output,bundle:true,platform:'node',format:'esm',target:'es2022',
      external:['cloudflare:workers'],alias:{'node:sqlite':resolve('workers/shared-devnet/src/sqlite-unavailable.ts')}});
    return readFile(output, 'utf8');
  };
  const open = script => new Miniflare({modules:true,script,compatibilityDate:profile.compatibility_date,
    compatibilityFlags:profile.compatibility_flags,
    durableObjects:{JEET_SHARED:{className:'JeetSharedIndex',useSQLite:true}},
    durableObjectsPersist:join(dir,'persist'),
    bindings:{...profile.vars,JEET_SHARED_BACKEND_TOKEN:token}});
  const call = async (op, args = [], credential = token) => {
    const response = await runtime.dispatchFetch('https://recovery.test/v1/index', {
      method:'POST',headers:{authorization:'Bearer '+credential,'content-type':'application/json'},
      body:JSON.stringify({op,args})});
    return {status:response.status,result:response.ok ? (await response.json()).result : null};
  };
  try {
    const probe = await bundle('scripts/readiness/mainnet-worker-recovery-probe.mjs','probe.mjs');
    const normal = await bundle('workers/shared-devnet/src/worker.mjs','normal.mjs');
    runtime = open(probe);
    assert.equal((await call('__jeet_probe_seed',['a'.repeat(64)],'wrong')).status,401);
    assert.equal((await call('__jeet_probe_seed',['a'.repeat(64)])).result,true);
    // Begin near a fresh quota window; leave enough time for the local restart.
    if (Date.now()%60000 > 45000) await new Promise(r=>setTimeout(r,60010-Date.now()%60000));
    const client = 'b'.repeat(64);
    const outcomes = await Promise.all(Array.from({length:61},()=>call('admit',[client,'read'])));
    assert(outcomes.every(x=>x.status===200));
    assert.equal(outcomes.filter(x=>x.result===true).length,60);
    assert.equal(outcomes.filter(x=>x.result===false).length,1);
    const before = (await call('__jeet_probe_state')).result;
    assert.equal(before.marker,'a'.repeat(64));
    assert.equal(before.globalRead[0].count,60);
    assert.equal((await call('__jeet_probe_abort')).status,503);
    const after = (await call('__jeet_probe_state')).result;
    assert.notEqual(after.instance,before.instance);
    assert.equal(after.marker,before.marker);
    assert.deepEqual(after.globalRead,before.globalRead);
    assert.equal((await call('admit',[client,'read'])).result,false);
    assert.equal((await call('__jeet_probe_clear')).result,true);
    await runtime.dispose();
    runtime = open(normal);
    for (const op of ['__jeet_probe_state','__jeet_probe_seed','__jeet_probe_abort','__jeet_probe_clear'])
      assert.equal((await call(op,op.endsWith('seed')?['c'.repeat(64)]:[])).status,400);
    assert.equal((await call('admit',[client,'read'])).result,false);
    const namespace = '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d:'+profile.vars.JEET_SHARED_MAINNET_PROGRAM_ID;
    assert.deepEqual((await call('checkpoint',[namespace,'launch-activations-v1'])).result,{});
  } finally {
    await runtime?.dispose();
    await rm(dir,{recursive:true,force:true});
  }
});
