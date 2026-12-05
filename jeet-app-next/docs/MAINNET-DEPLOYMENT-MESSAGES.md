# Unsigned Mainnet deployment messages

`mainnetDeploymentPlan` in `scripts/readiness/mainnet-deployment-plan.mjs` constructs public unsigned legacy messages entirely offline. It has no RPC, signing, wallet-loading or submission function. It does not enable any deployment or trading route.

Inputs are the exact owner-identity ELF bytes and SHA-256; distinct public program, containment, payer, initial upgrade and temporary-buffer signer addresses; chosen ProgramData capacity; the three exact rent quotes; and a fresh blockhash lifetime. Reserved Devnet and preview identities are rejected. The ELF must contain the program, containment and approved treasury addresses. The final reproducible manifest, ceremony, genesis, account-availability and dependency preflight remain separate mandatory checks. A temporary buffer signer must be generated and retained only on owner-controlled hardware when deployment preparation is ready; the planner generates no key.

The plan contains:

1. Atomic buffer account creation plus initialization, initially controlled by the deployment payer. Both payer and fresh buffer signer are required.
2. Contiguous upload messages, measured against the actual 1,232-byte transaction limit. Offset, length and payload hash permit independent byte reconciliation. The payer alone signs uploads.
3. Checked buffer-authority handoff, requiring both payer and initial upgrade authority. Verify the full uploaded buffer bytes, ownership and initial authority before this step.
4. Atomic program account creation plus loader deployment at the selected capacity. Payer, program signer and initial upgrade authority all sign. The deploy message requests 1,400,000 compute units and no compute-unit price. ProgramData derives from the canonical loader PDA.

Conditional, separately approved buffer-close messages are supplied for failures before and after handoff. They return remaining upload-buffer lamports to the payer and require the authority applicable at that phase. They do not close ProgramData. Account read-back determines whether a buffer still exists; never assume a recovery message should be sent after a successful deployment.

The returned rent funding is a conservative concurrent-account reference. Fees are explicitly unpriced. Before any approval, use the final addresses/bytes/capacity, verified Mainnet RPC and current blockhash to price every actual message with `getFeeForMessage`, rate-limited within provider terms. Separate transaction fees, persistent rent, temporary buffer funding, control initialization and pilot operating costs. Rebuild and reprice if blockhashes expire. Approval must bind the exact artifact, roles, account sizes, instruction sequence and gross debit ceiling.

Three offline regressions passed: every byte of a 278,128-byte synthetic ELF survives message decode/reassembly; actual signer sets and wire limits match distinct roles; short final chunks and larger capacity remain correct; identity substitutions, missing embedded identities, wrong hashes, rent errors and undersized/oversized capacities fail. These are SDK/wire tests using disposable synthetic keys, not loader execution, owner signatures or Mainnet acceptance. The current real fixture has separate SBF lifecycle/containment evidence. The final deployment plan still requires local loader execution against the exact owner-identity executable when those public identities are available.

ABI reference: [Solana loader-v3 instruction interface](https://docs.rs/solana-loader-v3-interface/latest/src/solana_loader_v3_interface/instruction.rs.html). No external audit or guarantee is claimed.

## Exact local-loader acceptance and read-only pricing

The December 5 synthetic executable (281,976 bytes, SHA-256 `00791e0a881adc3db5d4ad8ccdad93bbf828623ea183f2f91d062bb123d74b90`) passed actual local-validator upload, byte reconciliation, checked authority handoff, deployment and signed closed/pilot/closed control transitions. See `artifacts/mainnet-candidate/local-deployment-2026-12-05.json`. It is not an owner artifact and cannot pass final Mainnet promotion verification.

`quoteMainnetDeployment(rpc, input)` in `scripts/readiness/mainnet-deployment-quote.mjs` accepts the planner's public artifact/role/capacity inputs and an already-approved RPC client. It checks Mainnet genesis, fetches finalized rents for the four exact account sizes, builds the unsigned plan, and prices each message sequentially (150 ms minimum interval by default). It adds an independent containment-paid opcode-24 initialization that starts closed, then requires more than 32 blocks of remaining lifetime. It returns no signatures and has no send method. Null/invalid fees or stale lifetime fail the quote. Keep the network provider's stricter limits where applicable.

Funding separates persistent loader rent, temporary buffer rent, persistent control rent, loader transaction fees, control fee, and conservative gross requirements for each paying role. Pilot capital, token/metadata accounts, external migration fees, retries and recovery are excluded and require their own explicit budgets. Do not submit these expiring messages based on an old estimate; bind refreshed messages and the final owner-identity executable to the approval. Finalized preflight and key-control proofs remain separate requirements.
