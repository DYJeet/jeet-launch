# JeeT Launch: one Chromebook owner procedure

This is the consolidated owner handoff. **Do setup A now.** It costs zero SOL and authorizes no transaction. B–D are the subsequent steps in this same procedure after the final public addresses and candidate are fixed. Never send a recovery phrase, private key, encrypted key file, passphrase, full-screen wallet screenshot, or Linux-container backup to the project, chat or cloud storage.

## A. Create and back up the owner identities

Use your own Chromebook, Chrome and the local **Terminal → penguin** Linux environment. Codespaces and the Work terminal are remote machines and must not generate these keys. Existing owner-generated keys must be preserved; if you already made any role, send its public address before generating a replacement.

### 1. Get the public tool kit

Download the reviewed `owner-tools.tar.gz` and its separately reported SHA-256 from this branch's `jeet-app-next/artifacts/owner-kit/`. Put it in **Linux files**, not Google Drive. Verify `sha256sum owner-tools.tar.gz` against the digest reported with the kit, extract into a new folder, and run `sha256sum -c SHA256SUMS` there. The kit contains source-derived public tools, no wallet or secrets. The signed SDK is already bundled: **no app checkout, npm install, Rust or Solana build is required on your Chromebook.**

You need Python 3, OpenSSL and Node.js 24. Check `python3 --version`, `openssl version`, and `node --version`. If Python/OpenSSL are missing, install Debian's `python3 openssl` packages locally. Get Node 24 only from [the official Node download page](https://nodejs.org/en/download), selecting Linux and the architecture shown by `uname -m` (`x86_64` → x64, `aarch64` → arm64), and follow its installation/checksum instructions. Do not paste a passphrase into an installation command. None of this requires paid services.

### 2. Create the Phantom containment/pilot identity

Use a **separate local Chrome profile**, install Phantom only through [phantom.com/download](https://phantom.com/download), and create a new recovery-phrase wallet through Phantom's own setup. Keep the original Chrome profile and existing wallets intact. Official instructions: [create a new Phantom wallet](https://help.phantom.com/articles/how-to-create-a-new-wallet-8071074929043).

Name the new wallet **JeeT Mainnet Containment**. Record its **Solana public address** as `containmentAuthority`. This wallet will sign the authority-only controlled pilot and emergency closure. Its private material stays inside your Phantom installation. Back up the new recovery phrase through the wallet's owner-only local process and store the recovery record securely offline, separate from the Chromebook; do not photograph, screen-share, synchronize, or send it anywhere. A paper recovery record is physically protected, not encrypted. Phantom's installed vault is encrypted; the four PEM backups below are separately encrypted. Do not reset or reimport the existing treasury wallet.

A different account derived from the treasury's same recovery phrase does not provide independent recovery-secret separation. The separate new wallet/profile avoids that shared-root exposure, but it remains a software signer: a compromised Chromebook can still compromise funds and authority. The containment signer can authorize public mode on-chain; guard it accordingly.

### 3. Generate the three other permanent roles and temporary upload signer

Turn off Wi-Fi/hotspot and close remote sessions. In the extracted kit's **local Terminal**, run:

```bash
python3 chromebook-mainnet-keys.py generate program
python3 chromebook-mainnet-keys.py generate deploymentPayer
python3 chromebook-mainnet-keys.py generate initialUpgradeAuthority
python3 chromebook-mainnet-keys.py generate buffer
```

Choose a distinct strong passphrase at each local prompt. Keep passphrases separate from backups. The helper creates encrypted PEM files in `~/.jeet-mainnet-keys/`, refuses overwrites, and prints public addresses only. `buffer` is a disposable upload-account signer, **not a fifth permanent authority**. It must still be owner-controlled and distinct from every permanent role and the treasury. Keep it until finalized deployment/recovery is verified; do not discard it during an interrupted upload.

| Public label | Purpose / custody |
| --- | --- |
| `program` | New Mainnet program identity; encrypted local file, offline backup. |
| `containmentAuthority` | Dedicated Phantom wallet; owner-only pilot and emergency release mode. |
| `deploymentPayer` | Separate encrypted signer; receives only separately approved deployment funding. |
| `initialUpgradeAuthority` | Separate encrypted signer; keep its backups/passphrase apart from the payer. |
| `buffer` | Temporary encrypted upload signer; no standing program upgrade permission. |
| Treasury (fixed) | `HVx69FZYW1bBkyK3RaVLNhhAPETZK9tA7E3CrHjrJ1wP`; existing custody unchanged. |

### 4. Verify encrypted offline backups

Use two owner-controlled removable drives. Share the removable folder with Linux through ChromeOS Files; do not use a cloud-synced folder. Replace `YOUR_DRIVE_NAME`, and use a new backup folder name if it exists:

```bash
drive='/mnt/chromeos/removable/YOUR_DRIVE_NAME'
backup="$drive/JeeT-Mainnet-Backup"
mkdir -- "$backup"
cp -- ~/.jeet-mainnet-keys/{program,deploymentPayer,initialUpgradeAuthority,buffer}.pem "$backup/"
python3 chromebook-mainnet-keys.py verify program "$backup" PROGRAM_PUBLIC_ADDRESS
python3 chromebook-mainnet-keys.py verify deploymentPayer "$backup" PAYER_PUBLIC_ADDRESS
python3 chromebook-mainnet-keys.py verify initialUpgradeAuthority "$backup" UPGRADE_PUBLIC_ADDRESS
python3 chromebook-mainnet-keys.py verify buffer "$backup" BUFFER_PUBLIC_ADDRESS
```

Repeat for the second drive. Each verification must match the address printed at generation. Eject and store the drives separately from each other and from their passphrases. Keep Linux key directories out of Git, remote sessions, Drive and cloud/container backups. Keep the containment recovery record independently protected. No generated key is to be imported into a server, Work or Codespaces.

### 5. Return only this public information

```text
program: <public address>
containmentAuthority: <dedicated Phantom Solana public address>
deploymentPayer: <public address>
initialUpgradeAuthority: <public address>
buffer: <temporary public address>
Devnet Phantom wallet: <existing acceptance wallet public address>
Backups: both encrypted PEM copies verified; containment recovery secured
Treasury: I can / cannot sign an off-chain message with the existing approved address
```

**Do not fund anything or approve a transaction yet.** Public addresses identify accounts; they do not prove key control. After these inputs, the engineer builds the final owner-identity executable twice, repeats only affected final-identity checks, refreshes dependency/account reads and quotes exact funding. The synthetic 2.869562360 SOL reference is not the owner's final cost or funding instruction.

## B. Prove control without a blockchain transaction

After the final source commit is fixed, receive a public `challenge.json` containing that full commit and the five permanent role addresses (including the existing treasury). Independently compare every address, source commit, purpose and 24-hour expiry. A proof authorizes **no spending, deployment or trading**.

Offline in the kit folder, sign the three encrypted-key roles:

```bash
python3 chromebook-mainnet-keys.py sign-challenge program ~/challenge.json FULL_SOURCE_COMMIT
python3 chromebook-mainnet-keys.py sign-challenge deploymentPayer ~/challenge.json FULL_SOURCE_COMMIT
python3 chromebook-mainnet-keys.py sign-challenge initialUpgradeAuthority ~/challenge.json FULL_SOURCE_COMMIT
```

For the Phantom containment wallet and existing treasury, start the bundled **owner-local** page:

```bash
node owner-wallet-proof.mjs ~/challenge.json FULL_SOURCE_COMMIT ~/jeet-public-proofs
```

Open the printed `http://localhost:8787` in Chrome. This loopback page stays on your Chromebook; do not tunnel/share it. In the containment Chrome profile, choose `Containment authority`, connect Phantom, compare the displayed public address and exact text, then sign **the off-chain message**. It saves only a public detached proof. Open the same local page in the existing treasury's Chrome profile, choose `Existing approved treasury`, and prove that exact wallet similarly. Do not import or relocate the treasury key. A watch-only address cannot prove control. If the existing trusted treasury signer cannot sign this message format, report that limitation; do not change beneficiary or export its key.

Return only the three public signature JSON outputs and `containmentAuthority-proof.json` / `treasury-proof.json` contents. They contain detached signatures, no key material. These statements are not transactions. Stop the server with Ctrl+C. Real installed-Phantom control proof remains unverified until the owner completes this step.

## C. Complete genuine Phantom settlement on Devnet

Use the existing acceptance wallet in the original Chromebook Chrome profile. Connection and rejection already passed and do not need repetition. The proposed next acceptance is one buy of **2,400 JEETTEST**, mint `7NwQ6njcXzujG8CTpzqoeyBDAXYjuAMNQUi9bibE4tfM`, using the preserved private Codespace preview on port 3019. Do not sign from the read-only public website.

After receiving your public Devnet address, the engineer must refresh account existence, curve state, exact buy consideration/65–35 fees, account rent, transaction fee, balance requirement and maximum gross debit; simulate the exact unsigned message; and present **one bounded Devnet approval request**. No old quote is valid authorization. Only after that separate approval may the private acceptance runtime permit the exact owner-signed transaction. Verify Phantom's Devnet network and contents, approve once, then verify finalized signature, SOL/token balances and UI recovery. No extra sell, claim, creation or migration is included. Native iPhone Phantom remains unverified and is outside initial desktop-only pilot support.

## D. Deployment, pilot and public release decisions

The final deployment request will identify the exact source/ELF SHA-256, program and authorities, treasury, capacity, persistent Program/ProgramData rent, temporary refundable upload-buffer funding, closed-control rent, transaction fees, each paying wallet, and a cumulative gross debit ceiling. It will also state failure recovery, upgrade/containment risks and rollback limits. Funding, deployment, closed-control initialization, controlled pilot spending and eventual public trading each require the applicable explicit approval; this guide supplies none.

Prepared owner-local signing/broadcast tooling reconstructs loader messages, keeps private keys local, enforces the cumulative approved budget and expiry, uses signed simulation, fsyncs an exclusive journal before each send, verifies finalized fees/accounts/ELF and stops after uncertain outcomes. It never automatically resends or closes a buffer. Preserve the journal and keys on interruption. Before/after handoff recovery needs the correct current authority and separate approval. Quote/sign in short single-phase batches because blockhashes expire; do not submit an old signed packet. The optional `owner-broadcast-deployment.mjs` command is for a separately authorized operation only, not setup A–C.

Protected hosted end-to-end acceptance also remains required. The existing Preview is READY but protected; no share link, bypass or new deployment is authorized by this setup. Use an explicitly authorized protected test path when available. The hosted backend's already-passed persistence/restart/quota tests remain preserved. Final program-bound Mainnet storage must be isolated from the existing fixture and all Devnet storage.

No independent audit is required. Internal checks reduce risk but do not guarantee security. Upgradeable Raydium/provider dependencies, software-key compromise, zero-priority landing reliability, free-tier capacity and unverified native mobile signing remain residual risks. An exposure-limited owner pilot must precede unrestricted public trading.
