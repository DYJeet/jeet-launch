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

## Continued native, hosted and storage verification

The original Codespace was recovered without replacing its dirty checkout. Hosted client allowance, forced object restart, checkpoint/marker/empty-history persistence, client/global quota retention, diagnostic removal and unchanged Devnet resources passed. The normal Worker version is `6d48a5c4-983c-47d5-80fb-e4849315c784`.

The [native Mainnet-profile suite](../artifacts/mainnet-candidate/native-security-fuzz-2026-12-03.json) passed all 20 tests on host Rust 1.99.1 with public fixture identities, offline crates and `/tmp` build output. The new Rust code is test-only. It exercises actual program arithmetic and dispatch; it is not a replacement for SBF, account-substitution or CPI replay acceptance.

Fresh finalized [Mainnet dependency reads](../artifacts/mainnet-candidate/mainnet-dependencies-2026-12-03.json) at slot 477131973 matched the previously replayed Raydium ProgramData payload hash and its expected 0.25% trade fee / 0.15 SOL pool-creation fee. Raydium remains upgradeable. Treasury signer control is unproven; the approved treasury still had no Mainnet account at that snapshot. These reads submit no transactions.

The metadata storage function now accepts Mainnet and enforces public verified IPFS pinning plus HTTPS, with no local-workspace fallback. Thirteen mocked-provider storage/pipeline tests, targeted lint and TypeScript checks passed. Mainnet upload routes remain disabled. No genuine pinning upload was made and no live deployment includes this change yet.

Disk recovery reclaimed 5,313,687,552 bytes and left 5,628,760,064 bytes free on the workspace filesystem. Only four regenerable cache trees moved to `/tmp`; verified byte/mode manifests and retained symlinks preserve reuse. Source, ledger data, program executables and credentials were not removed. Repository status/diff/staged/worktree fingerprints were identical and Git connectivity passed. [Disk receipt](../artifacts/mainnet-candidate/disk-recovery-2026-12-03.json). Cache data in `/tmp` may need regeneration after a Codespace restart; it is not a location for unique evidence, keys or final executable backups.

## Rust dependency mitigation and final identity isolation

The unsuppressed `cargo-audit 0.23.0` scan reports `RUSTSEC-2026-0620` in `curve25519-dalek 4.1.3`. RustSec limits this bug to the x86-64 AVX-512 backend. The checked-in Cargo host configuration forces the documented serial backend; the exact program and dependency compiler fingerprints confirm that setting, and all 20 native tests passed again. The reproducible build rejects ambient `RUSTFLAGS`, `CARGO_ENCODED_RUSTFLAGS` and `CARGO_BUILD_RUSTFLAGS` overrides. The BPF-scoped scan reports zero vulnerabilities. No advisory was ignored, removed or represented as a patched upstream version. [Mitigation receipt](../artifacts/mainnet-candidate/rust-security-mitigation-2026-12-03.json), [upstream advisory](https://rustsec.org/advisories/RUSTSEC-2026-0620.html).

The locked `pin-project-lite` was advanced to the verified non-yanked 0.2.19 release. Maintenance warnings for SDK-transitive `bincode 1.3.3` and `libsecp256k1 0.6.0` remain documented. The `rand 0.7.3` unsoundness warning requires its `log` feature and a reentrant custom logger; the actual feature tree has no `rand` log feature. These retained warnings are not a zero-risk claim or a blanket dependency clearance.

The final ceremony, new-deployment preflight and finalized verifier now reject the separate read-preview fixture address for all final signing roles. The existing read-only Worker/Preview profile still accepts that fixture. Ten identity/profile regressions passed, including fixture substitution into each owner role and refusal before artifact/RPC reads. No existing backend identity or deployed program changed.

## Remaining material risks and dependencies

- Codespace access was recovered. Hosted forced restart, client ceiling and quota persistence passed; normal Worker restoration and unchanged Devnet resources were verified. See [hosted receipt](../artifacts/mainnet-candidate/hosted-recovery-2026-12-03.json). The global ceiling also passed with 240 admissions and one denial across 241 distinct client identities in one minute, without another Worker deployment; see [global quota receipt](../artifacts/mainnet-candidate/hosted-global-quota-2026-12-03.json). Preserve the dirty original checkout and credentials.
- The current program identity is a public test fixture. Four distinct owner-controlled public role addresses and treasury-control proof are needed for the exact final executable and ceremony. Keep all private keys on owner-controlled hardware; use the existing consolidated Chromebook procedure.
- Final owner-identity native/program adversarial and migration replay, two matching executable builds, fresh Raydium dependency byte/config verification, exact loader-message fee pricing and finalized deployment read-back remain required. The Codespace native Rust suite passed 20 Mainnet-profile tests, including 16,000 real Rust pricing/fee transitions and 9,600 malformed entrypoint inputs. These native tests are not final owner-identity SBF execution; retained historical local-validator migration evidence stays separate.
- Genuine Phantom connection/rejection passed previously. Approval, submission, finalized settlement and balance acceptance remain pending a separately authorized bounded Devnet test. Native iPhone acceptance is not established. Limit the first pilot to the verified desktop client.
- Mainnet Production builds remain rejected. An isolated owner-only signing profile is now implemented in source and locally validated with synthetic identities; it is not configured or deployed. Final-identity SBF/browser lifecycle and protected hosted acceptance remain required before any future pilot/public website release. Do not interpret a READY read-preview as a trader-ready release.
- Hosted protected-page validation remains unavailable under the no-share/no-bypass boundary. Hosting credentials configured in Preview do not establish successful frontend-to-backend runtime acceptance.
- An empty undeployed-fixture history cannot establish nonempty JeeT Mainnet history recovery. RPC/archive capacity, metadata creation/pinning, monitoring/alerts and restore procedures require final hosted operational acceptance.
- Upgradeable Raydium and metadata/RPC providers remain external trust dependencies. On-chain closure blocks new creation, buys and migration; it cannot reverse prior transactions or guarantee safe AMM exits. Website rollback alone cannot stop direct program calls.

## Pilot release boundary

Keep release mode 0 (closed) at deployment initialization. Separately approve mode 1 (containment-authority-only pilot), the exact instructions and a gross-debit ceiling, including rent, liquidity and fees. Require finalized reserve/fee/custody reconciliation and operational monitoring before seeking mode 2 public authorization. On a mismatch, stop new exposure and coordinate separately approved on-chain closure; preserve legitimate redemption and earned claims where safe. No deployment quote is final until the owner-identity artifact and exact unsigned message list are priced.

The approved treasury remains `HVx69FZYW1bBkyK3RaVLNhhAPETZK9tA7E3CrHjrJ1wP`; curve fees remain 65 bps platform plus 35 bps creator. No private identities were generated or used by this validation.

## Exact fixture executable replay — December 4, 2026

Two clean builds from source `5fecb819a97ccc9bd89722853732ff3448aefff0` produced the same 278,128-byte Mainnet-profile fixture ELF, SHA-256 `179071216484a1fd58d17cf029dc74809feaa630f0ae20e3174906532db7a83e`. The exact bytes passed the local Agave 2.3.13 replay using captured genuine Mainnet Raydium bytes: 27 positive cases and 49 expected rejections, atomic migration, full initial LP burn, reserve/supply conservation, post-migration swaps, claims, account substitution, replay and failed-CPI rollback. Fresh read-only inputs at slot 477392384 matched the pinned Raydium hash. No public blockchain transactions were submitted. Full receipts are in `artifacts/mainnet-candidate/local-replay-2026-12-04.json` and `sbf-reproduction-2026-12-04.json`.

The first replay startup failed because JavaScript rounded u64::MAX rentEpoch beyond u64 during fixture serialization. The corrected local-only adapter resets rentEpoch bookkeeping to zero while preserving exact lamports, owner and data, and rejects unsafe integer balances. Two targeted regressions passed. The original failure log remains preserved. This does not alter production accounts or program code.

The encrypted owner-local detached proof signer passed three interoperability/security tests against the actual Node ceremony verifier. Owner identities remain deferred. These new fixture results do not establish final owner-identity acceptance, Mainnet deployment or operational frontend readiness.

## Exact SBF containment matrix and current hosting — December 4

Thirty local simulations against the same reproduced ELF passed across genesis-injected release modes 0, 1 and 2. All seven guarded exposure opcodes rejected an outsider in closed/owner-only mode with error 1700. Public mode admitted those malformed instructions to their own rejecting handlers. Redemption opcode 20 and claim opcode 10 reached their own account validation in every mode. Unauthorized reopening failed and control bytes stayed unchanged. This matrix does not claim an owner-authorized mode transition or successful redemption from these deliberately incomplete accounts; signed transitions and successful redemption have separate historical/replay evidence. No owner key or public transaction was used. The harness now waits beyond genesis slot zero, which otherwise produces a misleading local simulation payer error. Logs from failed startup attempts are retained.

Authenticated hosted checkpoint health returned 200 and the removed recovery diagnostic returned 400, without deployment or quota mutations. The new 278,128-byte fixture rent-only quote is 1.414602200 SOL persistent loader rent plus 1.413728440 SOL temporary buffer rent (2.828330640 SOL conservative concurrent funding before fees). These are fixture planning references, not an approval request or exact final owner-identity budget. Transaction fees, chosen capacity, release-control rent and operating/pilot costs remain separate. Reports: `containment-matrix-2026-12-04.json`, `normal-worker-health-2026-12-04.json`, `fixture-rent-2026-12-04.json`.

## Stable identity record, local loader and updated pilot — December 5

Source `3d9c5af00d9d3dc5bb179d89ec918b210ce097b9` fixes a demonstrated release-tooling blocker: LLVM can lower public-key comparisons into instruction immediates, so searching the ELF for three standalone public keys was unreliable. A retained 104-byte `JEETID01` record now binds program, containment authority and approved treasury; the Mainnet dispatcher reads the immutable record for its program check. Build, preflight, loader verification and pilot verification require the same unique record. No fee, treasury, account ABI or opcode changed. The native suite passed 21 tests.

Two clean SBF builds matched at 281,976 bytes, SHA-256 `00791e0a881adc3db5d4ad8ccdad93bbf828623ea183f2f91d062bb123d74b90`. These use disposable synthetic identities and are explicitly excluded from final Mainnet artifact verification. The exact bytes passed actual local-loader deployment: 279 upload messages, full buffer readback, checked authority handoff, finalized deployment, closed control initialization, unauthorized reopening rejection, authorized pilot opening and closure, and client hash/authority checks. The test finalized 285 local transactions and used three local-faucet airdrops; public blockchain transactions were zero. An initial harness run stopped while formatting an expected BigInt rejection; that test-only serializer was corrected.

The same executable passed the captured-Mainnet-Raydium local lifecycle replay: 27 positive checks and 49 expected rejections. A concurrent-validator port conflict affected the first startup only; serialized execution passed. The local HTTPS production build also passed server relay/origin/containment checks and Chromium 153 desktop/mobile emulation with synthetic wallet fixtures, no public RPC, and no hosted deployment. These are not genuine Phantom or protected hosted acceptance. The program remains undeployed on Mainnet.

Read-only deployment quotation now prices the exact unsigned loader messages plus a separate closed-control initialization, checks Mainnet genesis and remaining blockhash lifetime, and separates persistent rent, temporary buffer rent, loader/control fees and per-role conservative gross funding. Targeted quotation, planner and final-verifier tests passed 11/11. No quote is a spending authorization, and a final exact funding request still requires owner-generated public identities, their resulting executable/capacity, current fees, and approved pilot operating costs.

### Owner-local loader signing bridge

Encrypted-PEM signing and wire assembly are now implemented for the reconstructed loader instruction sequence. The tool signs only reviewed batches (at most 16 loader rows), preserves separate program/payer/upgrade/buffer roles, verifies all Ed25519 signatures and exact signer order, and has no RPC sender. The owner-local CLI requires a TTY, owner-only encrypted files, reviewed batch SHA-256 and a typed confirmation; it refuses known cloud execution environments. It does not request or use any owner key in Work or Codespaces. Synthetic interoperability, altered-payload, missing/forged-signature, key-role and CLI regressions passed as part of 14 targeted Node tests; the existing three Python ceremony tests also passed. Real owner signing remains pending, and local process memory/device compromise remains a residual risk.

A code review identified that pricing hundreds of identical upload-fee classes at the compliant RPC pace could exhaust one blockhash lifetime. The quote now cross-checks first/last one-signature zero-priority writes and derives intermediate write fees from the same class, reporting the basis explicitly. Other messages are individually quoted. This uses the documented legacy signature-plus-priority fee model and does not change RPC pacing. Each actual short submission batch still requires fresh exact-message repricing and online lifetime/preflight checks. No sender or unattended deployment has been activated.

## Bounded execution and owner handoff

Owner setup is now requested via `OWNER-FINAL-SETUP.md`. Containment is a dedicated Phantom signer so the authority-only pilot can be signed without exporting a PEM into a browser. Other permanent roles and the temporary buffer remain encrypted on owner hardware. A new loopback-only, origin-validated page verifies canonical off-chain containment/treasury proofs. Synthetic browser testing passed with normal web security; native installed-wallet evidence is still pending.

The new bounded sender reconstructs and verifies public signed loader messages, cumulative gross budget, phase account state, fresh rent/fee/lifetime/balance, signed simulation and finalized status. An exclusive fsynced journal reserves before send; ambiguity stops without retries. Post-phase readback checks upload bytes, checked authority handoff or final loader/ProgramData/ELF. The public approval-template command always emits `authorized:false`. New code passed mock-RPC and local proof tests, not live financial acceptance; prior actual-loader rehearsal is retained. Final owner-identity verification and explicit bounded authorization remain mandatory.
