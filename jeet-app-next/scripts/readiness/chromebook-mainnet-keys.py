#!/usr/bin/env python3
"""Owner-device-only Ed25519 generation and encrypted backup verification."""

import argparse
import datetime
import json
import re
import tempfile
import time
import os
from pathlib import Path
import resource
import stat
import subprocess

ROLES = ("program", "containmentAuthority", "deploymentPayer", "initialUpgradeAuthority")
GENERATED_ROLES = (*ROLES, "buffer")
VAULT = Path.home() / ".jeet-mainnet-keys"
ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"
ED25519_PUBLIC_HEADER = bytes.fromhex("302a300506032b6570032100")
ENCRYPTED_HEADER = b"-----BEGIN ENCRYPTED PRIVATE KEY-----\n"


def openssl(*args, data=None):
    # Capture all cryptographic output. OpenSSL prompts on the controlling terminal.
    return subprocess.run(
        ["openssl", *args], input=data, stdout=subprocess.PIPE, check=True,
    ).stdout


def public_address(public_der):
    if len(public_der) != len(ED25519_PUBLIC_HEADER) + 32 or not public_der.startswith(ED25519_PUBLIC_HEADER):
        raise ValueError("Expected an Ed25519 public key.")
    return base58(public_der[len(ED25519_PUBLIC_HEADER):])


def base58(raw):
    zeroes = len(raw) - len(raw.lstrip(b"\0"))
    number = int.from_bytes(raw, "big")
    digits = []
    while number:
        number, index = divmod(number, 58)
        digits.append(ALPHABET[index])
    return "1" * zeroes + "".join(reversed(digits))


def generate(role):
    VAULT.mkdir(mode=0o700, exist_ok=True)
    state = VAULT.lstat()
    if not stat.S_ISDIR(state.st_mode) or state.st_uid != os.getuid() or state.st_mode & 0o077:
        raise ValueError("The Chromebook key directory must be owner-only and must not be a symlink.")
    destination = VAULT / (role + ".pem")
    if destination.exists() or destination.is_symlink():
        raise ValueError("That role already has a local file. Verify the existing backup.")
    key = openssl("genpkey", "-algorithm", "ED25519")
    address = public_address(openssl("pkey", "-pubout", "-outform", "DER", data=key))
    encrypted = openssl(
        "pkcs8", "-topk8", "-v2", "aes-256-cbc", "-v2prf", "hmacWithSHA256",
        "-iter", "600000", data=key,
    )
    if not encrypted.startswith(ENCRYPTED_HEADER):
        raise ValueError("Encryption failed. No key file was saved.")
    with destination.open("xb") as output:
        output.write(encrypted)
        output.flush()
        os.fsync(output.fileno())
    return address


def verify(role, directory, expected):
    path = directory / (role + ".pem")
    with path.open("rb") as backup:
        if backup.readline(100) != ENCRYPTED_HEADER:
            raise ValueError("Expected an encrypted key file.")
    address = public_address(openssl("pkey", "-in", str(path), "-pubout", "-outform", "DER"))
    if address != expected:
        raise ValueError("Backup derives a different address. Keep both copies and investigate.")
    return address


TREASURY = "HVx69FZYW1bBkyK3RaVLNhhAPETZK9tA7E3CrHjrJ1wP"
GENESIS = "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d"
ALL_ROLES = (*ROLES, "treasury")


def unique_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("Duplicate challenge field.")
        result[key] = value
    return result


def validate_challenge(path, expected_commit, role, now=None):
    if role not in ROLES or not re.fullmatch(r"[a-f0-9]{40}", expected_commit):
        raise ValueError("Provide an owner role and the full expected source commit.")
    with path.open("rb") as source:
        raw = source.read(32001)
    if len(raw) > 32000:
        raise ValueError("Challenge exceeds its bounded format.")
    challenge = json.loads(raw, object_pairs_hook=unique_object)
    fields = {"version", "sourceCommit", "addresses", "nonce", "issuedAt", "expiresAt", "messages"}
    if not isinstance(challenge, dict) or set(challenge) != fields or type(challenge["version"]) is not int or challenge["version"] != 1:
        raise ValueError("Unknown challenge format.")
    if challenge["sourceCommit"] != expected_commit or not re.fullmatch(r"[a-f0-9]{64}", challenge["nonce"]):
        raise ValueError("Challenge source or nonce differs.")
    addresses, messages = challenge["addresses"], challenge["messages"]
    if not isinstance(addresses, dict) or set(addresses) != set(ALL_ROLES) or not isinstance(messages, dict) or set(messages) != set(ALL_ROLES):
        raise ValueError("Challenge requires the exact five roles.")
    for value in addresses.values():
        if not isinstance(value, str) or not re.fullmatch(r"[1-9A-HJ-NP-Za-km-z]{32,44}", value):
            raise ValueError("Invalid challenge public address.")
        number = 0
        for char in value:
            number = number * 58 + ALPHABET.index(char)
        length = (number.bit_length() + 7) // 8 + len(value) - len(value.lstrip("1"))
        if length != 32:
            raise ValueError("Public addresses must encode 32 bytes.")
    if addresses["treasury"] != TREASURY or len(set(addresses.values())) != 5:
        raise ValueError("Treasury or authority separation differs.")
    for field in ["issuedAt", "expiresAt"]:
        value = challenge[field]
        if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z", value):
            raise ValueError("Challenge timestamps must use canonical UTC milliseconds.")
    issued, expires = [round(datetime.datetime.fromisoformat(challenge[k].replace("Z", "+00:00")).timestamp() * 1000) for k in ["issuedAt", "expiresAt"]]
    current = time.time() * 1000 if now is None else now
    if not issued <= current < expires or expires - issued != 86400000:
        raise ValueError("Challenge is outside its 24-hour validity window.")
    for name in ALL_ROLES:
        text = "\n".join([
            "JeeT Launch Mainnet key-control proof v1",
            "Off-chain address control only. This message authorizes no spending or deployment.",
            "Repository: DYJeet/jeet-launch",
            "Source commit: " + expected_commit,
            "Solana genesis: " + GENESIS,
            "Role: " + name,
            *[key + ": " + addresses[key] for key in ALL_ROLES],
            "Nonce: " + challenge["nonce"],
            "Issued: " + challenge["issuedAt"],
            "Expires: " + challenge["expiresAt"],
        ])
        if messages[name] != text:
            raise ValueError("Displayed proof differs from the exact non-transaction statement.")
    return addresses[role], messages[role]


def sign_challenge(role, challenge, expected_commit):
    address, message = validate_challenge(challenge, expected_commit, role)
    directory = VAULT.lstat()
    key = VAULT / (role + ".pem")
    info = key.lstat()
    if not stat.S_ISDIR(directory.st_mode) or directory.st_uid != os.getuid() or directory.st_mode & 0o077 or not stat.S_ISREG(info.st_mode) or info.st_uid != os.getuid() or info.st_mode & 0o077:
        raise ValueError("Signing requires owner-only local encrypted key files, without symlinks.")
    with key.open("rb") as source:
        if source.readline(100) != ENCRYPTED_HEADER:
            raise ValueError("Expected the encrypted owner-local key file.")
    public = openssl("pkey", "-in", str(key), "-pubout", "-outform", "DER")
    if public_address(public) != address:
        raise ValueError("Local signer differs from the challenge role.")
    print(message, flush=True)
    # These temporary files contain only the public statement, public key and
    # public detached signature. No decrypted private key is exported.
    with tempfile.TemporaryDirectory(prefix="jeet-public-proof-") as temporary:
        root = Path(temporary)
        statement, signature_file, public_file = [root / name for name in ["statement", "signature", "public.der"]]
        statement.write_bytes(message.encode("utf-8"))
        public_file.write_bytes(public)
        signature = openssl("pkeyutl", "-sign", "-rawin", "-inkey", str(key), "-in", str(statement))
        if len(signature) != 64:
            raise ValueError("Unexpected Ed25519 signature size.")
        signature_file.write_bytes(signature)
        openssl("pkeyutl", "-verify", "-pubin", "-keyform", "DER", "-inkey", str(public_file), "-rawin", "-in", str(statement), "-sigfile", str(signature_file))
    return address, base58(signature)


def main():
    if any(os.environ.get(name) for name in ("CODESPACES", "CI", "VERCEL")) or str(Path.cwd()).startswith(("/workspace/", "/workspaces/")):
        raise SystemExit("Owner key operations must run on your local Chromebook, never a cloud workspace.")
    os.umask(0o077)
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="action", required=True)
    commands.add_parser("generate").add_argument("role", choices=GENERATED_ROLES)
    check = commands.add_parser("verify")
    check.add_argument("role", choices=GENERATED_ROLES)
    check.add_argument("backup_directory", type=Path)
    check.add_argument("expected_address")
    proof = commands.add_parser("sign-challenge")
    proof.add_argument("role", choices=ROLES)
    proof.add_argument("challenge", type=Path)
    proof.add_argument("expected_source_commit")
    args = parser.parse_args()
    try:
        with open("/dev/tty", "r", encoding="utf-8"):
            pass
        if args.action == "generate":
            address = generate(args.role)
            print(f"{args.role} encrypted file saved under {VAULT}")
        elif args.action == "verify":
            address = verify(args.role, args.backup_directory, args.expected_address)
            print(f"{args.role} encrypted backup verified")
        else:
            address, signature = sign_challenge(args.role, args.challenge, args.expected_source_commit)
            print("Public detached signature (off-chain proof only):")
            print(json.dumps({args.role: signature}))
        print(f"{args.role} public address: {address}")
    except (OSError, ValueError, TypeError, subprocess.CalledProcessError) as error:
        parser.exit(1, f"Operation stopped: {error}\n")


if __name__ == "__main__":
    main()
