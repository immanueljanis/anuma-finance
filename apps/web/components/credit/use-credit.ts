"use client";

import { Identity } from "@semaphore-protocol/identity";
import { createAssociatedTokenAccountIdempotentInstruction, createTransferCheckedInstruction, getAssociatedTokenAddressSync } from "@solana/spl-token";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { ComputeBudgetProgram, PublicKey, Transaction, type Keypair } from "@solana/web3.js";
import { useEffect, useMemo, useState } from "react";
import { fetchGroup, isExistingLine, isStaleRoot, postJson, relay, type GroupInfo } from "@/lib/anuma/browser";
import {
  borrowInInstallmentsIx,
  borrowIx,
  creditPda,
  decodeCredit,
  decodePlan,
  markDefaultIx,
  openCreditIx,
  payInstallmentIx,
  planPda,
  repayIx,
  type CreditAccount,
  type PlanAccount,
} from "@/lib/anuma/program";
import { useChainOffset, useNow } from "@/lib/clock";
import { readLocal, useLocalValue, writeLocal } from "@/lib/local-store";
import { parseTransferRequest, type TransferRequest } from "@/lib/solana-pay";
import { USDC_DECIMALS, formatUsdc, shortKey } from "@/lib/format";
import { be32 } from "@/lib/zk/encoding";
import { IDENTITY_MESSAGE, identityFromSignature, nullifierOf, pseudonymOf } from "@/lib/zk/identity";

export type Activity = { kind: "register" | "open" | "pay" | "cash" | "repay" | "faucet" | "send" | "default"; label: string; signature: string; at: number };

/** Result of the "second line from a new wallet" check, shown as the Sybil-resistance moment. */
export type SecondLineResult = { pseudonym: string; refused: boolean; message: string };

/** Where the one-button setup is: wallet signature, ID check, proof, then the open_credit transaction. */
export type Progress = { phase: "signing" | "verifying" | "syncing" | "proving" | "sending"; provingMs?: number } | null;

const identityKey = (wallet: string) => `anuma:identity:${wallet}`;
const activityKey = (commitment: string) => `anuma:activity:${commitment}`;
const decodeBase64 = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const toHex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
const fromHex = (hex: string) => Uint8Array.from(hex.match(/../g) ?? [], (h) => parseInt(h, 16));
const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

function parseIdentity(stored: string | null): Identity | null {
  if (!stored) return null;
  try {
    return Identity.import(stored);
  } catch {
    return null;
  }
}

function parseActivity(stored: string | null): Activity[] {
  try {
    return stored ? (JSON.parse(stored) as Activity[]) : [];
  } catch {
    return [];
  }
}

/**
 * All borrower state and actions. The identity, nullifier and pseudonyms derive from one wallet
 * signature, so the hook recovers an existing line on any device; localStorage only caches the
 * identity and the activity list. Chain reads are stored with the key they were read for, so a
 * wallet switch never shows another identity's line, and no effect resets state synchronously.
 */
export function useCredit() {
  const { connection } = useConnection();
  const wallet = useWallet();
  const { publicKey, signMessage, signTransaction } = wallet;
  const walletAddress = wallet.publicKey?.toBase58() ?? null;

  const storedIdentity = useLocalValue(walletAddress ? identityKey(walletAddress) : null);
  const currentIdentity = useMemo(() => parseIdentity(storedIdentity), [storedIdentity]);

  const commitment = currentIdentity?.commitment.toString() ?? null;
  const nullifierHex = useMemo(() => (currentIdentity ? toHex(be32(nullifierOf(currentIdentity))) : null), [currentIdentity]);
  const activity = parseActivity(useLocalValue(commitment ? activityKey(commitment) : null));

  const [groupVersion, setGroupVersion] = useState(0);
  const [groupState, setGroupState] = useState<{ data: GroupInfo | null; error: string | null }>({ data: null, error: null });
  useEffect(() => {
    let live = true;
    fetchGroup().then(
      (data) => live && setGroupState({ data, error: null }),
      (error) => live && setGroupState((s) => ({ ...s, error: message(error) })),
    );
    return () => {
      live = false;
    };
  }, [groupVersion]);
  const group = groupState.data;

  const [creditVersion, setCreditVersion] = useState(0);
  const [creditState, setCreditState] = useState<{ key: string; value: CreditAccount | null } | null>(null);
  useEffect(() => {
    if (!nullifierHex) return;
    let live = true;
    connection.getAccountInfo(creditPda(fromHex(nullifierHex)), "confirmed").then(
      (info) => live && setCreditState({ key: nullifierHex, value: info ? decodeCredit(info.data) : null }),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [connection, nullifierHex, creditVersion]);
  const credit: CreditAccount | null | undefined = !nullifierHex ? null : creditState?.key === nullifierHex ? creditState.value : undefined;

  const memberIndex = group && commitment ? group.commitments.indexOf(commitment) : -1;
  const registered = memberIndex >= 0;

  const pseudonymIndex = useMemo(() => {
    if (!currentIdentity || !credit) return -1;
    for (let i = 0; i < 16; i++) if (pseudonymOf(currentIdentity, i).publicKey.equals(credit.pseudonym)) return i;
    return -1;
  }, [currentIdentity, credit]);
  const pseudonym: Keypair | null = useMemo(
    () => (currentIdentity && pseudonymIndex >= 0 ? pseudonymOf(currentIdentity, pseudonymIndex) : null),
    [currentIdentity, pseudonymIndex],
  );
  const idAddress = credit ? creditPda(credit.nullifier).toBase58() : null;

  const planKey = credit && credit.debt > 0n && idAddress ? `${idAddress}:${credit.dueTs}:${credit.debt}` : null;
  const [planState, setPlanState] = useState<{ key: string; value: PlanAccount | null } | null>(null);
  useEffect(() => {
    if (!planKey) return;
    let live = true;
    connection.getAccountInfo(planPda(new PublicKey(planKey.split(":")[0])), "confirmed").then(
      (info) => live && setPlanState({ key: planKey, value: info ? decodePlan(info.data) : null }),
      () => live && setPlanState({ key: planKey, value: null }),
    );
    return () => {
      live = false;
    };
  }, [connection, planKey]);
  const storedPlan = planState?.key === planKey ? planState.value : null;
  const plan = storedPlan && credit && storedPlan.remaining > 0 && storedPlan.nextDueTs === credit.dueTs ? storedPlan : null;

  const balanceKey = group && credit ? `${group.usdcMint}:${credit.pseudonym.toBase58()}` : null;
  const [balanceVersion, setBalanceVersion] = useState(0);
  const [balanceState, setBalanceState] = useState<{ key: string; value: bigint } | null>(null);
  useEffect(() => {
    if (!balanceKey) return;
    const [mint, owner] = balanceKey.split(":");
    const ata = getAssociatedTokenAddressSync(new PublicKey(mint), new PublicKey(owner), true);
    let live = true;
    connection.getTokenAccountBalance(ata, "confirmed").then(
      (result) => live && setBalanceState({ key: balanceKey, value: BigInt(result.value.amount) }),
      () => live && setBalanceState({ key: balanceKey, value: 0n }),
    );
    return () => {
      live = false;
    };
  }, [connection, balanceKey, balanceVersion]);
  const privateBalance = balanceState?.key === balanceKey ? balanceState.value : null;

  const hasDebt = Boolean(credit && credit.debt > 0n);
  const clockOffset = useChainOffset(connection, hasDebt);
  const now = useNow(hasDebt) + clockOffset;

  const [progress, setProgress] = useState<Progress>(null);
  const [secondLineState, setSecondLineState] = useState<(SecondLineResult & { key: string }) | null>(null);
  const secondLine = secondLineState && secondLineState.key === nullifierHex ? secondLineState : null;
  const [secondAttempts, setSecondAttempts] = useState(0);

  const record = (entry: Omit<Activity, "at">, owner: string | null = commitment) => {
    if (!owner) return;
    const key = activityKey(owner);
    const next = [{ ...entry, at: Math.floor(Date.now() / 1000) }, ...parseActivity(readLocal(key))].slice(0, 30);
    writeLocal(key, JSON.stringify(next));
  };

  const reloadLine = () => {
    setCreditVersion((v) => v + 1);
    setBalanceVersion((v) => v + 1);
  };

  const refresh = () => {
    setGroupVersion((v) => v + 1);
    reloadLine();
  };

  const createIdentity = async (): Promise<Identity> => {
    if (!walletAddress || !signMessage) throw new Error("This wallet cannot sign messages. Try Phantom, Solflare or Backpack.");
    const signature = await signMessage(IDENTITY_MESSAGE);
    const made = identityFromSignature(signature);
    writeLocal(identityKey(walletAddress), made.export());
    return made;
  };

  const register = async (identity: Identity, idNumber: string) => {
    if (!publicKey || !signTransaction) throw new Error("Connect a wallet first");
    const { tx } = await postJson<{ tx: string }>("/api/register", {
      wallet: publicKey.toBase58(),
      idNumber,
      commitment: identity.commitment.toString(),
    });
    const signed = await signTransaction(Transaction.from(decodeBase64(tx)));
    const signature = await connection.sendRawTransaction(signed.serialize());
    await connection.confirmTransaction(signature, "confirmed");
    await postJson("/api/root/sync");
    record({ kind: "register", label: "ID verified, once", signature }, identity.commitment.toString());
  };

  /**
   * Proves membership for pseudonym `index` of `identity` and sends open_credit through the relayer.
   * A stale root (the chain has not posted the newest member list yet) is retried after a short wait,
   * up to four attempts; any other failure is thrown at once.
   */
  const proveAndOpen = async (identity: Identity, index: number) => {
    for (let attempt = 1; ; attempt++) {
      try {
        return await proveAndOpenOnce(identity, index);
      } catch (error) {
        if (attempt >= 4 || !isStaleRoot(error)) throw error;
        await new Promise((resolve) => setTimeout(resolve, 1500 * attempt));
      }
    }
  };

  /** One attempt of `proveAndOpen`: sync the root, rebuild the group, prove, and relay. */
  const proveAndOpenOnce = async (identity: Identity, index: number) => {
    setProgress({ phase: "syncing" });
    await postJson("/api/root/sync");
    const fresh = await fetchGroup();
    setGroupState({ data: fresh, error: null });
    const target = pseudonymOf(identity, index);
    setProgress({ phase: "proving" });
    const { proveCredit } = await import("@/lib/zk/prove");
    const made = await proveCredit(identity, fresh.commitments.map(BigInt), target.publicKey.toBytes());
    setProgress({ phase: "sending", provingMs: made.provingMs });
    const tx = new Transaction().add(
      ComputeBudgetProgram.setComputeUnitLimit({ units: 250_000 }),
      openCreditIx({ payer: new PublicKey(fresh.relayer), pseudonym: target.publicKey, ...made }),
    );
    const sent = await relay(connection, fresh.relayer, tx, [target]);
    return { ...sent, pseudonym: target.publicKey.toBase58(), provingMs: made.provingMs };
  };

  /**
   * The whole setup behind one button: sign to derive the identity, verify the ID once, then prove
   * and open the line. Each part is skipped when it is already done, so a returning user on a new
   * device only signs, and a failed run resumes where it stopped.
   */
  const getCreditLine = async (idNumber: string | null) => {
    try {
      setProgress({ phase: "signing" });
      const identity = currentIdentity ?? (await createIdentity());
      const owner = identity.commitment.toString();
      const members = (await fetchGroup()).commitments;
      if (!members.includes(owner)) {
        if (!idNumber) throw new Error("Enter your ID number to verify once.");
        setProgress({ phase: "verifying" });
        await register(identity, idNumber);
      }
      const existing = await connection.getAccountInfo(creditPda(be32(nullifierOf(identity))), "confirmed");
      if (!existing) {
        const opened = await proveAndOpen(identity, 0);
        record(
          { kind: "open", label: `Anuma ID created (private check took ${(opened.provingMs / 1000).toFixed(1)} s)`, signature: opened.signature },
          owner,
        );
      }
      refresh();
    } finally {
      setProgress(null);
    }
  };

  const trySecondLine = async () => {
    if (!currentIdentity || !nullifierHex) return;
    const index = Math.max(pseudonymIndex, 0) + 1 + secondAttempts;
    setSecondAttempts((n) => n + 1);
    setSecondLineState(null);
    const target = pseudonymOf(currentIdentity, index).publicKey.toBase58();
    try {
      await proveAndOpen(currentIdentity, index);
      setSecondLineState({
        key: nullifierHex,
        pseudonym: target,
        refused: false,
        message: "The program accepted a second line. This should not happen.",
      });
    } catch (error) {
      if (!isExistingLine(error)) throw error;
      setSecondLineState({
        key: nullifierHex,
        pseudonym: target,
        refused: true,
        message: "You already have an Anuma ID. The private check passed, but it showed the same person. A new wallet does not make a new person.",
      });
    } finally {
      setProgress(null);
    }
  };

  const parseInvoice = (link: string): TransferRequest => {
    const request = parseTransferRequest(link, USDC_DECIMALS);
    if (group && request.splToken.toBase58() !== group.usdcMint) throw new Error("This payment link asks for a different token than mUSDC");
    if (request.amount <= 0n) throw new Error("This payment link has no amount to pay");
    return request;
  };

  /**
   * Pays a store from the lender pool. `count` is the tenor in months: 1 is one payment after a
   * month; 3, 6 or 12 split the loan into monthly installments, with the relayer paying the Plan's rent once.
   */
  const payInvoice = async (request: TransferRequest, count = 1) => {
    if (!group || !credit || !pseudonym) throw new Error("Open a credit line first");
    const merchantToken = getAssociatedTokenAddressSync(request.splToken, request.recipient, true);
    if (!(await connection.getAccountInfo(merchantToken))) throw new Error("This store cannot receive mUSDC yet");
    const line = { pseudonym: pseudonym.publicKey, credit: creditPda(credit.nullifier), merchantToken, amount: request.amount, references: request.references };
    const tx = new Transaction().add(count > 1 ? borrowInInstallmentsIx({ ...line, payer: new PublicKey(group.relayer), count }) : borrowIx(line));
    const { signature } = await relay(connection, group.relayer, tx, [pseudonym]);
    const what = `${request.label ?? "a store"}${request.message ? `: ${request.message}` : ""}`;
    record({ kind: "pay", label: count > 1 ? `Paid ${what} over ${count} months` : `Paid ${what}`, signature });
    reloadLine();
  };

  /**
   * Borrows cash with no collateral: the same loan as a store payment, paid to `recipient`'s mUSDC
   * account, or to the private wallet when no recipient is given. `count` is the tenor in months: 1 is
   * paid back in full after a month; 3, 6 or 12 split it into monthly installments. When the receiving account does not exist
   * yet, the relayer pays its rent in the same transaction.
   */
  const getCash = async (amount: bigint, recipient: PublicKey | null, count = 1) => {
    if (!group || !credit || !pseudonym) throw new Error("Get your Anuma ID first");
    const owner = recipient ?? pseudonym.publicKey;
    const mint = new PublicKey(group.usdcMint);
    const target = getAssociatedTokenAddressSync(mint, owner, true);
    const tx = new Transaction();
    if (!(await connection.getAccountInfo(target, "confirmed"))) {
      tx.add(createAssociatedTokenAccountIdempotentInstruction(new PublicKey(group.relayer), target, owner, mint));
    }
    const line = { pseudonym: pseudonym.publicKey, credit: creditPda(credit.nullifier), merchantToken: target, amount };
    tx.add(count > 1 ? borrowInInstallmentsIx({ ...line, payer: new PublicKey(group.relayer), count }) : borrowIx(line));
    const { signature } = await relay(connection, group.relayer, tx, [pseudonym]);
    const where = recipient ? shortKey(owner.toBase58(), 4, 4) : "your private wallet";
    record({ kind: "cash", label: `Got ${formatUsdc(amount)} mUSDC cash to ${where}${count > 1 ? `, paid back over ${count} months` : ""}`, signature });
    reloadLine();
  };

  /**
   * The private wallet's mUSDC account, topped up first when it holds less than `need`. On devnet
   * the wallet holds no real money, so the demo faucet fills it; the user sees one action.
   */
  const fundedPayerToken = async (need: bigint) => {
    if (!group || !pseudonym) throw new Error("Open a credit line first");
    const payerToken = getAssociatedTokenAddressSync(new PublicKey(group.usdcMint), pseudonym.publicKey, true);
    const balance = await connection.getTokenAccountBalance(payerToken, "confirmed").then(
      (result) => BigInt(result.value.amount),
      () => 0n,
    );
    if (balance < need) {
      const { signature } = await postJson<{ signature: string }>("/api/faucet", { owner: pseudonym.publicKey.toBase58() });
      record({ kind: "faucet", label: "Demo funds added to your private wallet", signature });
    }
    return payerToken;
  };

  /** Repays the whole debt of a single-payment loan from the private wallet. */
  const repay = async () => {
    if (!group || !credit || !pseudonym) throw new Error("Open a credit line first");
    const payerToken = await fundedPayerToken(credit.debt);
    const tx = new Transaction().add(repayIx({ payer: pseudonym.publicKey, credit: creditPda(credit.nullifier), payerToken, amount: credit.debt }));
    const { signature } = await relay(connection, group.relayer, tx, [pseudonym]);
    record({ kind: "repay", label: `Repaid ${formatUsdc(credit.debt)} mUSDC`, signature });
    reloadLine();
  };

  /**
   * Pays installments of the open plan: one, or `count` in a single transaction to pay off the rest.
   * Each `pay_installment` instruction pays the next one, so the program keeps the schedule and the
   * on-time rule; the last one clears the debt.
   */
  const payInstallments = async (count: number) => {
    if (!group || !credit || !pseudonym || !plan) throw new Error("No open installment plan");
    const due = count >= plan.remaining ? credit.debt : plan.installment * BigInt(count);
    const payerToken = await fundedPayerToken(due);
    const lineKey = creditPda(credit.nullifier);
    const tx = new Transaction().add(...Array.from({ length: count }, () => payInstallmentIx({ payer: pseudonym.publicKey, credit: lineKey, payerToken })));
    const { signature } = await relay(connection, group.relayer, tx, [pseudonym]);
    const label =
      count >= plan.remaining ? `Paid off the rest: ${formatUsdc(due)} mUSDC` : `Paid installment ${plan.count - plan.remaining + 1} of ${plan.count}: ${formatUsdc(due)} mUSDC`;
    record({ kind: "repay", label, signature });
    reloadLine();
  };

  /**
   * Sends mUSDC from the private wallet to `recipient` with TransferChecked. The relayer pays the fee,
   * and the recipient's token account rent when it has none, so the private wallet needs no SOL.
   */
  const sendFromPrivate = async (amount: bigint, recipient: PublicKey) => {
    if (!group || !pseudonym) throw new Error("Get your Anuma ID first");
    const mint = new PublicKey(group.usdcMint);
    const source = getAssociatedTokenAddressSync(mint, pseudonym.publicKey, true);
    const target = getAssociatedTokenAddressSync(mint, recipient, true);
    const tx = new Transaction();
    if (!(await connection.getAccountInfo(target, "confirmed"))) {
      tx.add(createAssociatedTokenAccountIdempotentInstruction(new PublicKey(group.relayer), target, recipient, mint));
    }
    tx.add(createTransferCheckedInstruction(source, mint, target, pseudonym.publicKey, amount, USDC_DECIMALS));
    const { signature } = await relay(connection, group.relayer, tx, [pseudonym]);
    record({ kind: "send", label: `Sent ${formatUsdc(amount)} mUSDC to ${shortKey(recipient.toBase58(), 4, 4)}`, signature });
    reloadLine();
  };

  const markDefault = async () => {
    if (!group || !credit) return;
    const tx = new Transaction().add(markDefaultIx({ credit: creditPda(credit.nullifier) }));
    const { signature } = await relay(connection, group.relayer, tx, []);
    record({ kind: "default", label: "Line marked as defaulted", signature });
    reloadLine();
  };

  return {
    wallet,
    walletAddress,
    group,
    groupError: groupState.error,
    identity: currentIdentity,
    registered,
    memberIndex,
    credit,
    pseudonym,
    idAddress,
    privateBalance,
    plan,
    activity,
    progress,
    secondLine,
    now,
    clockOffset,
    actions: { refresh, getCreditLine, trySecondLine, parseInvoice, payInvoice, getCash, repay, payInstallments, sendFromPrivate, markDefault },
  };
}

export type CreditState = ReturnType<typeof useCredit>;
