import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Identity } from "@semaphore-protocol/identity";
import {
  createAssociatedTokenAccountIdempotentInstruction,
  createAssociatedTokenAccountInstruction,
  createTransferCheckedInstruction,
  createTransferInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import { ComputeBudgetProgram, Keypair, PublicKey, SystemProgram, Transaction } from "@solana/web3.js";
import { fromBe32 } from "../zk/encoding.ts";
import { borrowInInstallmentsIx, borrowIx, depositIx, markDefaultIx, openCreditIx, payInstallmentIx, repayIx } from "./program.ts";
import { checkRelayable, groupRoot, normalizeIdNumber, personIdFor } from "./server.ts";

const server = Keypair.generate().publicKey;
const pseudonym = Keypair.generate().publicKey;
const credit = Keypair.generate().publicKey;
const bytes = (n: number) => new Uint8Array(n).fill(1);

function txOf(...ixs: Transaction["instructions"]) {
  const tx = new Transaction().add(...ixs);
  tx.feePayer = server;
  return tx;
}

const openCredit = (payer: PublicKey) =>
  openCreditIx({ payer, pseudonym, proofA: bytes(64), proofB: bytes(128), proofC: bytes(64), root: bytes(32), nullifier: bytes(32) });

test("relayer accepts open_credit paid by the relayer, with a compute budget", () => {
  const tx = txOf(ComputeBudgetProgram.setComputeUnitLimit({ units: 400_000 }), openCredit(server));
  assert.equal(checkRelayable(tx, server), null);
});

test("relayer accepts borrow, repay and mark_default that do not involve its key", () => {
  const token = Keypair.generate().publicKey;
  assert.equal(checkRelayable(txOf(borrowIx({ pseudonym, credit, merchantToken: token, amount: 1n })), server), null);
  assert.equal(checkRelayable(txOf(repayIx({ payer: pseudonym, credit, payerToken: token, amount: 1n })), server), null);
  assert.equal(checkRelayable(txOf(markDefaultIx({ credit })), server), null);
});

test("relayer accepts a lender deposit but never one that spends the relayer's tokens", () => {
  const lender = Keypair.generate().publicKey;
  const token = Keypair.generate().publicKey;
  assert.equal(checkRelayable(txOf(depositIx({ lender, lenderToken: token, amount: 1n })), server), null);
  assert.match(checkRelayable(txOf(depositIx({ lender: server, lenderToken: token, amount: 1n })), server) ?? "", /relayer key/);
});

test("relayer rejects a repay that would spend the relayer's own tokens", () => {
  const tx = txOf(repayIx({ payer: server, credit, payerToken: Keypair.generate().publicKey, amount: 1n }));
  assert.match(checkRelayable(tx, server) ?? "", /relayer key/);
});

test("relayer pays the Plan rent of an installment loan and relays installment payments, but never spends its tokens", () => {
  const token = Keypair.generate().publicKey;
  const plan = (payer: PublicKey) => borrowInInstallmentsIx({ payer, pseudonym, credit, merchantToken: token, amount: 18n, count: 6 });
  assert.equal(checkRelayable(txOf(plan(server)), server), null);
  assert.equal(checkRelayable(txOf(payInstallmentIx({ payer: pseudonym, credit, payerToken: token })), server), null);
  const payOff = (n: number) => txOf(...Array.from({ length: n }, () => payInstallmentIx({ payer: pseudonym, credit, payerToken: token })));
  assert.equal(checkRelayable(payOff(12), server), null);
  assert.match(checkRelayable(payOff(13), server) ?? "", /instruction count/);
  assert.match(checkRelayable(txOf(payInstallmentIx({ payer: server, credit, payerToken: token })), server) ?? "", /relayer key/);
  assert.match(checkRelayable(txOf(borrowInInstallmentsIx({ payer: pseudonym, pseudonym, credit, merchantToken: server, amount: 18n, count: 6 })), server) ?? "", /relayer key/);
});

test("relayer pays for the token account a borrow sends cash into, and no other", () => {
  const mint = Keypair.generate().publicKey;
  const owner = Keypair.generate().publicKey;
  const target = getAssociatedTokenAddressSync(mint, owner, true);
  const create = (payer: PublicKey, account: PublicKey, holder = owner) => createAssociatedTokenAccountIdempotentInstruction(payer, account, holder, mint);
  const borrow = borrowIx({ pseudonym, credit, merchantToken: target, amount: 1n });

  assert.equal(checkRelayable(txOf(create(server, target), borrow), server), null);
  assert.match(checkRelayable(txOf(create(server, target)), server) ?? "", /borrow pays into/);
  assert.match(checkRelayable(txOf(create(server, Keypair.generate().publicKey), borrow), server) ?? "", /borrow pays into/);
  assert.match(checkRelayable(txOf(create(server, target, server), borrow), server) ?? "", /borrow pays into/);
  assert.match(checkRelayable(txOf(createAssociatedTokenAccountInstruction(server, target, owner, mint), borrow), server) ?? "", /borrow pays into/);

  const cashIn4 = borrowInInstallmentsIx({ payer: server, pseudonym, credit, merchantToken: target, amount: 4n, count: 4 });
  assert.equal(checkRelayable(txOf(create(server, target), cashIn4), server), null);
  assert.match(checkRelayable(txOf(create(server, Keypair.generate().publicKey), cashIn4), server) ?? "", /borrow pays into/);
});

test("relayer pays the fee for an mUSDC send signed by its owner, and nothing else from the token program", () => {
  const mint = Keypair.generate().publicKey;
  const owner = Keypair.generate().publicKey;
  const source = getAssociatedTokenAddressSync(mint, owner, true);
  const recipient = Keypair.generate().publicKey;
  const target = getAssociatedTokenAddressSync(mint, recipient, true);
  const send = createTransferCheckedInstruction(source, mint, target, owner, 5_000_000n, 6);
  const create = createAssociatedTokenAccountIdempotentInstruction(server, target, recipient, mint);

  assert.equal(checkRelayable(txOf(send), server, mint), null);
  assert.equal(checkRelayable(txOf(create, send), server, mint), null);
  assert.match(checkRelayable(txOf(send), server) ?? "", /mUSDC send/);
  assert.match(checkRelayable(txOf(createTransferCheckedInstruction(source, Keypair.generate().publicKey, target, owner, 1n, 6)), server, mint) ?? "", /mUSDC send/);
  const fromRelayer = getAssociatedTokenAddressSync(mint, server, true);
  assert.match(checkRelayable(txOf(createTransferCheckedInstruction(fromRelayer, mint, target, server, 1n, 6)), server, mint) ?? "", /mUSDC send/);
  assert.match(checkRelayable(txOf(createTransferInstruction(source, target, owner, 1n)), server, mint) ?? "", /mUSDC send/);
  assert.match(checkRelayable(txOf(createAssociatedTokenAccountIdempotentInstruction(server, Keypair.generate().publicKey, recipient, mint), send), server, mint) ?? "", /borrow pays into/);
});

test("relayer rejects other programs, a foreign fee payer and non-relayable instructions", () => {
  const transfer = SystemProgram.transfer({ fromPubkey: server, toPubkey: pseudonym, lamports: 1 });
  assert.match(checkRelayable(txOf(transfer), server) ?? "", /not allowed/);

  const foreign = txOf(openCredit(server));
  foreign.feePayer = pseudonym;
  assert.match(checkRelayable(foreign, server) ?? "", /fee payer/);
});

test("server root equals the root of the Rust-verified spike proof", () => {
  const fixture = JSON.parse(readFileSync(new URL("../zk/fixtures/spike-proof.json", import.meta.url), "utf8")) as { root: string };
  const commitments = [1, 2, 3].map((i) => new Identity(`anuma-spike-member-${i}`).commitment);
  assert.equal(fromBe32(groupRoot(commitments)).toString(), fixture.root);
});

test("ID numbers normalize to 6-20 letters or digits and map to a stable 32-byte person id", () => {
  process.env.ANUMA_ISSUER_SECRET = "test-secret-test-secret-test-secret-00";
  assert.equal(normalizeIdNumber("p12 345-678"), "P12345678");
  assert.equal(normalizeIdNumber("X1234"), null);
  assert.equal(normalizeIdNumber("ABCDEFGHIJ12345678901"), null);
  assert.equal(normalizeIdNumber("AB#12345"), null);
  const a = personIdFor("P12345678");
  assert.equal(a.length, 32);
  assert.deepEqual(personIdFor("P12345678"), a);
  assert.notDeepEqual(personIdFor("P12345679"), a);
});
