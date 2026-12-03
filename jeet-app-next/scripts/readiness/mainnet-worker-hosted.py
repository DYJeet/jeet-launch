#!/usr/bin/env python3
"""Explicit isolated read-preview acceptance; no Solana or Vercel calls.

Temporarily deploys the authenticated recovery wrapper, then restores the normal
Worker in finally. Only its fixed disposable marker and read quotas are written.
No synthetic trades or launches are inserted into historical index streams.
"""
import concurrent.futures
import datetime
import shutil
import collections
import hashlib
import json
import os
import pathlib
import re
import secrets
import signal
import subprocess
import sys
import time
import tomllib
import urllib.error
import urllib.request

ACCOUNT = '060a9dcc510ac73c02bc9915bd946e36'
WORKER = 'jeet-launch-shared-mainnet-read-preview'
URL = 'https://' + WORKER + '.victorriccardi24.workers.dev'
PROGRAM = '5PeRukdBmgnWVXvpz9cP1kxcQfDd4mF7h1h2xDb7To4Y'
NAMESPACE = '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d:' + PROGRAM
DEVNET = 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG:Fs39Nso7hzYw84u75RzSLTUE9YrD8zgkk1bLfgAiX72D'
DEVNET_STORAGE = 'c62e688aa16242de8265ae4742c3e9a1'
app, cli = map(pathlib.Path, sys.argv[1:3])
private = pathlib.Path.home() / '.config/jeet-launch-mainnet-read-preview'
token_file = private / 'backend-token'
assert token_file.stat().st_mode & 0o777 == 0o600
TOKEN = token_file.read_text().strip()
assert len(TOKEN) == 64
config = app / 'workers/shared-devnet/wrangler.mainnet-read-preview.jsonc'
cfg = json.loads(config.read_text())
assert cfg['name'] == WORKER and cfg['account_id'] == ACCOUNT
assert cfg['vars'] == {'JEET_SHARED_PROFILE': 'mainnet', 'JEET_SHARED_MAINNET_PROGRAM_ID': PROGRAM}
assert cfg['workers_dev'] and not cfg['preview_urls'] and not cfg.get('routes')
report = {'endpoint': URL, 'requests': 0, 'checks': [], 'solanaRequests': 0,
          'vercelChanges': 0, 'syntheticHistoryEventsInserted': 0}


def run_cli(args, label):
    # This isolated restart test must exercise the code just deployed, rather
    # than a prior active object deferred for Cloudflare's default 300 seconds.
    activating = args[0] == 'deploy'
    if activating:
        # Upload only: wrangler deploy followed by REST would activate twice.
        args = ['versions', 'upload', *args[1:]]
    result = subprocess.run(['node', str(cli), *args], cwd=app,
                            env=dict(os.environ, WRANGLER_SEND_METRICS='false'),
                            text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    (private / (label + '.log')).write_text(result.stdout.replace(TOKEN, '[REDACTED]'))
    assert result.returncode == 0, label + ' failed; inspect protected log'
    if activating:
        match = re.search(r'(?:Worker |Current )?Version ID:\s*([a-f0-9-]{36})', result.stdout)
        assert match, 'Missing uploaded Worker version ID'
        # Exactly one activation, pinned to the newly uploaded version.
        # The strategy is write-only in Cloudflare's deployment API.
        auth = tomllib.loads((pathlib.Path.home() / '.config/.wrangler/config/default.toml').read_text())['oauth_token']
        req = urllib.request.Request(
            'https://api.cloudflare.com/client/v4/accounts/' + ACCOUNT + '/workers/scripts/' + WORKER + '/deployments',
            data=json.dumps({'strategy': 'percentage', 'versions': [{'version_id': match[1], 'percentage': 100}],
                             'code_update_strategy': {'mode': 'immediate'}}).encode(),
            headers={'Authorization': 'Bearer ' + auth, 'Content-Type': 'application/json',
                     'User-Agent': 'JeeT-Launch-Backend/1.0'}, method='POST')
        with urllib.request.urlopen(req, timeout=20) as response:
            activation = json.load(response)
        assert activation['success'], 'Immediate activation rejected'
        report.setdefault('activations', []).append({'label': label, 'versionId': match[1],
                                                     'deploymentId': activation['result']['id'], 'mode': 'immediate'})
    return result.stdout


def api(path):
    auth = tomllib.loads((pathlib.Path.home() / '.config/.wrangler/config/default.toml').read_text())['oauth_token']
    req = urllib.request.Request('https://api.cloudflare.com/client/v4/accounts/' + ACCOUNT + path,
                                 headers={'Authorization': 'Bearer ' + auth, 'User-Agent': 'JeeT-Launch-Backend/1.0'})
    with urllib.request.urlopen(req, timeout=20) as response:
        body = json.load(response)
    assert body['success']
    return body['result']


def raw(op, args, auth=True, method='POST', oversized=False):
    # Track logical requests, including concurrent calls, after joining futures below.
    data = b'x' * 131073 if oversized else json.dumps({'op': op, 'args': args}).encode()
    headers = {'Content-Type': 'application/json', 'User-Agent': 'JeeT-Launch-Backend/1.0'}
    if auth:
        headers['Authorization'] = 'Bearer ' + (TOKEN if auth is True else 'invalid-test-credential')
    req = urllib.request.Request(URL + '/v1/index', data=data if method == 'POST' else None,
                                 headers=headers, method=method)
    try:
        response = urllib.request.urlopen(req, timeout=20)
    except urllib.error.HTTPError as error:
        response = error
    with response:
        status, payload = response.status, response.read(262145)
    assert len(payload) <= 262144
    return status, json.loads(payload)['result'] if status == 200 else None


def call(op, args):
    report['requests'] += 1
    status, value = raw(op, args)
    assert status == 200, op + ' returned ' + str(status)
    return value


def check(label):
    report['checks'].append(label)
    print('PASS', label, flush=True)


# A failed/interrupted prior run is evidence, never overwrite its only copy.
archive = private / 'acceptance-archive' / datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')
archive.mkdir(parents=True, mode=0o700)
for previous in ['hosted-acceptance.json', 'recovery-probe-deploy.log', 'normal-worker-restored.log', 'whoami-acceptance.log']:
    if (private / previous).exists():
        shutil.copy2(private / previous, archive / previous)
report['priorEvidenceArchived'] = True
def interrupted(_signum, _frame):
    # A graceful termination must enter finally and must never emit PASS.
    raise InterruptedError('Hosted acceptance interrupted; restoration required')


signal.signal(signal.SIGTERM, interrupted)
probe_attempted = False
try:
    assert ACCOUNT in run_cli(['whoami'], 'whoami-acceptance')
    assert api('')['id'] == ACCOUNT
    initial = api('/workers/scripts')
    devnet_before = next(x for x in initial if x['id'] == 'jeet-launch-shared-devnet')['modified_on']
    namespaces = api('/workers/durable_objects/namespaces')
    space = next(x for x in namespaces if x['script'] == WORKER)
    assert space['use_sqlite'] and space['id'] != DEVNET_STORAGE
    report['namespaceId'] = space['id']
    check('Authenticated account and separate Mainnet SQLite namespace')
    if '--recovery-only' in sys.argv[3:]:
        prior_receipt = json.loads((archive / 'hosted-acceptance.json').read_text())
        assert prior_receipt['endpoint'] == URL and prior_receipt['namespaceId'] == report['namespaceId']
        assert 'Authentication, network/program isolation, bounded operation surface and request bodies' in prior_receipt['checks']
        assert prior_receipt.get('normalWorkerHealthy') is True
        report['reusedChecks'] = prior_receipt['checks']
        report['priorReceiptSha256'] = hashlib.sha256((archive / 'hosted-acceptance.json').read_bytes()).hexdigest()
    else:
        for auth in [False, 'invalid']:
            report['requests'] += 1
            assert raw('checkpoint', [NAMESPACE, 'launch-activations-v1'], auth=auth)[0] == 401
        for operation, args in [('checkpoint', [DEVNET, 'launch-activations-v1']),
                                ('checkpoint', [NAMESPACE.replace(PROGRAM, DEVNET.split(':')[1]), 'launch-activations-v1']),
                                ('exec', ['DROP TABLE launches'])]:
            report['requests'] += 1
            assert raw(operation, args)[0] == 400
        report['requests'] += 2
        assert raw('checkpoint', [NAMESPACE, 'launch-activations-v1'], method='GET')[0] == 404
        assert raw('checkpoint', [], oversized=True)[0] == 413
        check('Authentication, network/program isolation, bounded operation surface and request bodies')
    cursor = call('checkpoint', [NAMESPACE, 'launch-activations-v1'])
    history = call('historySnapshot', [NAMESPACE, PROGRAM + ':curve'])
    assert history['events'] == [], 'Fixture must not contain fabricated historical events'
    report['historyScope'] = 'Empty fixture-program history only; no deployed JeeT Mainnet program acceptance'
    # Wrangler resolves aliases differently for an entry point outside the
    # configured Worker directory. Pin both paths in a separate temporary
    # config while preserving the exact account, name, bindings and migrations.
    probe_config = private / 'recovery-probe-config.json'
    probe_cfg = dict(cfg, main=str(app / 'scripts/readiness/mainnet-worker-recovery-probe.mjs'))
    probe_cfg['alias'] = {'node:sqlite': str(app / 'workers/shared-devnet/src/sqlite-unavailable.ts')}
    probe_config.write_text(json.dumps(probe_cfg))
    probe_attempted = True
    run_cli(['deploy', '--config', str(probe_config)], 'recovery-probe-deploy')
    # A successful upload can precede activation at the request-serving edge.
    # Wait only for this authenticated diagnostic surface, with a fixed bound.
    for attempt in range(12):
        report['requests'] += 1
        status, state = raw('__jeet_probe_state', [])
        if status == 200 and isinstance(state, dict) and 'instance' in state:
            break
        assert status in [400, 503], 'Unexpected recovery probe readiness response: ' + str(status)
        time.sleep(1)
    else:
        raise AssertionError('Recovery probe did not activate within the bounded readiness check')
    # Readiness may overlap a runtime reset. Require consecutive stable reads;
    # never replay a quota mutation to hide an ambiguous response.
    stable_reads = 0
    for attempt in range(12):
        time.sleep(1)
        report['requests'] += 1
        status, stable = raw('__jeet_probe_state', [])
        if status == 200 and isinstance(stable, dict) and 'instance' in stable:
            stable_reads = stable_reads + 1 if stable['instance'] == state['instance'] else 0
            state = stable
            if stable_reads >= 2:
                break
        else:
            assert status == 503, 'Unexpected probe stabilization response: ' + str(status)
            stable_reads = 0
    else:
        raise AssertionError('Probe did not stabilize within the bounded readiness check')
    nonce = secrets.token_hex(32)
    assert call('__jeet_probe_seed', [nonce]) is True
    remaining = 60 - time.time() % 60
    if remaining < 20:
        time.sleep(remaining + 0.2)
    minute = int(time.time() // 60)
    client = hashlib.sha256(('jeet-mainnet-hosted-read-quota:' + nonce).encode()).hexdigest()
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        outcomes = list(pool.map(lambda _: raw('admit', [client, 'read']), range(61)))
    report['requests'] += len(outcomes)
    report['quotaOutcomes'] = {'httpStatusCounts': dict(collections.Counter(status for status, value in outcomes)),
                               'admitted': sum(value is True for status, value in outcomes),
                               'denied': sum(value is False for status, value in outcomes)}
    assert all(status == 200 for status, value in outcomes), 'Quota requests returned non-200 responses; see quotaOutcomes'
    assert report['quotaOutcomes']['admitted'] == 60, 'Unexpected admitted quota count; see quotaOutcomes'
    assert report['quotaOutcomes']['denied'] == 1, 'Unexpected denied quota count; see quotaOutcomes'
    check('61 independent concurrent HTTP requests share a 60-request client allowance')
    before = call('__jeet_probe_state', [])
    assert before['marker'] == nonce and before['globalRead'][0]['count'] >= 60
    report['requests'] += 1
    assert raw('__jeet_probe_abort', [])[0] == 503
    for attempt in range(12):
        report['requests'] += 1
        status, after = raw('__jeet_probe_state', [])
        if status == 200:
            break
        assert status == 503, 'Unexpected restart readiness response: ' + str(status)
        time.sleep(1)
    else:
        raise AssertionError('Object did not recover within the bounded readiness check')
    assert before['instance'] != after['instance'] and after['marker'] == nonce
    assert int(time.time() // 60) == minute, 'Quota window changed during acceptance'
    assert after['globalRead'][0]['window'] == before['globalRead'][0]['window']
    assert after['globalRead'][0]['count'] >= before['globalRead'][0]['count']
    assert call('admit', [client, 'read']) is False
    assert call('checkpoint', [NAMESPACE, 'launch-activations-v1']) == cursor
    assert call('historySnapshot', [NAMESPACE, PROGRAM + ':curve']) == history
    report['restart'] = {'instanceChanged': True, 'markerRecovered': True,
                         'globalReadBefore': before['globalRead'], 'globalReadAfter': after['globalRead'],
                         'clientAllowanceStillExhausted': True, 'databaseBytes': after['databaseBytes']}
    check('Forced object restart retains marker, cursor, empty history, and client/global quotas')
    assert call('__jeet_probe_clear', []) is True
    assert call('__jeet_probe_state', [])['marker'] is None
except (Exception, KeyboardInterrupt) as error:
    report['error'] = type(error).__name__ + ': ' + str(error).replace(TOKEN, '[REDACTED]')[:400]
finally:
    try:
        if probe_attempted:
            run_cli(['deploy', '--config', str(config)], 'normal-worker-restored')
            report['normalWorkerRestored'] = True
            for attempt in range(12):
                report['requests'] += 1
                status, _ = raw('__jeet_probe_state', [])
                if status == 400:
                    break
                assert status in [200, 503], 'Unexpected normal Worker readiness response: ' + str(status)
                time.sleep(1)
            else:
                raise AssertionError('Normal Worker did not activate within the bounded readiness check')
            for op in ['__jeet_probe_seed', '__jeet_probe_state', '__jeet_probe_abort', '__jeet_probe_clear']:
                report['requests'] += 1
                assert raw(op, [secrets.token_hex(32)] if op.endswith('seed') else [])[0] == 400
            assert call('checkpoint', [NAMESPACE, 'launch-activations-v1']) == cursor
            report['normalWorkerHealthy'] = True
            check('Normal Worker restored and all temporary diagnostic operations removed')
        final = api('/workers/scripts')
        assert next(x for x in final if x['id'] == 'jeet-launch-shared-devnet')['modified_on'] == devnet_before
        assert next(x for x in api('/workers/durable_objects/namespaces') if x['script'] == WORKER)['id'] == report['namespaceId']
        check('Devnet Worker unchanged and Mainnet namespace preserved')
    except Exception as error:
        report['restoreError'] = type(error).__name__ + ': ' + str(error).replace(TOKEN, '[REDACTED]')[:400]
    report['status'] = 'FAIL' if 'error' in report or 'restoreError' in report else 'PASS'
    (private / 'hosted-acceptance.json').write_text(json.dumps(report, indent=2) + '\n')
    print('HOSTED_ACCEPTANCE', json.dumps(report), flush=True)
sys.exit(0 if report['status'] == 'PASS' else 1)
