# JeeT Launch Mainnet release gate

## Current execution evidence — December 5, 2026

The owner has requested consolidated key setup; public owner roles remain pending. No Mainnet deployment, public-chain transaction, SOL spending, public-write activation or hosting deployment was performed. The approved treasury and 65/35 curve split remain unchanged. `c1d04cb613e9fa2c9526b19ae422915200d0596c` records the verified executable/lifecycle milestone; subsequent signing-tool changes are tracked by this file's Git commit.

| Requirement | Current result | Evidence / remaining gate |
| --- | --- | --- |
| Reproducible Mainnet-profile ELF | PASS for synthetic identities | Two clean builds from `3d9c5af00d9d3dc5bb179d89ec918b210ce097b9`, 281,976 bytes, SHA-256 `00791e0a881adc3db5d4ad8ccdad93bbf828623ea183f2f91d062bb123d74b90`; unique `JEETID01` binds program, containment and treasury. This fixture is banned from final promotion. |
| Loader and authority integration | PASS locally | 285 finalized local transactions, 279 writes, whole-buffer readback, checked handoff, exact deployed hash/upgrade authority, closed initialization and signed pilot/closure transitions. No public chain used. |
| Custody, migration, economic lifecycle | PASS on exact fixture locally | 27 positive / 49 expected-negative checks using captured genuine Mainnet Raydium SBF; atomic migration, LP burn, claims, conservation, post-migration swaps and rollback. Final owner-identity replay is still required. |
| On-chain containment | PASS on exact fixture locally | 30 SBF simulations across modes 0/1/2 plus actual signed local control transitions. Claim/sell handler reachability is distinct from successful redemption, which has separate lifecycle evidence. |
| Updated application | PASS on local HTTPS | Production Next build, signed-wire/origin/closure checks, real local SQLite, Chromium desktop/mobile emulation with synthetic Wallet Standard reader. Not hosted or genuine Phantom signing. |
| Durable hosted backend | Prior PASS retained | Authentication/isolation plus December 3 forced restart, persistence, 60-client limit and 240-global limit. Normal Worker restored; December 4 authenticated health passed. No Worker change requires a repeat. |
| Owner-local loader signing/broadcast preparation | PASS with synthetic keys and mock RPC | Exact-message reconstruction, review-hash binding, separated signers, signature/wire assembly and hosted-key-use rejection. No owner key used; no sender enabled. |
| Fee and rent quotation | PASS as synthetic planning reference | Mainnet read-only quote saved separately; 2.869562360 SOL conservative combined reference, including temporary buffer and closed control, excludes pilot/operating costs. Not final funding request. |
| Final owner executable and authority provenance | PENDING owner public roles/proofs | Owner-local setup remains deferred; no cloud synthetic key may become a production identity. Final build, replay and refreshed exact funding must follow those roles. |
| Genuine installed Phantom | PARTIAL | Connection/rejection owner-confirmed PASS. Approval/submission/finalized settlement/balances require public Devnet wallet and a separately authorized bounded test. |
| Protected hosted acceptance | BLOCKED | Existing protected Preview is preserved. No share links, protection bypasses or new deployments were attempted. An authorized protected test path is needed to test the actual current candidate there. |
| Mainnet deployment and public trading | NO-GO | Final-identity gates, real wallet/hosted acceptance, fresh dependency/cost verification and separate bounded deployment/pilot/public-release approvals remain required. |

Receipts: `artifacts/mainnet-candidate/{sbf-reproduction,local-deployment,local-replay,containment-matrix,private-pilot-integration,fixture-message-quote}-2026-12-05.json`. Internal review is not an independent audit or a security guarantee. External upgradeable Raydium/provider risk, owner-device/key compromise, single containment authority, zero-priority transaction landing, limited free-tier capacity and absent native iPhone acceptance remain material limitations. Closing JeeT cannot undo settlements or pause external AMM trading. Do not launch unrestricted trading on these results alone.


**Owner amendment — December 3, 2026:** An external or independent audit is not a mandatory completion milestone. Required internal validation remains incomplete until the final owner-identity executable, custody/migration/containment regressions, dependency checks, hosted recovery and genuine signing acceptance have supporting evidence. Internal review is not an independent audit or a security guarantee. Start with separately authorized, exposure-limited, authority-only Mainnet acceptance before any public release. See [current validation](MAINNET-INTERNAL-VALIDATION.md).

**Decision on November 19, 2026: NO-GO for Mainnet deployment, public creation, and trading.** Baseline `daec334`, branch `repair/functional-devnet-beta`. Approved curve fees remain 65 bps platform and 35 bps creator. Approved treasury remains `HVx69FZYW1bBkyK3RaVLNhhAPETZK9tA7E3CrHjrJ1wP`. This review used local tests, project artifacts, source inspection, and read-only RPC queries.

| Priority | Release requirement | Result and evidence |
| --- | --- | --- |
| CRITICAL | Deployable program and network-pinned wallet | PARTIAL. A dedicated, mutually exclusive Mainnet build profile now enables the reviewed V5 surface and rejects legacy entrypoints. The [latest fixture ELF](../artifacts/mainnet-candidate/sbf-reproduction-2026-12-04.json) reproduced twice. Final owner-controlled public identities and the resulting production ELF are still pending. The build now requires a clean checkout and emits a manifest binding both compiled identities and the matched artifact bytes to the source commit. The client now has an explicit Mainnet read profile with a compiled dedicated program, matching server-side identity, exact HTTPS Preview origin and Mainnet genesis. Its public write and signing paths remain closed. Mainnet Vercel Production builds are rejected. |
| CRITICAL | Custody, fees and mint authority | DEVNET EVIDENCE. V5 loads canonical custody, token vault, curve, and fee accounts. Activation requires confirmed immutable metadata and checks revoked mint/freeze authorities. The fee claim binds the recipient signer to the recorded beneficiary and debits only accrued, unclaimed lamports. The verified Devnet buy, sell and creator claim reconciled. Replay, reused identities, reserve/rent conservation, and legacy instruction exposure still require review against the actual Mainnet profile. Treasury signer control remains unverified. |
| CRITICAL | Graduation and safe failure | PARTIAL. Mainnet candidate and offline builders pin the Mainnet CPMM program, fee recipient and index-zero config. Exact Raydium bytecode and genesis accounts were captured read-only. [Exact reproduced-binary local replay](../artifacts/mainnet-candidate/local-replay-2026-12-04.json) against those bytes passed 27 positive checks and 49 expected failures on Agave 2.3.13. It covered atomic migration, concurrent replay rejection, reserve conservation, initial LP burn, post-migration swaps and creator claim. The fixture did not sign for the production treasury. Recheck the dependency hash and repeat the migration acceptance against the final owner-identity build before release. |
| CRITICAL | Internal security validation and containment | PARTIAL. Required internal review must cover final source and executable, fund-moving opcodes and any reachable legacy paths, writable account aliases and PDA signers, mint and fee authorities, and the external CPI/LP checks. UI and RPC restrictions stop JeeT traffic only. The candidate has a canonical, initially closed release-control account. Its compiled authority can allow an authority-only pilot, enable public access, or close new exposure. The pause blocks new creation, buys and migration at the program, while allowing sells and earned claims. Native tests and [local signed control transitions](../artifacts/mainnet-candidate/fixture/local-containment.json) passed. Canonical containment accounts are now assembled by the Mainnet creation, metadata, activation and buy builders. Local wire tests keep each staged message within 1,232 bytes. Sells retain their existing account ABI. Final owner identities and live acceptance remain pending. The final owner-identity executable and operator ceremony still require internal verification. No external audit is planned; residual risks must be disclosed before pilot approval. |
| REQUIRED | Installed wallet and signed transaction | PARTIAL. Chromebook Phantom connection and rejection are owner-confirmed. The separate 2,400-JEETTEST Devnet buy still needs the owner's public Devnet address, refreshed unsigned simulation and balance quote, and separate approval for a capped buy. See [Phantom acceptance](DEVNET-PHANTOM-UAT.md). A Mainnet genesis mismatch now fails the local wallet check using the full genesis hash. Existing signing checks cover message substitution, wallet changes, expiry, and ambiguous-send reconciliation. |
| REQUIRED | Network services and index | PARTIAL. The isolated Mainnet read-preview Worker and server-only Preview credentials are provisioned. Account and Workers Free eligibility were confirmed before provisioning; subscription API scope limits no longer block that completed work. Hosted authentication, SQLite isolation, network isolation and request validation passed in the earlier session. The Codespace was recovered. Hosted object restart, client allowance and quota retention passed on December 3; the normal Worker was restored. The global ceiling also passed: 240 admissions and one denial across 241 distinct clients in one minute, with no extra deployment. The existing protected deployment `dpl_CfW1Z5UkRVZ84wHd99UzJDDqsFzu` was reconfirmed READY on December 3. Protected frontend HTTP/browser acceptance remains blocked by the no-share/no-bypass boundary. Preserve prior local HTTPS/browser and durable-index evidence. Do not provision duplicate resources or claim empty fixture history proves genuine Mainnet history recovery. |
| REQUIRED | Authority, costs, and operations | PARTIAL. A time-limited off-chain ceremony verifies control of the program signer, containment authority, deployment payer, initial upgrade authority, and approved treasury. Finalized preflight also checks account availability, compiled identities, artifact provenance, and pinned dependency bytes and terms. Owner proofs, the reviewed Mainnet ELF, exact message fee plan, and post-deployment read-back remain pending. |
| OPTIONAL | Visual refinement, native mobile acceptance, archival history, and broader discovery | Defer for the first desktop-only controlled release. Keep explicit history-gap and supported-client labels. |

## Read-only tooling and observed costs

Run from `jeet-app-next` with Node 24. The tool uses finalized Mainnet RPC reads and accepts a server-only `JEET_MAINNET_READ_RPC` override. Prompts, wallet keys, and transaction submissions are outside this tool.

```sh
node scripts/readiness/mainnet-readonly.mjs dependencies
node scripts/readiness/mainnet-readonly.mjs quote 277624 277624
node scripts/readiness/mainnet-readonly.mjs verify REVIEWED_ELF_PATH REVIEWED_SHA256 MAINNET_PROGRAM_ID UPGRADE_AUTHORITY
node scripts/readiness/mainnet-readonly.mjs verify-control MAINNET_PROGRAM_ID 0
```

Both verification commands are for read-back **after a separately approved deployment**. It derives the canonical loader PDA, checks the finalized Program owner and executable flag, pins the ProgramData authority, and compares the executable SHA-256 and padding. It rejects the known local and Devnet artifacts. A hash match verifies the deployed bytes against the reviewed bytes.

The historical **277,624-byte** quote below is retained as a budget reference, not a current funding request. The December 4 reproduced fixture is **278,128 bytes**, SHA-256 `179071216484a1fd58d17cf029dc74809feaa630f0ae20e3174906532db7a83e`; two builds matched and the exact bytes passed 27 positive and 49 expected-negative local migration checks. Capacity equals file length for this example. The final estimate requires the reviewed Mainnet ELF, selected capacity, deployment signer count, exact loader message sequence, and updated RPC fees.

| Mainnet read-only quote | Observed SOL |
| --- | ---: |
| Loader Program and ProgramData rent combined | 1.412041880 |
| Temporary buffer rent | 1.411168120 |
| Conservative up-front funding for these accounts before fees | 2.823210000 |
| One-time release-control rent | 0.000701040 |
| New launch account rent before metadata CPI and network fees | 0.014605000 |
| First buyer if both ATA and buyer receipt need funding | 0.002550160 |
| Raydium CPMM index-0 pool creation fee before migration rent and network fees | 0.150000000 |

Mainnet CPMM index 0 reported a 2,500-per-million trade fee (0.25%) and enabled pool creation. The CPI passed the local replay against the captured executable. A fresh finalized dependency read at slot `471429415` matched those Raydium bytes and confirmed the expected pool terms. Final-identity replay and live Mainnet integration remain pending. The finalized ProgramData payload SHA-256, including capacity padding, was `c383e1c5b1f578f3d1bf42f12360fca67225b9adda0f3b6c293ad0d6b966818d`. Raydium retains an upgrade authority, so recheck immediately before deploying the candidate and monitor for changes. The approved treasury had no account at the observed Mainnet slot. An account lookup cannot prove key control.

## Verification continued with synthetic identities

The owner deferred key setup until deployment preparation. All tests in this section use disposable public identities and local infrastructure. The program source and the reproducible fixture ELF are unchanged.

- Five Mainnet profile regressions verify network/program separation, origin enforcement, permanent read-only gates in this candidate, isolated archive selection, and canonical control accounts in staged creation/metadata/activation/buy messages.
- The 45 targeted tests run after the network-profile changes passed, covering history, pricing, RPC failure handling and wallet submission/reconciliation safeguards. Twenty additional builder regressions passed for the custody, metadata, activation and trade changes. Mainnet Raydium scoped swap attribution passed with the new network profile.
- A Production-style Next build using the isolated Mainnet Preview profile passed. A separate build with the existing Devnet Production profile also passed. Local HTTPS application acceptance passed for environment reads, bounded RPC reads, write denial, foreign-origin rejection and disabled creation pages. The alternate Chromium 153.0.8010.0 headless shell passed the desktop and mobile browser run without changing the application dependencies.
- Mainnet reads require the authenticated shared backend. An unavailable backend has no ephemeral SQLite or process-local rate-limit fallback. A Mainnet archive has a separate server-only setting and must pass the configured Mainnet genesis check before transaction or signature recovery.
- The launch reader requires the configured AMM in graduation terms and the approved treasury beneficiary on both public networks. The dedicated-identity policy also rejects the actual local program address after correcting its prior misspelling.

This is internal security validation. Final source/executable internal validation, live private hosting recovery and owner-signed acceptance remain release gates. Independent review is not required under the December 3 owner amendment.

## Transaction builder validation

The curve and AMM builders now recalculate the quote against the supplied snapshot immediately before returning instructions. They reject changed fees, direction, setup funding, reserve snapshots and amounts, and enforce the existing 0–10% slippage limits. The curve builder also checks current opening limits, wallet holdings and redemption backing. This protects exported builder callers in addition to the existing review-form checks. Thirty-nine targeted safeguard and builder regressions passed, including mutation cases exercising these denials before signing or submission. The final Mainnet build and alternate-browser HTTPS run also passed. The browser evidence records hashes of the exact server and transaction-builder sources. The wallet executor now requires an accepted Solana program loader, allowing the existing local-loader fixture and requiring the upgradeable loader on public clusters.

The [hosted attempt record](../artifacts/mainnet-candidate/hosted-preview-attempt.json) identifies the separate protected READY Preview, its earlier canceled attempt, and the recovered Codespace session. Backend provisioning and credential integration completed; hosted restart/quota acceptance remains pending Codespace access. The existing read-only public Production checkpoint and rollback remain preserved.

## Owner identity ceremony and deployment preflight

Use the [Chromebook owner setup](CHROMEBOOK-MAINNET-IDENTITIES.md) to generate and restore the four encrypted local key files, then send only the public addresses.

Choose four distinct public signing addresses on owner-controlled devices for the new program, containment authority, deployment payer, and initial loader upgrade authority. The existing approved treasury is a fifth, fixed role. The long-term upgrade authority may be transferred to a reviewed multisig after its controls are exercised off Mainnet and the exact transfer is separately approved. A simple recent blockhash, a funded address, or a CLI configuration does not prove control.

Generate private keys only on owner-controlled hardware or an offline owner device. Store backups there. Send only public addresses and the detached signatures. Sign the exact role-specific text in `challenge.json` with the corresponding owner-controlled signer using Solana off-chain message format v1 with that role's address as the sole required signatory, or raw Ed25519 signing of the displayed UTF-8 text. Omit a trailing newline. Use a trusted local signer already compatible with one of these formats. The JSON signature map accepts the detached 64-byte signatures as base58 strings under `program`, `containmentAuthority`, `deploymentPayer`, `initialUpgradeAuthority`, and `treasury`. Keep the same challenge for all five roles. It expires 24 hours after issuance and is bound to the selected source commit and public identities. Treat proof as confirmation of key control at signing time. It authorizes no transaction.

```sh
node scripts/readiness/mainnet-identities.mjs issue SOURCE_COMMIT PROGRAM CONTAINMENT PAYER INITIAL_UPGRADE > challenge.json
node scripts/readiness/mainnet-identities.mjs verify SOURCE_COMMIT challenge.json signatures.json
node scripts/readiness/mainnet-readonly.mjs preflight SOURCE_COMMIT challenge.json signatures.json ELF_PATH SHA256 PROGRAMDATA_CAPACITY
```

Keep ceremony files outside the build checkout. The preflight expects the builder-generated `build-manifest.json` alongside the executable. It rejects occupied program or ProgramData accounts, unexpected control or wallet accounts, and changed Raydium terms. Its rent status does not cover network fees. Before any spending, price the precise unsigned loader message list and separate control initialization, confirm balance headroom, and agree the maximum debit. Keep the clean build, internal security evidence and residual-risk disclosure with the approval. The local replay and dependency poll are complementary to the review of the final binary, signer ceremony, and upgrade rollback.

## Private hosted preflight

The frontend read profile is prepared for a private Vercel Preview. Set `NEXT_PUBLIC_JEET_WALLET_NETWORK=mainnet`, `NEXT_PUBLIC_JEET_MAINNET_PROGRAM_ID` and the matching server-only `JEET_MAINNET_PROGRAM_ID`. Require `JEET_MAINNET_READ_PREVIEW=1`, approved `JEET_MAINNET_READ_RPC`, and dedicated shared-backend configuration. Keep both Devnet and local wallet switches off. On Vercel, the origin is derived from the trusted system `VERCEL_URL` and the target must be `preview`. An optional explicit `JEET_MAINNET_PREVIEW_ORIGIN` must match that URL exactly. Outside Vercel, the explicit HTTPS origin is required. This avoids a stale-origin cycle when each redeploy generates a new hostname. Cross-site API calls fail. An external link may navigate to a document on the exact configured deployment hostname. Mainnet transaction execution and forwarding remain closed even if legacy write environment flags are present.

`JEET_MAINNET_ARCHIVE_RPC` is optional and independent of `JEET_DEVNET_ARCHIVE_RPC`. If configured, it supplies both finalized signature pagination and unavailable transaction bodies after genesis verification. Preserve explicit coverage gaps when no suitable archive is available.


The separate [Mainnet Worker configuration](../workers/shared-devnet/wrangler.mainnet.jsonc) declares no public route or preview URL. Before connecting a private frontend, select a separate approved HTTPS service route and new server-only token, configure the final `JEET_SHARED_MAINNET_PROGRAM_ID`, and preserve the fixed SQLite object name across updates. Do not point the private Mainnet candidate at the Devnet service. Pass an approved server-only `JEET_MAINNET_READ_RPC`, dedicated `JEET_SHARED_BACKEND_URL` and `JEET_SHARED_BACKEND_TOKEN` to the stack probe. Use a reviewed public IPFS metadata and image pair for which you already have both SHA-256 hashes. The probe makes only finalized RPC reads, index checkpoint reads and capped metadata GETs. It neither sends a transaction nor uploads metadata.

```sh
node scripts/readiness/mainnet-hosted.mjs stack PROGRAM METADATA_URI METADATA_SHA256 IMAGE_SHA256
```

Before opening a pilot, validate RPC load limits, archival coverage, hosted index restart and point-in-time recovery, the private frontend signing path and approved metadata upload capability. Preserve both the public read-only rollback and the existing Devnet authentication and origin policy.

## Deferred installed Phantom acceptance

Keep the reported Chrome connection and rejection result. For the remaining approved-buy rehearsal, the only input needed is the **public Solana address of the exact Phantom account selected for Devnet**. No Chromebook is needed for the read-only quote. With that address, run:

```sh
NEXT_PUBLIC_JEET_WALLET_NETWORK=devnet node scripts/readiness/quote-owner-phantom.mjs PUBLIC_DEVNET_PHANTOM_ADDRESS
```

The report prices the exact 2,400 JEETTEST buy, estimates account rent and required wallet balance, and simulates the unsigned one-signer transaction. It does not authorize signing, submission, funding, selling, or claiming. If the simulation fails or the balance is insufficient, retain the failure and re-quote after the cause is resolved. Repeat on the private Chromebook preview only after separate approval of this Devnet buy and its gross cap.

## Owner-controlled release procedure

1. Choose a new Mainnet program identity and a separate owner-controlled fee payer. Keep deployment signing on an owner-controlled device. Keep the upgrade authority in an owner-approved hardware-backed or reviewed multisig workflow. Verify its authority-transfer and upgrade capability off Mainnet first. Keep the existing treasury. Prove control with a clearly scoped, non-transaction challenge before approving any treasury funding or claim.
2. Compile the dedicated Mainnet profile from a clean source checkout with [the reproducibility script](../scripts/readiness/build-mainnet-candidate.sh). Supply separate owner-controlled `JEET_MAINNET_PROGRAM_ID` and `JEET_MAINNET_CONTAINMENT_AUTHORITY` public inputs. Restrict the exposed opcodes to the reviewed release surface. Pin the crate lock, Solana/Agave SBF tools and Raydium binary/config. Start with the retained Devnet reproduction inputs (SBF v0 and platform tools v1.57), verify their suitability, and produce two clean builds from the exact Mainnet identity and source commit. Compare SHA-256 hashes and record ELF capacity, tool versions, and dependency hashes. The prior Devnet build and toolchain evidence stay available for comparison.
3. Provision a separate HTTPS index service on a dedicated persistent volume using `JEET_SHARED_MAINNET_PROGRAM_ID`, a new server credential, and a separate database path. The Node service binds the file to the full Mainnet genesis and program and rejects reuse of an existing Devnet database. Restore a backup off production and check event/checkpoint integrity. Use separate frontend wallet, RPC, metadata, and auth configuration. The read-only Mainnet probe uses the public RPC; configure rate limits, RPC health, metadata limits and persistence for the actual launch service.
4. Review exact unsigned create, trade, claim and migration messages for the built candidate. Run a focused local replay on the pinned public dependency bytes and do one owner-approved Devnet signing test. Mainnet JeeT simulation against an undeployed program cannot validate custody or ceremony success. If a later real deployment is approved, perform finalized read-back and restricted unsigned Mainnet simulation before authorizing any trade or admitting users.
5. Initialize release control at mode 0 (closed). Verify read-back. Request separate approval for mode 1 (authority-only pilot) and later mode 2 (public). Start with a private, authority-only launch window and reviewed spend limits. Keep the existing read-only public deployment as rollback. If an invariant, authority, dependency hash, or RPC health check changes, disable gated site writes and forwarding immediately, coordinate approved on-chain closure to mode 0, keep sells and earned claims available where safe, preserve logs/receipts and inspect finalized accounts. A frontend rollback cannot undo chain transactions or stop direct program calls. Any on-chain restriction or binary rollback requires reviewed authority action and separate authorization.

Sources: [Solana program deployment](https://solana.com/docs/core/programs/program-deployment), [Raydium CPMM source](https://github.com/raydium-io/raydium-cp-swap/blob/master/programs/cp-swap/src/lib.rs), [verified Devnet upgrade](../artifacts/readiness/controlled-upgrade/independent-finalized-verification.json), [finalized Devnet trade receipts](../artifacts/public-beta/post-upgrade-acceptance-162ad9f/independent-finalized-verification.json).

The offline [unsigned deployment-message planner](MAINNET-DEPLOYMENT-MESSAGES.md) now prepares atomic initialization/deployment, measured upload chunks, checked authority handoff and phase-specific buffer recovery. It remains unsigned and unpriced; final owner identities and local loader execution are required before deployment approval.

## Owner execution handoff update

The owner has now requested identity setup. Follow [OWNER-FINAL-SETUP.md](OWNER-FINAL-SETUP.md), which consolidates the four permanent identities, temporary upload signer, encrypted backups, treasury control proof and genuine Phantom settlement gates. Public addresses are the next necessary owner input. No secret may enter the engineering environments.

New bounded broadcasting/loopback proof integration passed 21 targeted Node checks, three Python ceremony regressions, and synthetic desktop/mobile proof-page browser acceptance with normal web security enabled. The alternative Chromium package defaulted to disabling web security, which omitted Origin; those flags were removed from the browser test rather than weakening the server. The 285-transaction rehearsal and previously passed migration/containment suites were not repeated. The existing protected Vercel Preview was reconfirmed READY; protected runtime acceptance remains blocked without an authorized access path. Workers were unchanged, so prior persistence/restart/quota evidence remains applicable. See `owner-execution-integration-2026-12-05.json` and `owner-proof-browser-2026-12-05.json`.

## Portable owner handoff

The public owner tools were built twice from `e5b67e5906a21ad0f6893d6ac85a148827371e97`; both distributed manifests matched. `artifacts/owner-kit/owner-tools.tar.gz` SHA-256 is `898cbaafafdc545afb1819c69ef79dda7f355a24351fbab12284ccc04e6123cc`. Standalone tests from an isolated directory with no app dependencies verified batch reconstruction, signature assembly, ceremony issuance, unauthorized approval templates and hosted key-use rejection. The kit contains no private keys, credentials or source environment values. `owner-kit-acceptance-2026-12-05.json` records scope and provenance.

Setup A is now the necessary owner input: four permanent public roles, temporary buffer public address, Devnet Phantom public address, backup confirmation and treasury-signing availability. Only after those inputs can the final owner ELF, affected verification and exact funding request be produced. No transaction or funding is approved by the handoff.
