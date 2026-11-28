# Demo video script (under 3 minutes)

Record the real product on devnet, no slides. Two browser windows side by side: `/app` (left, a wallet extension on devnet) and `/merchant` (right). Keep `/pool` in a third tab.

## 0:00 to 0:20 · The problem

Show the landing page hero.

> Paylater apps want your ID and keep every purchase you make. On chain it is the opposite problem: anyone can default and come back with a new wallet, so nobody lends without collateral. Anuma is private buy now, pay later on Solana: one verified person, one anonymous credit line.

## 0:20 to 0:55 · Get a credit line in one click

On `/app`:

1. Connect the wallet. *My main wallet only signs me in. It never borrows or pays.*
2. Enter an ID number and press "Get my credit line". Point at the four steps as they tick: *sign in privately, verify my ID once, a private check in my browser, then the line opens on a new private wallet. Anuma pays the network fee.*
3. Point at the card: *Holder: verified, unnamed. Limit 25. Nobody, not even Anuma, can tell which verified person holds it.*

## 0:55 to 1:35 · Pay later at a Solana Pay store

1. On `/merchant`, pick the side-event ticket and create the invoice.
2. Copy the link, press Paste on `/app`, and pay 18 mUSDC.
3. The store window turns to Paid. *The store has never heard of Anuma. It was paid in full, up front, from the lender pool, and found the payment by its Solana Pay reference.*

## 1:35 to 2:05 · Pay back and grow

1. Press "Repay 18.00 mUSDC". *I pay from my private wallet, so my main wallet never appears. On devnet, test funds are added for me.*
2. The limit grows to 37.50. *Each on-time repayment raises the limit by half, up to 100.*

## 2:05 to 2:40 · Safety checks

1. In "Safety checks", press "Try a second line from a new wallet". The program refuses it. *The private check passed, but it showed the same person. One person, one line, whatever the wallet.*
2. Open "How it works" under "Who sees what" for one sentence on the Semaphore proof and the nullifier, if the audience is technical.
3. Switch to `/pool`. *Lenders see every line, its limit and repayment history. None of them says who it belongs to.*
4. Optional, if pre-recorded: a line past its grace period, marked as defaulted. *A default stays with the person. A new wallet does not reset it.*

## 2:40 to 3:00 · Close

> Anuma: private buy now, pay later on Solana. Verified once, never named. Built during this hackathon with Semaphore proofs verified on chain by groth16-solana.

## Before recording

- Program deployed and bootstrapped on devnet; the vault holds liquidity; seven demo members registered.
- Wallet extension switched to devnet; no prior Anuma identity on that wallet (or use a fresh one).
- Close other tabs, 100% zoom, light theme, notifications off.
