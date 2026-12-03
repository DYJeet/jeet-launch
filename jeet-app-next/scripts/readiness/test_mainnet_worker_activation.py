"""Offline regression of the exact harness activation function; no credentials/network."""
import ast
import io
import json
import pathlib
import re
import subprocess
import tempfile
import tomllib
import unittest
import urllib.request
from unittest.mock import patch

SOURCE = pathlib.Path(__file__).with_name('mainnet-worker-hosted.py')
VERSION = '12345678-1234-1234-1234-123456789abc'

class ActivationTests(unittest.TestCase):
    def invoke(self, returncode=0):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        root = pathlib.Path(self.temp.name)
        auth = root / '.config/.wrangler/config/default.toml'
        auth.parent.mkdir(parents=True)
        auth.write_text('oauth_token="offline-test-only"')
        self.commands, self.requests = [], []
        def runner(command, **kwargs):
            self.commands.append(command)
            return subprocess.CompletedProcess(command, returncode, 'Worker Version ID: '+VERSION)
        def opener(request, **kwargs):
            self.requests.append(request)
            return io.BytesIO(json.dumps({'success':True,'result':{'id':'test-deployment'}}).encode())
        module = ast.parse(SOURCE.read_text())
        function = next(n for n in module.body if isinstance(n, ast.FunctionDef) and n.name == 'run_cli')
        self.report = {}
        namespace = dict(subprocess=subprocess,os=__import__('os'),pathlib=pathlib,re=re,tomllib=tomllib,
            urllib=__import__('urllib'),json=json,cli=pathlib.Path('wrangler.js'),app=root,private=root,
            TOKEN='not-a-real-backend-token',ACCOUNT='test-account',WORKER='isolated-test-worker',report=self.report)
        exec(compile(ast.Module(body=[function],type_ignores=[]),str(SOURCE),'exec'),namespace)
        with patch.object(subprocess,'run',runner),patch.object(urllib.request,'urlopen',opener),patch.object(pathlib.Path,'home',return_value=root):
            namespace['run_cli'](['deploy','--config','isolated.json'],'recovery-probe-deploy')

    def test_stages_once_and_activates_only_the_uploaded_version(self):
        self.invoke()
        self.assertEqual(self.commands,[['node','wrangler.js','versions','upload','--config','isolated.json']])
        self.assertEqual(len(self.requests),1)
        request = self.requests[0]
        self.assertEqual(request.full_url,'https://api.cloudflare.com/client/v4/accounts/test-account/workers/scripts/isolated-test-worker/deployments')
        self.assertEqual(json.loads(request.data),{'strategy':'percentage','versions':[{'version_id':VERSION,'percentage':100}],'code_update_strategy':{'mode':'immediate'}})
        self.assertEqual(self.report['activations'][0]['versionId'],VERSION)

    def test_failed_upload_never_activates(self):
        with self.assertRaisesRegex(AssertionError,'failed'):
            self.invoke(returncode=1)
        self.assertEqual(self.requests,[])
        self.assertNotIn('activations',self.report)

if __name__ == '__main__':
    unittest.main()
