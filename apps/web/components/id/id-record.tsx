"use client";

import { ArrowRight, EyeOff, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { IdRecord } from "@/app/api/id/[address]/route";
import { ApiError, getJson } from "@/lib/anuma/browser";
import { formatUsdc, shortKey } from "@/lib/format";
import { SYMBOL_PATH } from "../mark";
import { Address, Notice, Panel, Pill, Skeleton, type Tone } from "../ui";

const TONE: Record<IdRecord["status"], Tone> = { ready: "positive", open: "info", overdue: "warn", "past-grace": "danger", defaulted: "danger" };

/**
 * The public record of one Anuma ID, read from `/api/id/[address]`, the same JSON a partner app gets.
 * It shows the tier, limit, repayment history and standing, states what it can never show, and
 * prints the request so a developer can call it.
 */
export function IdRecordView({ address }: { address: string }) {
  const [state, setState] = useState<{ record?: IdRecord; missing?: boolean; error?: string } | null>(null);
  useEffect(() => {
    let live = true;
    getJson<IdRecord>(`/api/id/${encodeURIComponent(address)}`).then(
      (record) => live && setState({ record }),
      (error) => live && setState(error instanceof ApiError && (error.status === 404 || error.status === 400) ? { missing: true } : { error: String(error) }),
    );
    return () => {
      live = false;
    };
  }, [address]);

  if (!state) {
    return (
      <div aria-busy className="flex flex-col gap-4">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }
  if (state.missing) {
    return (
      <Notice tone="warn" title="No Anuma ID at this address">
        Check the link. An Anuma ID address is the account of one verified person&apos;s credit identity on Solana.
      </Notice>
    );
  }
  if (!state.record) {
    return (
      <Notice tone="danger" title="Cannot load this Anuma ID">
        {state.error}
      </Notice>
    );
  }

  const r = state.record;
  const facts: [string, string][] = [
    ["Tier", r.tier === null ? "In default" : `${r.tier} of ${r.tiers}`],
    ["Credit limit", `${formatUsdc(r.limit)} mUSDC`],
    ["On-time repayments", String(r.repaidCount)],
    ["Open loan", r.debt === "0" ? "None" : `${formatUsdc(r.debt)} mUSDC`],
  ];

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="flex items-center gap-2 text-small font-medium text-muted">
            <svg viewBox="0 0 362 187" aria-hidden className="h-3 w-auto text-ink">
              <path fill="currentColor" d={SYMBOL_PATH} />
            </svg>
            Anuma ID
          </p>
          <h1 className="mt-2 font-mono text-2xl font-semibold tracking-tight text-ink md:text-3xl" title={r.address}>
            {shortKey(r.address, 6, 6)}
          </h1>
        </div>
        <div className="flex flex-col items-end gap-1">
          <span className="text-caption text-muted">Public record on Solana</span>
          <Address value={r.address} head={4} tail={4} />
        </div>
      </header>

      <section className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex flex-col gap-6">
          <div className="rounded-panel bg-[linear-gradient(140deg,var(--color-vault-2),var(--color-vault)_60%)] p-7 text-vault-ink shadow-[var(--shadow-object)]">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <p className="flex items-center gap-2 text-lg font-semibold tracking-tight">
                <ShieldCheck aria-hidden className="size-5 text-champagne" />
                Verified person · name unknown
              </p>
              <Pill tone={TONE[r.status]}>{r.standing}</Pill>
            </div>
            <p className="mt-3 max-w-[60ch] text-small text-vault-muted">
              This ID was created by an on-chain zero-knowledge check: its holder passed a one-time ID check, and the proof hides which person they
              are. One person can hold one Anuma ID, so this record cannot be reset with a new wallet.
            </p>
            <dl className="mt-6 grid grid-cols-2 gap-x-8 gap-y-5 sm:grid-cols-4">
              {facts.map(([term, value]) => (
                <div key={term}>
                  <dt className="text-caption text-vault-muted">{term}</dt>
                  <dd className="mt-0.5 text-body font-semibold tabular">{value}</dd>
                </div>
              ))}
            </dl>
          </div>

          <Panel title="For apps" description="Any lender or store can read this record before offering credit.">
            <p className="font-mono text-caption text-ink-2">GET /api/id/{r.address}</p>
            <pre className="mt-3 overflow-x-auto rounded-2xl bg-surface p-4 font-mono text-caption leading-relaxed text-ink ring-1 ring-line">
              {JSON.stringify(r, null, 2)}
            </pre>
          </Panel>
        </div>

        <aside className="flex flex-col gap-6">
          <Panel title="What this page cannot show">
            <ul className="flex flex-col gap-3 text-small text-ink-2">
              {["Name", "Government ID number", "Main wallet"].map((item) => (
                <li key={item} className="flex items-center gap-3">
                  <EyeOff aria-hidden className="size-4 shrink-0 text-muted" />
                  {item}
                </li>
              ))}
            </ul>
            <p className="mt-4 text-caption text-muted">Nothing on chain links this ID to them. The holder decides who gets this link.</p>
          </Panel>
          <Link
            href="/app"
            className="inline-flex items-center justify-between gap-2 rounded-panel bg-bg px-6 py-5 text-small font-medium text-ink shadow-[var(--shadow-raise)] ring-1 ring-line transition-colors hover:bg-surface"
          >
            Get your own Anuma ID
            <ArrowRight aria-hidden className="size-4" />
          </Link>
        </aside>
      </section>
    </div>
  );
}
