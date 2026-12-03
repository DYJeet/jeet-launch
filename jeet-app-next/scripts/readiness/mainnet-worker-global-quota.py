#!/usr/bin/env python3
"""Isolated hosted global read ceiling. No deploy, RPC, wallet or chain writes.

Uses 241 fresh client keys in a fresh minute so the per-client allowance cannot
explain a denial. Mutations are never retried. A concurrent legitimate reader
or window rollover fails acceptance rather than manufacturing a passing count.
"""
import collections
import concurrent.futures
import datetime
import hashlib
import json
import pathlib
import secrets
import time
import urllib.error
import urllib.request

URL = 'https://jeet-launch-shared-mainnet-read-preview.victorriccardi24.workers.dev'
private = pathlib.Path.home() / '.config/jeet-launch-mainnet-read-preview'
token_file = private / 'backend-token'
assert token_file.stat().st_mode & 0o777 == 0o600
TOKEN = token_file.read_text().strip()
assert len(TOKEN) == 64
prior = json.loads((private / 'hosted-acceptance.json').read_text())
assert prior['endpoint'] == URL and prior['status'] == 'PASS' and prior['normalWorkerHealthy'] is True
report = {'endpoint': URL, 'solanaRequests': 0, 'deployments': 0, 'requests': 241,
          'distinctClients': 241, 'mutationRetries': 0}
receipt = private / 'global-quota-acceptance.json'
if receipt.exists():
    archive = private / 'acceptance-archive'
    archive.mkdir(mode=0o700, exist_ok=True)
    stamp = datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')
    (archive / ('global-quota-' + stamp + '.json')).write_bytes(receipt.read_bytes())


def admit(client):
    request = urllib.request.Request(URL + '/v1/index',
        data=json.dumps({'op': 'admit', 'args': [client, 'read']}).encode(),
        headers={'Authorization': 'Bearer ' + TOKEN, 'Content-Type': 'application/json',
                 'User-Agent': 'JeeT-Launch-Backend/1.0'})
    try:
        response = urllib.request.urlopen(request, timeout=15)
    except urllib.error.HTTPError as error:
        response = error
    with response:
        status, body = response.status, response.read(4097)
    assert len(body) <= 4096
    return status, json.loads(body).get('result') if status == 200 else None


try:
    # Wait at most one minute without blocking the orchestration terminal.
    while time.time() % 60 > 2:
        time.sleep(0.5)
    minute = int(time.time() // 60)
    nonce = secrets.token_hex(32)
    clients = [hashlib.sha256((nonce + ':' + str(i)).encode()).hexdigest() for i in range(241)]
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        outcomes = list(pool.map(admit, clients))
    report.update({'window': minute * 60000,
                   'sameWindow': int(time.time() // 60) == minute,
                   'httpStatusCounts': dict(collections.Counter(x[0] for x in outcomes)),
                   'admitted': sum(value is True for status, value in outcomes),
                   'denied': sum(value is False for status, value in outcomes)})
    assert report['sameWindow'], 'Window changed during acceptance'
    assert all(status == 200 for status, value in outcomes), 'Non-200 quota response'
    assert report['admitted'] == 240 and report['denied'] == 1, 'Unexpected shared global ceiling'
    report['status'] = 'PASS'
except Exception as error:
    report['status'] = 'FAIL'
    report['error'] = (type(error).__name__ + ': ' + str(error)).replace(TOKEN, '[REDACTED]')[:400]
finally:
    receipt.write_text(json.dumps(report, indent=2) + '\n')
    print('GLOBAL_QUOTA_ACCEPTANCE ' + json.dumps(report), flush=True)
raise SystemExit(0 if report['status'] == 'PASS' else 1)
