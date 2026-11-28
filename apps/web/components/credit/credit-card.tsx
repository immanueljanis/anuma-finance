"use client";

import { Check, Share2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { CreditAccount } from "@/lib/anuma/program";
import { formatSeconds, formatUsdc } from "@/lib/format";
import { SYMBOL_PATH } from "../mark";
import { limitLadder, tierOf, type LineStatus } from "./line-status";

const DOT: Record<LineStatus["key"], string> = {
  ready: "bg-[oklch(0.82_0.1_162)]",
  open: "bg-vault-ink",
  overdue: "bg-[oklch(0.83_0.12_80)]",
  "past-grace": "bg-[oklch(0.72_0.16_30)]",
  defaulted: "bg-[oklch(0.72_0.16_30)]",
};

const trim = (units: bigint) => formatUsdc(units).replace(/\.00$/, "");

/**
 * The Anuma ID as a physical card, the app's one dark object. It prints only what is public on
 * Solana: the ID number (the Credit account address), the tier and the limit. The holder line says
 * what the chain knows about the person: verified, and nothing else.
 */
export function CreditCard({ credit, status, idAddress, tier }: { credit: CreditAccount; status: LineStatus; idAddress: string; tier: number }) {
  return (
    <article
      aria-label="Your Anuma ID"
      className={`relative isolate aspect-[1.586] w-full max-w-[28rem] overflow-hidden rounded-object bg-[linear-gradient(140deg,var(--color-vault-2),var(--color-vault)_55%,oklch(0.19_0.02_252))] p-6 text-vault-ink shadow-[var(--shadow-object)] transition-[filter] duration-500 sm:p-7 ${
        credit.defaulted ? "grayscale-[0.85]" : ""
      }`}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute -top-1/2 -left-1/3 -z-10 h-full w-[160%] -rotate-12 bg-[radial-gradient(closest-side,oklch(1_0_0/0.11),transparent)]"
      />
      <div className="flex h-full flex-col justify-between">
        <div className="flex items-start justify-between gap-4">
          <span className="flex items-center gap-2 text-lg font-semibold tracking-tight">
            <svg viewBox="0 0 362 187" aria-hidden className="h-3.5 w-auto text-champagne">
              <path fill="currentColor" d={SYMBOL_PATH} />
            </svg>
            Anuma ID
          </span>
          <span className="inline-flex h-7 items-center gap-2 rounded-full bg-white/10 px-3 text-caption font-medium ring-1 ring-white/15">
            <span aria-hidden className={`size-1.5 rounded-full ${DOT[status.key]}`} />
            {status.label}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span
            aria-hidden
            className="h-8 w-11 rounded-md bg-[linear-gradient(135deg,oklch(0.92_0.018_85),oklch(0.76_0.022_85))] shadow-[inset_0_0_0_1px_oklch(0_0_0/0.12)]"
          />
          <span className="text-small font-semibold tracking-tight text-champagne">{credit.defaulted ? "In default" : `Tier ${tier}`}</span>
        </div>
        <div>
          <p className="font-mono text-small tracking-[0.2em] text-vault-ink/90 sm:text-base" title={`Anuma ID ${idAddress}`}>
            •••• •••• •••• {idAddress.slice(-4)}
          </p>
          <div className="mt-3 flex items-end justify-between gap-4">
            <div>
              <p className="text-caption text-vault-muted">Holder</p>
              <p className="text-small font-medium">Verified, unnamed</p>
            </div>
            <div className="text-right">
              <p className="text-caption text-vault-muted">Limit</p>
              <p className="text-small font-medium tabular">{formatUsdc(credit.limit)} mUSDC</p>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

/** Copies the public link of this ID and opens it, so the holder can hand it to a partner. */
function ShareId({ idAddress }: { idAddress: string }) {
  const [copied, setCopied] = useState(false);
  const href = `/id/${idAddress}`;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Link
        href={href}
        target="_blank"
        onClick={() => {
          void navigator.clipboard
            ?.writeText(new URL(href, window.location.origin).toString())
            .then(() => setCopied(true))
            .catch(() => undefined);
        }}
        className="inline-flex h-10 items-center gap-2 rounded-full bg-bg px-4.5 text-small font-medium text-ink ring-1 ring-line-strong transition-colors duration-150 hover:bg-surface-2"
      >
        {copied ? <Check aria-hidden className="size-4" /> : <Share2 aria-hidden className="size-4" />}
        Share my ID
      </Link>
      <span className="text-caption text-muted" role="status">
        {copied ? "Link copied. Anyone with it sees your record, never your name." : "A public page with your record, never your name."}
      </span>
    </div>
  );
}

/**
 * The state of the ID beside the card: one headline figure that changes with the situation
 * (available, to repay, in default), the tier and details below it, the tier ladder, and sharing.
 */
export function LineSummary({
  credit,
  status,
  idAddress,
  startLimit,
  maxLimit,
  graceSecs,
  now,
}: {
  credit: CreditAccount;
  status: LineStatus;
  idAddress: string;
  startLimit: bigint;
  maxLimit: bigint;
  graceSecs: bigint;
  now: number;
}) {
  const ladder = limitLadder(startLimit, maxLimit);
  const tier = tierOf(credit.limit, ladder);
  const nextLimit = ladder[tier];
  const due = Number(credit.dueTs);
  const grace = Number(graceSecs);

  const headline =
    status.key === "defaulted"
      ? { label: "In default", value: credit.debt }
      : credit.debt > 0n
        ? { label: "To repay", value: credit.debt }
        : { label: "Available to use", value: credit.limit };

  const dueText =
    credit.debt === 0n
      ? "No open loan"
      : now <= due
        ? `In ${formatSeconds(due - now)}`
        : now <= due + grace
          ? `Grace ends in ${formatSeconds(due + grace - now)}`
          : `${formatSeconds(now - due)} late`;

  return (
    <div className="flex min-w-0 flex-col gap-7">
      <div>
        <p className="text-small text-muted">{headline.label}</p>
        <p className="mt-1 flex items-baseline gap-2">
          <span className="text-5xl font-semibold tracking-tight text-ink tabular">{formatUsdc(headline.value)}</span>
          <span className="text-body text-muted">mUSDC</span>
        </p>
      </div>

      <dl className="grid grid-cols-2 gap-x-8 gap-y-4">
        {[
          ["Tier", credit.defaulted ? "In default" : `${tier} of ${ladder.length}`],
          ["Due", dueText],
          ["On-time repayments", String(credit.repaidCount)],
          ["Next tier", credit.defaulted ? "None" : nextLimit ? `Tier ${tier + 1} at ${trim(nextLimit)} mUSDC` : "Top tier reached"],
        ].map(([term, value]) => (
          <div key={term}>
            <dt className="text-caption text-muted">{term}</dt>
            <dd className="mt-0.5 text-small font-medium text-ink tabular">{value}</dd>
          </div>
        ))}
      </dl>

      <div>
        <ol aria-label="Tier ladder" className="flex gap-1.5">
          {ladder.map((step, i) => (
            <li key={step.toString()} className="flex flex-1 flex-col gap-1.5">
              <span aria-hidden className={`h-1 rounded-full ${i < tier ? "bg-ink" : "bg-line"}`} />
              <span className={`text-caption tabular ${i === tier - 1 ? "font-medium text-ink" : "text-muted"}`}>
                T{i + 1} · {trim(step)}
                <span className="sr-only">{i < tier ? " reached" : " not reached"}</span>
              </span>
            </li>
          ))}
        </ol>
        <p className="mt-2 text-caption text-muted">Each on-time repayment moves you up one tier and raises your limit by half.</p>
      </div>

      <ShareId idAddress={idAddress} />
    </div>
  );
}
