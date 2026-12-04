"""Owner-proof interoperability using disposable encrypted test keys only."""
import contextlib
import copy
import importlib.util
import io
import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('owner_keys', Path(__file__).with_name('chromebook-mainnet-keys.py'))
helper = importlib.util.module_from_spec(spec)
spec.loader.exec_module(helper)
APP = Path(__file__).resolve().parents[2]
COMMIT = 'a' * 40
PASSWORD = 'disposable-test-key-only'


class ProofTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temporary = tempfile.TemporaryDirectory(prefix='jeet-disposable-proof-test-')
        cls.root = Path(cls.temporary.name)
        cls.vault = cls.root / 'vault'
        cls.vault.mkdir(mode=0o700)
        cls.publics = []
        for i in range(4):
            private = helper.openssl('genpkey', '-algorithm', 'ED25519')
            cls.publics.append(helper.public_address(helper.openssl('pkey', '-pubout', '-outform', 'DER', data=private)))
            if i == 0:
                encrypted = helper.openssl('pkcs8', '-topk8', '-v2', 'aes-256-cbc', '-iter', '1000', '-passout', 'pass:' + PASSWORD, data=private)
                cls.key = cls.vault / 'program.pem'
                cls.key.write_bytes(encrypted)
                cls.key.chmod(0o600)
        code = "import {makeCeremony} from './scripts/readiness/mainnet-identities.mjs';console.log(JSON.stringify(makeCeremony('a'.repeat(40),JSON.parse(process.argv[1]))));"
        cls.challenge = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', code, json.dumps(cls.publics)], cwd=APP))
        cls.file = cls.root / 'challenge.json'
        cls.file.write_text(json.dumps(cls.challenge))

    @classmethod
    def tearDownClass(cls):
        cls.temporary.cleanup()

    def test_encrypted_local_openssl_proof_verifies_with_actual_node_ceremony_verifier(self):
        original = helper.openssl
        def fixture_openssl(*args, data=None):
            options = list(args)
            if (args[0] == 'pkey' and '-in' in args) or (args[0] == 'pkeyutl' and '-sign' in args):
                options += ['-passin', 'pass:' + PASSWORD]
            return original(*options, data=data)
        output = io.StringIO()
        encrypted_before = self.key.read_bytes()
        with patch.object(helper, 'VAULT', self.vault), patch.object(helper, 'openssl', fixture_openssl), contextlib.redirect_stdout(output):
            address, signature = helper.sign_challenge('program', self.file, COMMIT)
        self.assertEqual(address, self.publics[0])
        self.assertEqual(self.key.read_bytes(), encrypted_before)
        self.assertNotIn('PRIVATE KEY', output.getvalue())
        self.assertNotIn(PASSWORD, output.getvalue())
        code = "import{verifyRoleSignature}from'./scripts/readiness/mainnet-identities.mjs';import{getBase58Encoder}from'@solana/kit';import{readFileSync}from'node:fs';const r=JSON.parse(readFileSync(0,'utf8'));console.log(verifyRoleSignature(r.address,r.message,getBase58Encoder().encode(r.signature)));"
        result = subprocess.check_output(['node', '--input-type=module', '-e', code], input=json.dumps({'address':address,'message':self.challenge['messages']['program'],'signature':signature}).encode(), cwd=APP)
        self.assertEqual(result.strip(), b'true')

    def test_tampering_wrong_source_expiry_and_wrong_treasury_fail_before_signing(self):
        cases = []
        changed = copy.deepcopy(self.challenge); changed["version"] = True; cases.append(changed)
        changed = copy.deepcopy(self.challenge); changed['messages']['program'] += '\n'; cases.append(changed)
        changed = copy.deepcopy(self.challenge); changed['sourceCommit'] = 'b' * 40; cases.append(changed)
        changed = copy.deepcopy(self.challenge); changed['addresses']['treasury'] = self.publics[1]; cases.append(changed)
        changed = copy.deepcopy(self.challenge); changed['unexpected'] = 'sign something else'; cases.append(changed)
        for value in cases:
            path = self.root / 'invalid.json'; path.write_text(json.dumps(value))
            with patch.object(helper, 'openssl', side_effect=AssertionError('must not access key')):
                with self.assertRaises(ValueError): helper.sign_challenge('program', path, COMMIT)
        with self.assertRaises(ValueError): helper.validate_challenge(self.file, COMMIT, 'program', now=0)
        with self.assertRaises(ValueError): helper.validate_challenge(self.file, COMMIT, 'program', now=10**15)
        duplicate = self.root / 'duplicate.json'; duplicate.write_text('{"version":1,"version":1}')
        with self.assertRaisesRegex(ValueError, 'Duplicate'): helper.validate_challenge(duplicate, COMMIT, 'program')

    def test_signing_rejects_world_readable_key_files(self):
        self.key.chmod(0o644)
        try:
            with patch.object(helper, 'VAULT', self.vault), patch.object(helper, 'openssl', side_effect=AssertionError('must not decrypt')):
                with self.assertRaisesRegex(ValueError, 'owner-only'): helper.sign_challenge('program', self.file, COMMIT)
        finally:
            self.key.chmod(0o600)


if __name__ == '__main__':
    unittest.main()
