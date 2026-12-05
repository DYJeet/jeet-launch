# Chromebook owner setup — current procedure

Use [the consolidated final owner procedure](OWNER-FINAL-SETUP.md). It supersedes the earlier four-PEM recipe: containment must be a dedicated Phantom signer for the owner-only pilot, while program, payer and upgrade remain separately encrypted local keys. A temporary encrypted buffer signer is also needed. Preserve any existing files; do not regenerate or overwrite roles silently. The existing treasury is unchanged and proves control off-chain. No funding or transaction is authorized by setup.

The helper and public tool kit keep all key material on the owner device. Never use Codespaces or Work for owner keys.
