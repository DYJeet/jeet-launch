# Mainnet internal validation — December 3, 2026

The owner elected not to commission an independent audit. Internal validation is mandatory; an independent review is not. This decision does not establish safety or close unverified engineering gates. No Mainnet deployment, spending, transaction, Production publication or public-write activation is authorized by this record.

## New validation

| Check | Result | Scope |
| --- | --- | --- |
| Exact recovery wrapper, concurrent quotas, forced object abort and restoration | PASS | Local workerd; 60 admissions and one denial from 61 concurrent HTTP requests; marker and SQLite quotas survive abort; restored normal code rejects all diagnostics |
| Single version activation and failed-upload isolation | PASS, 2 tests | Offline Python regression of the exact harness function; staging performs no activation, one scoped REST activation follows a successful upload, failed upload never activates |
| Mixed-trade arithmetic fuzz | PASS, 16,000 transitions | Actual client pricing against a separately calculated marginal-price ledger; reserve telescoping, lifetime 65/35 carry, fee-inclusive budgets, full redemption, malformed inputs and overflow |
| Persistent quota fuzz | PASS, 6,000 admissions attempted | Actual SQLite limiter against a separate ledger; read/write/upload/day scopes, clock rollback, repeated database reopen |
| Existing Mainnet identity/read-preview regressions | PASS, 9 tests | Offline profile, origin/network restrictions, byte/authority verification, owner proofs and deployment preflight |
| Mainnet read-profile application build | PASS | Local production-style build with public fixture identity and patched dependencies; no deployment |
| Hosted restart and client/shared-state retention | PASS | Actual isolated Cloudflare Worker; reused prior authentication/request tests; 82 new HTTP requests; final normal version restored |
| Installed hosted Preview | READY | Existing deployment metadata only; no page/protection access, share link or new deployment |

The economic fuzz runs TypeScript client arithmetic, not Rust instructions. Workerd is local, not proof of hosted recovery. Preserve the existing signed local-validator migration/containment evidence and genuine Devnet receipts; neither proves a final owner-identity Mainnet lifecycle.

The hosted harness archives prior receipts and uses upload-only staging followed by one explicit immediate activation. Readiness reads are bounded; quota mutations are never retried to manufacture a passing count. Graceful SIGTERM and keyboard interruption record failure and enter restoration. SIGKILL, machine loss or a failed restoration still require operator inspection and explicit normal-Worker health verification.

## Dependency findings resolved

Fresh npm audits identified the production `ws` memory-exhaustion advisory and separate development-tool findings in `cross-spawn` and `minimatch`. Updated app `ws` 8.22.0 to 8.23.1, Worker-tooling `ws` 8.21.0 to 8.23.1, `cross-spawn` 7.0.6 to 7.1.2, and the scoped `minimatch` override 11.0.1 to 11.0.8. Existing framework/Solana/Miniflare versions remain pinned. Full app and Worker audits now report zero known advisories; this is an advisory-database result, not proof of exploit absence. Forty-one wallet/RPC/builder regressions and the new local recovery/fuzz tests passed with the patched dependencies.

Advisories: [ws](https://github.com/advisories/GHSA-37g9-w4hg-h9qr), [cross-spawn](https://github.com/advisories/GHSA-ghv9-86vm-4v8m), [minimatch compile time](https://github.com/advisories/GHSA-cf2h-pxjq-68xw), [minimatch escape](https://github.com/advisories/GHSA-c859-jr93-m5j4). Receipts and logs are in [the validation artifact directory](../artifacts/mainnet-candidate/internal-validation-2026-12-03/summary.json).

## Remaining material risks and dependencies

- Codespace access was recovered. Hosted forced restart, client ceiling and quota persistence passed; normal Worker restoration and unchanged Devnet resources were verified. See [hosted receipt](../artifacts/mainnet-candidate/hosted-recovery-2026-12-03.json). The independent 240-request global ceiling check is prepared separately, without another Worker deployment. Preserve the dirty original checkout and credentials.
- The current program identity is a public test fixture. Four distinct owner-controlled public role addresses and treasury-control proof are needed for the exact final executable and ceremony. Keep all private keys on owner-controlled hardware; use the existing consolidated Chromebook procedure.
- Final owner-identity native/program adversarial and migration replay, two matching executable builds, fresh Raydium dependency byte/config verification, exact loader-message fee pricing and finalized deployment read-back remain required. This runtime has Node and Python but no discovered Rust/SBF builder or validator; retained historical program tests are not fresh final-build results.
- Genuine Phantom connection/rejection passed previously. Approval, submission, finalized settlement and balance acceptance remain pending a separately authorized bounded Devnet test. Native iPhone acceptance is not established. Limit the first pilot to the verified desktop client.
- The frontend still deliberately rejects Mainnet Production builds and Mainnet signing. A reviewed operational signing profile and hosted end-to-end acceptance are still required before any future pilot/public website release. Do not interpret a READY read-preview as a trader-ready release.
- Hosted protected-page validation remains unavailable under the no-share/no-bypass boundary. Hosting credentials configured in Preview do not establish successful frontend-to-backend runtime acceptance.
- An empty undeployed-fixture history cannot establish nonempty JeeT Mainnet history recovery. RPC/archive capacity, metadata creation/pinning, monitoring/alerts and restore procedures require final hosted operational acceptance.
- Upgradeable Raydium and metadata/RPC providers remain external trust dependencies. On-chain closure blocks new creation, buys and migration; it cannot reverse prior transactions or guarantee safe AMM exits. Website rollback alone cannot stop direct program calls.

## Pilot release boundary

Keep release mode 0 (closed) at deployment initialization. Separately approve mode 1 (containment-authority-only pilot), the exact instructions and a gross-debit ceiling, including rent, liquidity and fees. Require finalized reserve/fee/custody reconciliation and operational monitoring before seeking mode 2 public authorization. On a mismatch, stop new exposure and coordinate separately approved on-chain closure; preserve legitimate redemption and earned claims where safe. No deployment quote is final until the owner-identity artifact and exact unsigned message list are priced.

The approved treasury remains `HVx69FZYW1bBkyK3RaVLNhhAPETZK9tA7E3CrHjrJ1wP`; curve fees remain 65 bps platform plus 35 bps creator. No private identities were generated or used by this validation.
