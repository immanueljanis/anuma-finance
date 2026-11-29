"use client";

import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { PublicKey, Transaction } from "@solana/web3.js";
import { Check, Coins, Gavel, Landmark, Wallet } from "lucide-react";
import { useEffect, useState } from "react";
import { fetchGroup, getJson, postJson, relay, relayWithWallet } from "@/lib/anuma/browser";
import { depositIx, markDefaultIx } from "@/lib/anuma/program";
import { useChainOffset, useNow } from "@/lib/clock";
import { formatSeconds, formatUsdc, shortKey } from "@/lib/format";
import { parseUnits } from "@/lib/solana-pay";
import Link from "next/link";
import { limitLadder, lineStatus, tierOf, type LineStatus } from "../credit/line-status";
import { useAction } from "../credit/use-action";
import { Button, Field, Notice, Panel, Pill, Skeleton, inputClass } from "../ui";

type PoolLine = { address: string; pseudonym: string; limit: string; debt: string; dueTs: number; repaidCount: number; defaulted: boolean };
type PoolState = {
  vault: string;
  vaultBalance: string;
  usdcMint: string;
  startLimit: string;
  maxUnsecuredLimit: string;
  graceSecs: string;
  memberCount: number;
  lines: PoolLine[];
};

const SEVERITY: Record<LineStatus["key"], number> = { "past-grace": 0, overdue: 1, open: 2, ready: 3, defaulted: 4 };

function usePool() {
  const [version, setVersion] = useState(0);
  const [state, setState] = useState<{ data: PoolState | null; error: string | null }>({ data: null, error: null });
  useEffect(() => {
    let live = true;
    const load = () =>
      getJson<PoolState>("/api/pool").then(
        (data) => live && setState({ data, error: null }),
        (error) => live && setState((s) => ({ ...s, error: error instanceof Error ? error.message : String(error) })),
      );
    void load();
    const timer = setInterval(load, 6000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [version]);
  return { ...state, reload: () => setVersion((v) => v + 1) };
}

function Stat({ label, value, unit }: { label: string; value: string | null; unit?: string }) {
  return (
    <div className="min-w-0 px-5 py-4">
      <dt className="text-caption text-muted">{label}</dt>
      <dd className="mt-1 flex items-baseline gap-1.5">
        {value === null ? <Skeleton className="h-6 w-20" /> : <span className="text-2xl font-semibold tracking-tight tabular text-ink">{value}</span>}
        {unit && value !== null && <span className="text-small text-muted">{unit}</span>}
      </dd>
    </div>
  );
}

function Deposit({ usdcMint, onDone }: { usdcMint: string; onDone: () => void }) {
  const { connection } = useConnection();
  const { publicKey, signTransaction } = useWallet();
  const { setVisible } = useWalletModal();
  const [amount, setAmount] = useState("100");
  const [balance, setBalance] = useState<{ key: string; value: bigint } | null>(null);
  const [version, setVersion] = useState(0);
  const owner = publicKey?.toBase58() ?? null;

  useEffect(() => {
    if (!owner) return;
    const ata = getAssociatedTokenAddressSync(new PublicKey(usdcMint), new PublicKey(owner), true);
    let live = true;
    connection.getTokenAccountBalance(ata, "confirmed").then(
      (r) => live && setBalance({ key: owner, value: BigInt(r.value.amount) }),
      () => live && setBalance({ key: owner, value: 0n }),
    );
    return () => {
      live = false;
    };
  }, [connection, owner, usdcMint, version]);
  const held = owner && balance?.key === owner ? balance.value : null;
  const empty = held === 0n;

  let units: bigint | null = null;
  let amountError: string | undefined;
  try {
    units = parseUnits(amount.trim() || "0", 6);
    if (units <= 0n) amountError = "Enter an amount above zero";
    else if (held !== null && !empty && units > held) amountError = `More than this wallet holds (${formatUsdc(held)} mUSDC)`;
  } catch (error) {
    amountError = error instanceof Error ? error.message : String(error);
  }

  const fund = useAction(async () => {
    if (!owner) return;
    await postJson("/api/faucet", { owner });
    setVersion((v) => v + 1);
  });
  const deposit = useAction(async () => {
    if (!publicKey || !signTransaction || !units) return;
    const group = await fetchGroup();
    const lenderToken = getAssociatedTokenAddressSync(new PublicKey(usdcMint), publicKey, true);
    await relayWithWallet(connection, group.relayer, new Transaction().add(depositIx({ lender: publicKey, lenderToken, amount: units })), signTransaction);
    setVersion((v) => v + 1);
    onDone();
  });

  if (!owner) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="text-small text-ink-2">Connect a wallet to add liquidity. The relayer pays the fee, so the wallet needs mock USDC but no SOL.</p>
        <Button icon={<Wallet aria-hidden className="size-4" />} onClick={() => setVisible(true)}>
          Connect wallet
        </Button>
      </div>
    );
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!amountError) void deposit.run();
      }}
    >
      <p className="text-small text-ink-2">
        Wallet balance: <span className="font-medium tabular text-ink">{held === null ? "…" : `${formatUsdc(held)} mUSDC`}</span>
      </p>
      <Field
        id="deposit-amount"
        label="Amount (mUSDC)"
        error={amount ? amountError : undefined}
        hint={empty ? "This wallet holds no mock USDC yet. Get 100 test mUSDC first, then deposit." : undefined}
      >
        <input
          id="deposit-amount"
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          aria-invalid={Boolean(amount && amountError)}
          aria-describedby={amountError ? "deposit-amount-error" : empty ? "deposit-amount-hint" : undefined}
          className={`${inputClass} tabular`}
        />
      </Field>
      <div className="flex flex-wrap gap-3">
        <Button
          type="submit"
          variant={empty ? "secondary" : "primary"}
          icon={<Landmark aria-hidden className="size-4" />}
          disabled={Boolean(amountError) || empty || held === null}
          busy={deposit.busy}
          busyLabel="Depositing"
        >
          Deposit
        </Button>
        <Button variant={empty ? "primary" : "secondary"} icon={<Coins aria-hidden className="size-4" />} busy={fund.busy} busyLabel="Minting" onClick={() => void fund.run()}>
          Get 100 test mUSDC
        </Button>
      </div>
      {[deposit.error, fund.error].filter(Boolean).map((m) => (
        <Notice key={m} tone="danger">
          {m}
        </Notice>
      ))}
    </form>
  );
}

function MarkDefault({ line, onDone }: { line: PoolLine; onDone: () => void }) {
  const { connection } = useConnection();
  const action = useAction(async () => {
    const group = await fetchGroup();
    await relay(connection, group.relayer, new Transaction().add(markDefaultIx({ credit: new PublicKey(line.address) })), []);
    onDone();
  });
  return (
    <div className="flex flex-col items-end gap-1">
      <Button variant="danger" size="sm" icon={<Gavel aria-hidden className="size-3.5" />} busy={action.busy} busyLabel="Marking" onClick={() => void action.run()}>
        Mark default
      </Button>
      {action.error && <span className="max-w-48 text-right text-caption text-danger">{action.error}</span>}
    </div>
  );
}

/** Lender view: liquidity, deposits, and the public ledger of Anuma IDs, each linked to its public record. */
export function PoolApp() {
  const { data, error, reload } = usePool();
  const lines = data?.lines ?? [];
  const { connection } = useConnection();
  const openLoans = lines.some((l) => l.debt !== "0" && !l.defaulted);
  const now = useNow(openLoans) + useChainOffset(connection, openLoans);
  const grace = BigInt(data?.graceSecs ?? "0");
  const ladder = data ? limitLadder(BigInt(data.startLimit), BigInt(data.maxUnsecuredLimit)) : [];
  const rows = lines
    .map((line) => ({ line, status: lineStatus({ debt: BigInt(line.debt), dueTs: BigInt(line.dueTs), defaulted: line.defaulted }, grace, now) }))
    .sort((a, b) => SEVERITY[a.status.key] - SEVERITY[b.status.key] || Number(BigInt(b.line.limit) - BigInt(a.line.limit)));
  const outstanding = lines.reduce((sum, l) => sum + BigInt(l.debt), 0n);
  const defaulted = lines.filter((l) => l.defaulted).length;

  return (
    <div className="flex flex-col gap-10">
      <header className="max-w-2xl">
        <h1 className="text-3xl font-semibold tracking-tight text-ink md:text-4xl">Lending pool</h1>
        <p className="mt-2 text-body text-ink-2">Every Anuma ID belongs to one verified person. None of them says which one, so you lend on repayment behavior.</p>
      </header>

      {error && (
        <Notice tone="danger" title="Cannot load the pool">
          {error}
        </Notice>
      )}

      <dl className="grid grid-cols-2 divide-line rounded-panel bg-bg shadow-[var(--shadow-raise)] ring-1 ring-line sm:grid-cols-4 sm:divide-x [&>*:nth-child(-n+2)]:border-b [&>*:nth-child(-n+2)]:border-line sm:[&>*:nth-child(-n+2)]:border-b-0">
        <Stat label="Vault liquidity" value={data ? formatUsdc(data.vaultBalance) : null} unit="mUSDC" />
        <Stat label="Outstanding" value={data ? formatUsdc(outstanding) : null} unit="mUSDC" />
        <Stat label="Anuma IDs" value={data ? String(lines.length) : null} unit={data ? `of ${data.memberCount} verified` : undefined} />
        <Stat label="Defaulted" value={data ? String(defaulted) : null} unit={data ? "IDs" : undefined} />
      </dl>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_23rem]">
        <Panel className="min-w-0" title="Anuma IDs" description="Public on Solana. Open an ID to see its full record. Sorted by what needs attention first.">
          {!data ? (
            <div className="flex flex-col gap-3">
              <Skeleton className="h-5 w-full" />
              <Skeleton className="h-5 w-full" />
              <Skeleton className="h-5 w-2/3" />
            </div>
          ) : rows.length === 0 ? (
            <p className="text-small text-muted">No Anuma IDs yet. The first one appears here as soon as a verified person creates it on the My ID page.</p>
          ) : (
            <div className="-mx-5 overflow-x-auto">
              <table className="w-full min-w-[44rem] text-left text-small">
                <thead>
                  <tr className="border-b border-line text-caption text-muted">
                    <th scope="col" className="px-5 pb-2.5 font-medium">Anuma ID</th>
                    <th scope="col" className="px-3 pb-2.5 font-medium">Tier</th>
                    <th scope="col" className="px-3 pb-2.5 text-right font-medium">Limit</th>
                    <th scope="col" className="px-3 pb-2.5 text-right font-medium">Open debt</th>
                    <th scope="col" className="px-3 pb-2.5 font-medium">Due</th>
                    <th scope="col" className="px-3 pb-2.5 text-right font-medium">On-time repayments</th>
                    <th scope="col" className="px-5 pb-2.5 text-right font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {rows.map(({ line, status }) => (
                    <tr key={line.address} className="align-middle">
                      <td className="px-5 py-3">
                        <Link href={`/id/${line.address}`} className="font-mono text-small whitespace-nowrap text-ink underline-offset-2 hover:underline" title={line.address}>
                          {shortKey(line.address, 4, 4)}
                        </Link>
                      </td>
                      <td className="px-3 py-3 text-ink-2 tabular">{line.defaulted ? "–" : `T${tierOf(BigInt(line.limit), ladder)}`}</td>
                      <td className="px-3 py-3 text-right tabular text-ink">{formatUsdc(line.limit)}</td>
                      <td className="px-3 py-3 text-right tabular text-ink">{formatUsdc(line.debt)}</td>
                      <td className="px-3 py-3 tabular text-ink-2">
                        {line.debt === "0" ? "–" : now <= line.dueTs ? `in ${formatSeconds(line.dueTs - now)}` : `${formatSeconds(now - line.dueTs)} late`}
                      </td>
                      <td className="px-3 py-3 text-right tabular text-ink-2">{line.repaidCount}</td>
                      <td className="px-5 py-3 text-right">
                        {status.key === "past-grace" ? <MarkDefault line={line} onDone={reload} /> : <Pill tone={status.tone}>{status.label}</Pill>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <aside className="flex min-w-0 flex-col gap-6">
          <Panel title="Add liquidity" description="Deposits fund every pay-later and cash loan, and earn the fee on 6 and 12 month loans.">
            {data ? <Deposit usdcMint={data.usdcMint} onDone={reload} /> : <Skeleton className="h-24 w-full" />}
          </Panel>
          <Panel title="Why anonymous IDs are safe to fund">
            <ul className="flex flex-col gap-3.5 text-small text-ink-2">
              {[
                "Every Anuma ID needs a zero-knowledge proof of a verified person, checked on chain.",
                "One person holds one ID, ever. A defaulter cannot return with a new wallet.",
                "Limits start at Tier 1 and grow only with on-time repayments.",
                "Loans of 6 or 12 months pay 1.93% a month into the pool. 1 and 3 month loans are free for the borrower; a store fee for them comes next.",
                `Anyone can flag a default here once ${data ? formatSeconds(Number(data.graceSecs)) : "the"} of grace has passed.`,
              ].map((point) => (
                <li key={point} className="flex gap-3">
                  <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-ink" />
                  {point}
                </li>
              ))}
            </ul>
          </Panel>
        </aside>
      </div>
    </div>
  );
}
