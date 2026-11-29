# Anuma

**Credit without your name, on Solana.** Verify once and get an **Anuma ID**: one anonymous, on-chain credit identity per verified person. Use it to **pay later** at any Solana Pay store or to **get cash**, in full or in **4 installments**, with no collateral and a flat 3% fee that goes to lenders. A zero-knowledge proof tells the program that a verified person holds the ID, never which person. One person gets one ID, and a default follows the person, not the wallet.

Built for the Dev3pack Global Hackathon (Solana), 27 to 29 November 2026.

| | |
| --- | --- |
| Live app (Solana devnet) | https://anuma-finance.vercel.app |
| Program ID (devnet) | [`9k1zFVABWqqDQRJbfwQpucxWdbN7gJnTCbFFv5RL3nKd`](https://explorer.solana.com/address/9k1zFVABWqqDQRJbfwQpucxWdbN7gJnTCbFFv5RL3nKd?cluster=devnet) |
| Program source | [`programs/anuma/src/lib.rs`](programs/anuma/src/lib.rs) |

## The problem

On-chain credit needs collateral. A wallet has no reputation a lender can trust, and a borrower who defaults just opens a new wallet, so the only safe loan is one backed by more collateral than it lends. Off chain, buy-now-pay-later and credit apps lend without collateral, but they take your name, your ID and your whole purchase history.

Anuma gives lenders what collateral gave them (one account per real person, and a record that follows that person) without telling anyone who the person is.

## How it works

1. **Connect your main wallet.** It only signs you in. It never borrows or pays.
2. **Get your Anuma ID, with one button.** The app runs four steps and shows each one:
   1. *Sign in privately.* You sign one fixed message. The browser turns the deterministic Ed25519 signature into a [Semaphore v4](https://semaphore.pse.dev) identity. The secret never leaves the browser.
   2. *Verify once.* The issuer checks a government ID number and co-signs a `register` transaction. The chain stores only `HMAC(issuer key, ID number)` as the Person PDA seed and your identity commitment as a Merkle leaf. One ID number registers once, ever.
   3. *Private check.* The browser makes a Groth16 proof that you are in the verified group, for a brand-new private wallet (about 0.6 s).
   4. *Create your Anuma ID.* The program verifies the proof on chain and creates a Credit PDA seeded by the proof's nullifier. A relayer pays the fee and rent, so the private wallet holds no SOL and has no history.
3. **Use your credit.** Both uses draw on the same ID and limit, one open loan at a time:
   - **Pay later** at any Solana Pay store: the lender pool pays the store in full, up front.
   - **Get cash** to your private wallet or to any address you choose.
   - For either, **choose your plan**: pay back in full at the end of the term, or **in 4 installments**, one per term. Every loan carries a **flat 3% fee**, shown before you confirm and paid into the lender pool.
   - **Move your cash.** The private wallet has no SOL, so the relayer pays the fee when you send mUSDC from it to any address. To receive, anyone can send mUSDC to its address.
4. **Grow your tier.** Each loan paid back on time (every installment on time) raises the limit by half: Tier 1 at 25, Tier 2 at 37.5, Tier 3 at 56.25, Tier 4 at 84.38 and Tier 5 at 100 mUSDC. Miss a due time plus the grace period and anyone can mark the ID defaulted, for good.
5. **Share my ID.** `/id/<address>` shows the ID's public record (tier, limit, on-time repayments, standing) and what it can never show. Partner apps read the same record as JSON from `/api/id/<address>`.

```mermaid
sequenceDiagram
    participant U as Browser
    participant I as Issuer + relayer (API)
    participant P as Anuma program
    participant M as Any Solana Pay store
    U->>U: sign message → Semaphore identity
    U->>I: ID number + identity commitment
    I->>P: register (Person PDA = HMAC(key, ID number))
    I->>P: set_root (Merkle root of all commitments)
    U->>U: Groth16 proof for a fresh private wallet
    U->>I: open_credit signed by the private wallet
    I->>P: relay (fee and rent payer only)
    P->>P: verify proof, init Credit PDA = nullifier
    M-->>U: solana:…?amount=18&spl-token=…&reference=…
    U->>I: borrow_in_installments (vault → store, 4 installments)
    M->>M: findReference + validateTransfer → paid
    U->>I: pay_installment × 4 → limit grows a tier
```

## Who can see what

| Public on Solana | Known only to you (and the issuer, once) |
| --- | --- |
| Each Anuma ID: tier, limit, debt, due time, on-time repayments, default flag | Your name and ID number: the chain stores a keyed hash that cannot be reversed |
| The private wallet that controls each ID | Which verified person you are: the proof hides you among every verified person |
| The nullifier: a one-way tag of the person, identical for every wallet that person tries | The link between your main wallet and your ID: the main wallet signs the one-time registration (Person account) and never appears in a credit transaction |

## Why lenders can trust anonymous IDs

- **Verified humans only.** `open_credit` verifies a Semaphore v4 Groth16 proof against a recent Merkle root of issuer-registered commitments.
- **One person, one ID.** The Credit PDA is seeded by the nullifier `Poseidon(hash(scope), secret)`. A second ID from any new wallet produces the same nullifier, and `init` refuses it. A second main wallet with the same ID number is refused earlier, by the Person PDA.
- **Defaults are permanent.** A defaulted ID keeps its flag forever, and because of the nullifier the person cannot reset with a new wallet.
- **Installments are enforced on chain.** `borrow_in_installments` stores the schedule in a Plan account; the ID's `due_ts` always points at the next installment, so missing any one of them lets anyone call `mark_default`. The limit only grows when every installment was on time.
- **Proofs are bound to the borrower.** The proof's message is the private wallet's public key, and the program recomputes `keccak256(pubkey) >> 8` on chain, so a copied proof cannot create an ID for anyone else.
- **Exposure follows behavior.** IDs start at 25 mUSDC and only grow with on-time repayment, up to 100 mUSDC.

## Pricing: a flat fee in this version

Every loan, any plan, carries a flat fee of **3%** (`LOAN_FEE_BPS = 300` in the program). It is added to the debt when you borrow and paid back into the vault, so it is the lenders' yield; the plan picker shows the total before you confirm.

Why 3%: Anuma lends without collateral, credit bureau or collections, so we assume losses above those of identified pay-in-4 lenders (Affirm reports pay-in-4 losses under 1% of volume) and add a lender return. On a 6-week pay-in-4 schedule, 3% is about 26% APR, inside the 3% to 6% take that BNPL providers usually charge merchants.

Flat pricing is the scope of this version. Next: pricing by tier (a higher tier pays less, so your reputation lowers your rate without revealing your identity) and by tenor, and a merchant fee for pay later so buyers can pay 0%.

## Works with any Solana Pay store

`borrow` and `borrow_in_installments` pay the store's token account from the vault and carry the invoice's `reference` keys as read-only accounts. A store finds and validates the payment exactly as it would any Solana Pay payment (reference lookup plus token-balance check). The demo shop, Corner Store, uses no Anuma code at all.

## Architecture

```
programs/anuma/          Anchor 1.x program
  src/lib.rs             initialize, register, set_root, open_credit, deposit, borrow,
                         borrow_in_installments, repay, pay_installment, mark_default
                         accounts: Config, Person, Credit (the Anuma ID), Plan (installments)
  src/vk.rs              Semaphore v4 depth-16 verifying key in groth16-solana layout (generated)
apps/web/                Next.js 16 app
  app/                   Landing (/), My ID (/app), Lend (/pool), Store (/merchant),
                         public ID page (/id/[address]) and API routes (/api/id/[address], relay, issuer, faucet)
  lib/zk/                proof encoding, identity, nullifier and private-wallet derivation, proving
  lib/anuma/             instruction builders, account decoders, issuer, root sync and relayer rules
  lib/solana-pay.ts      transfer requests, reference lookup, transfer validation
  scripts/               e2e acceptance run, cluster bootstrap, vk generator
```

| Piece | Choice |
| --- | --- |
| Proof system | Semaphore v4 (Groth16 over BN254), Merkle depth 16 |
| On-chain verifier | `groth16-solana` 0.2 through the alt_bn128 syscalls |
| `open_credit` cost | **107,675 compute units** (measured on a local validator) |
| Browser proving | about 0.6 s (measured in Chrome) |
| Program size | 368,456 bytes |
| Root history | ring buffer of 8 roots, so a proof survives up to 7 new registrations |
| Client | `@solana/web3.js` v1 with hand-written fixed-size Borsh encoders, checked against the IDL |
| Relayer | pays fees for Anuma instructions and for mUSDC sends signed by their owner, plus rent only for a new ID, a new Plan, or the token account a loan or send pays into; never moves its own tokens; refuses anything else |

## Integrate Anuma

Read any Anuma ID before you lend or sell on credit:

```bash
curl https://anuma-finance.vercel.app/api/id/<anuma-id-address>
```

```json
{ "verified": true, "tier": 3, "tiers": 5, "limit": "56250000", "debt": "0",
  "repaidCount": 2, "defaulted": false, "status": "ready", "standing": "Good standing" }
```

Build transactions with the typed client in [`apps/web/lib/anuma/program.ts`](apps/web/lib/anuma/program.ts) (`borrowIx`, `borrowInInstallmentsIx`, `payInstallmentIx`, `creditPda`, `planPda`, `decodeCredit`, `decodePlan`, …). `idl.test.mts` checks every builder against the program's IDL.

## Verify the deployed program

The devnet program is built from this repository. To compare the bytes on chain with a local build (Anchor CLI 1.1.2, Solana CLI 3.1.10, Rust 1.89 from `rust-toolchain.toml`):

```bash
CARGO_TARGET_DIR=$HOME/anuma-target anchor build
solana program dump -u devnet 9k1zFVABWqqDQRJbfwQpucxWdbN7gJnTCbFFv5RL3nKd /tmp/anuma-chain.so
head -c $(stat -c%s $HOME/anuma-target/deploy/anuma.so) /tmp/anuma-chain.so | sha256sum
sha256sum $HOME/anuma-target/deploy/anuma.so
```

On the build that is deployed, both print `bc1ffb39cdec4e0ff595550502f29d82252fad006850c97848fab5eab92150b5` (368,456 bytes). A plain `anchor build` is not guaranteed to be byte-identical on another machine; a Docker-based verified build (`solana-verify`) is not set up yet.

## Verification

- `pnpm check`: lint, 38 unit tests and the production build. The tests pin the browser proof encoding to bytes a Rust `groth16-solana` verifier accepted, compare every instruction's discriminator, account order and signer flags with the IDL (including the installment instructions), decode every account type, and cover the relayer's signing rules.
- UI flow on production (devnet), 15 steps in Chrome with a burner wallet: one-button Anuma ID, Pay in 4 at a Solana Pay store found by its reference, paying one installment then the rest (tier 2), cash in 4 to a brand-new wallet (tier 3), a gasless send from the private wallet to a new wallet, the public ID page and its JSON, a refused second ID, a lender deposit through the relayer, and a missed installment marked as defaulted.
- `pnpm --filter web e2e`: 24 checks of the core flow on a local validator with real proofs through the same relayer code the app uses.

## Run it locally

Prerequisites: Node 24, pnpm 11, and for the program Rust with Anchor CLI 1.1.2 and Solana CLI 3.1.10 (on Windows, inside WSL).

```bash
pnpm install

# Build the program (keep the target dir outside the repo on WSL for speed)
CARGO_TARGET_DIR=$HOME/anuma-target anchor build

# Start a local validator with the program preloaded
solana-test-validator --reset --bpf-program 9k1zFVABWqqDQRJbfwQpucxWdbN7gJnTCbFFv5RL3nKd $HOME/anuma-target/deploy/anuma.so

# Acceptance run against it
pnpm --filter web e2e

# App against the local validator: copy apps/web/.env.example to .env.local and fill it,
# fund the server key on the validator, then bootstrap and start
cd apps/web
SOLANA_RPC_URL=http://127.0.0.1:8899 node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/bootstrap.mts
NEXT_PUBLIC_SOLANA_RPC=http://127.0.0.1:8899 SOLANA_RPC_URL=http://127.0.0.1:8899 pnpm dev
```

Bootstrap creates the mock USDC mint, initializes the program with the demo terms (2-minute term, 30-second grace), funds the vault and registers seven demo members, so the first real user already hides among eight people.

## Deploy to devnet

1. Fund the Solana CLI default wallet with at least 2.7 devnet SOL (https://faucet.solana.com).
2. Put the program keypair at `$HOME/anuma-target/deploy/anuma-keypair.json` (it keeps the program ID `9k1zFVAB…3nKd`).
3. Run `scripts/deploy-devnet.sh`. It refuses to start when the wallet holds too little SOL, builds, deploys, tops up the server key and refreshes `apps/web/lib/anuma/idl.json`. When an upgrade makes the binary larger, first run `solana program extend <program id> <extra bytes>`.
4. Run `node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/bootstrap.mts` in `apps/web` with `.env.local` pointing at devnet (first deploy only).
5. Host `apps/web` (Next.js) with the variables from `apps/web/.env.example`. `ANUMA_SERVER_SECRET`, `ANUMA_ISSUER_SECRET` and a keyed `SOLANA_RPC_URL` are server-only and must never get a `NEXT_PUBLIC_` prefix.

## Try it

1. Open https://anuma-finance.vercel.app/app and connect a wallet (Phantom, Solflare, Backpack, or the in-browser burner wallet for a quick look).
2. Type any 6 to 20 character ID number and press **Get my Anuma ID**. No SOL needed.
3. Open `/merchant` in another tab, create an invoice, paste its link under **Pay later**, keep **Pay in 4** and pay. The store tab turns to Paid.
4. Pay one installment, then **Pay off the rest**: the ID moves to Tier 2. On devnet, test mUSDC is added to the private wallet for you.
5. Under **Get cash**, take cash to any address and pay it back in 4. Then press **Share my ID** to see the public record.
6. Under **Safety checks**, try a second Anuma ID from a new wallet: the program refuses it. Let an installment pass its due time and grace to see a permanent default.

## Honest limits of this demo

- **Demo issuer.** Any ID number of 6 to 20 letters or digits passes. A production issuer would verify the document with a licensed identity provider before co-signing, and key the person by issuing country, document type and number.
- **One server key.** Admin, issuer, relayer and mock-USDC mint authority share one key. Production would split them, and root posting could move to an on-chain Poseidon tree.
- **Relayer metadata.** The relayer sees IP addresses and timing. Production should accept relayed transactions over Tor or a mixnet, or let users pick any relayer.
- **Flat fee, no lender withdrawal yet.** Lenders earn the flat 3% fee on every loan; risk-based pricing and withdrawals are next steps. A flat fee on a one-term loan means a higher APR than on pay in 4. `repay` stays as a full-debt path and judges timeliness by the current due time.
- **Sponsored sends.** The relayer pays the fee for any mUSDC send signed by its owner, and the rent of a new recipient account. That is fine on devnet; mainnet needs rate limits or a fee taken from the amount.
- **Linking by money flow.** Sending cash from the private wallet to your main wallet, or repaying from it, links the two on chain. The app says so where you send.
- **Devnet and mock USDC** only.

## Built during the hackathon

Everything in this repository was written during the hackathon (27 to 29 November 2026). Nothing comes from earlier projects. It builds on open-source libraries: Anchor, `groth16-solana`, Semaphore v4 (`@semaphore-protocol/*`), `@solana/web3.js`, the Solana wallet adapter and Next.js.

## License

MIT
