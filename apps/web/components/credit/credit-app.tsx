"use client";

import { formatSeconds, formatUsdc } from "@/lib/format";
import { Notice, Skeleton } from "../ui";
import { ActivityList } from "./activity-list";
import { CreditCard, LineSummary } from "./credit-card";
import { LineActions } from "./line-actions";
import { limitLadder, lineStatus, tierOf } from "./line-status";
import { Onboarding } from "./onboarding";
import { PrivacyBoundary } from "./privacy-boundary";
import { PrivateWallet } from "./private-wallet";
import { SafetyChecks } from "./safety-checks";
import { useCredit } from "./use-credit";

const toHex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
const whole = (units: string) => formatUsdc(units).replace(/\.00$/, "");

/** The borrower surface: onboarding until an Anuma ID exists, then the ID card, its state, uses and proofs. */
export function CreditApp() {
  const state = useCredit();
  const { group, groupError, identity, registered, credit, pseudonym, idAddress, walletAddress, now, activity } = state;
  const loadingLine = Boolean(identity && registered && credit === undefined);
  const status = credit && group ? lineStatus(credit, BigInt(group.graceSecs), now) : null;
  const tier = credit && group ? tierOf(credit.limit, limitLadder(BigInt(group.startLimit), BigInt(group.maxUnsecuredLimit))) : 1;

  return (
    <div className="flex flex-col gap-10">
      <header className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-ink md:text-4xl">{credit ? "Your Anuma ID" : "Get your Anuma ID"}</h1>
          <p className="mt-2 max-w-xl text-body text-ink-2">One anonymous credit identity. Pay later or get cash, with no collateral.</p>
        </div>
        {group && (
          <ul aria-label="Credit terms" className="flex flex-wrap gap-2 text-caption text-ink-2">
            {[
              `No collateral`,
              `1 or 3 months: no fee`,
              `Tier 1 starts at ${whole(group.startLimit)} mUSDC`,
              `Up to ${whole(group.maxUnsecuredLimit)} mUSDC`,
              `Devnet: 1 month = ${formatSeconds(Number(group.loanTermSecs))}`,
            ].map((term) => (
              <li key={term} className="rounded-full bg-bg px-3 py-1.5 ring-1 ring-line">
                {term}
              </li>
            ))}
          </ul>
        )}
      </header>

      {groupError && (
        <Notice tone="danger" title="Cannot reach the Anuma program">
          {groupError}
        </Notice>
      )}

      {credit && group && status && idAddress && (
        <section aria-label="Your Anuma ID" className="grid items-center gap-10 lg:grid-cols-[minmax(0,28rem)_minmax(0,1fr)] lg:gap-14">
          <CreditCard credit={credit} status={status} idAddress={idAddress} tier={tier} />
          <LineSummary
            credit={credit}
            status={status}
            idAddress={idAddress}
            startLimit={BigInt(group.startLimit)}
            maxLimit={BigInt(group.maxUnsecuredLimit)}
            graceSecs={BigInt(group.graceSecs)}
            now={now}
          />
        </section>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-6">
          {credit && group && status ? (
            <>
              {pseudonym ? (
                <LineActions state={state} status={status} />
              ) : (
                <Notice tone="warn" title="Private wallet not found">
                  This Anuma ID was opened from a private wallet this browser cannot find. Connect the wallet you used to create it.
                </Notice>
              )}
              <SafetyChecks state={state} status={status} />
            </>
          ) : loadingLine ? (
            <div aria-busy className="grid items-center gap-10 lg:grid-cols-[minmax(0,28rem)_minmax(0,1fr)]">
              <span className="aspect-[1.586] w-full max-w-[28rem] animate-pulse rounded-object bg-surface-2" />
              <div className="flex flex-col gap-3">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-12 w-56" />
                <Skeleton className="h-4 w-full" />
              </div>
            </div>
          ) : (
            <Onboarding state={state} />
          )}
        </div>

        <aside className="flex min-w-0 flex-col gap-6">
          {credit && <PrivateWallet state={state} />}
          <PrivacyBoundary
            pseudonym={credit?.pseudonym.toBase58()}
            nullifierHex={credit ? toHex(credit.nullifier) : undefined}
            walletAddress={walletAddress}
            memberCount={group?.commitments.length}
          />
          {identity && <ActivityList items={activity} />}
        </aside>
      </div>
    </div>
  );
}
