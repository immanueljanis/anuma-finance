# Demo video script (under 3 minutes)

One take of the real product on Solana devnet, no slides. The structure follows what winning Colosseum projects submit and what Colosseum asks of a demo: show **how** the product works, the **Solana logic** behind it, and one clear **"aha" moment**, with a short why up front. Narrative beats polish.

Every segment makes one of three facts visible: **you get an anonymous credit identity**, **it unlocks credit with no collateral**, **it is safe for lenders**.

## Setup (10 minutes before recording)

- Window A: https://anuma-finance.vercel.app/app (My ID). Window B, side by side: `/merchant` (Store). Tab C in window A: the landing page `/`.
- Burner wallet (no extension, no SOL), or Phantom on devnet.
- Do one full rehearsal in the same browser first: it warms the proof files, so the private check takes under a second. Then reload window A for a fresh wallet.
- New ID number per take (any 6 to 20 letters or digits, for example `P48213907`).
- 1080p, browser zoom 100 to 110%, bookmarks bar hidden, notifications off, light theme.
- Loom with screen + camera bubble (a face helps "founder communication"). Pause Loom between segments if a transaction is slow; trim waits after.

## 0:00 to 0:15 · Hook (landing page)

> I'm [name], and this is Anuma: credit without your name. Verify once, then pay later or get cash on Solana, with no collateral, and nobody, not even us, knows which person you are.

## 0:15 to 0:30 · The problem (scroll to the comparison table)

> On chain, a wallet has no reputation, so every loan needs collateral, and a defaulter just opens a new wallet. Paylater apps lend without collateral, but they take your ID and every purchase you make.

## 0:30 to 1:00 · Aha 1: one button creates an Anuma ID (window A)

1. Connect the wallet. *My main wallet only signs me in.*
2. Type the ID number, press **Get my Anuma ID**, and point at the four steps as they tick.
   > I verify once. My browser makes a zero-knowledge proof that I'm a verified person, without saying which one, and the Anuma program checks it on Solana in one transaction. A relayer pays the fee, so my new private wallet needs no SOL.
3. Point at the card. *Anuma ID: verified, unnamed, Tier 1, 25 mUSDC.*

## 1:00 to 1:40 · Aha 2: pay in 4 at a store (windows B and A)

1. Window B: pick the side-event ticket, create the invoice, copy the link.
2. Window A, **Pay later**: press Paste. Point at **Choose your plan**. Keep **Pay in 4** and press **Pay 18.00 mUSDC in 4**.
   > The store gets paid in full, up front, from the lender pool. It's a normal Solana Pay invoice, so the store needs no integration.
3. Window B turns to **Paid**.
4. Window A: **Pay installment 1**, then **Pay off the rest**. Point at the tier ladder.
   > The schedule lives on chain. Every installment on time, so my ID moves up to Tier 2.

## 1:40 to 1:50 · Get cash (window A, no transaction)

Click the **Get cash** tab and point at **Pay back in 4**.
> The same ID gives me cash, to any wallet I choose, in full or in four.

## 1:50 to 2:10 · Aha 3: one person, one ID (window A)

Scroll to **Safety checks** and press **Try a second Anuma ID from a new wallet**.
> A brand-new wallet, a valid proof, and the program still refuses: same person, same nullifier. And a default stays with the person, so a new wallet is no escape.

## 2:10 to 2:30 · What a lender sees

Press **Share my ID**; the public page opens.
> This is what a lender or a store sees: a verified person, name unknown, Tier 2, a clean repayment record. Never the name, the ID number or the main wallet. Apps read the same record as JSON.

## 2:30 to 2:50 · Proof it is on Solana

Back on window A, in **Activity**, open the Pay in 4 transaction in Solana Explorer (devnet).
> Everything you saw is a real transaction on Solana devnet, against our open-source Anchor program. The program ID and the source are in the README.

## 2:50 to 3:00 · Close (landing page)

> Anuma: your reputation, not your identity. Next: licensed KYC providers, a merchant fee for lenders, and mainnet. Try it at anuma-finance.vercel.app.

## After recording

- Keep it under 3:00: trim waits and pauses, do not speed up the narration.
- Upload to Loom (public link) or YouTube (unlisted). Open the link in a private window to check it plays without a login.
- Paste the link in the Dev3pack form under Links & video.
