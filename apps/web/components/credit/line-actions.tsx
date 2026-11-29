"use client";

import { PublicKey } from "@solana/web3.js";
import { ArrowUpRight, Banknote, Check, ClipboardPaste, ReceiptText, RotateCcw, ShoppingBag, Store, X } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { FEE_BPS_PER_MONTH, FREE_MONTHS, TENORS, loanFee } from "@/lib/anuma/program";
import { parseUnits, type TransferRequest } from "@/lib/solana-pay";
import { USDC_DECIMALS, formatSeconds, formatUsdc, shortKey } from "@/lib/format";
import { Button, Field, Notice, Panel, inputClass } from "../ui";
import { splitInstallments, type LineStatus } from "./line-status";
import { useAction } from "./use-action";
import type { CreditState } from "./use-credit";

/** One numbered step of a payment schedule: done, current, or still to come. */
function Step({ n, amount, note, state }: { n: number; amount: bigint; note: string; state: "done" | "current" | "next" }) {
  return (
    <li className="flex flex-1 flex-col items-center gap-1.5 text-center">
      <span
        aria-hidden
        className={`flex size-8 items-center justify-center rounded-full text-caption font-semibold tabular ${
          state === "done" ? "bg-primary text-on-primary" : state === "current" ? "bg-bg text-ink ring-2 ring-primary" : "bg-bg text-muted ring-1 ring-line-strong"
        }`}
      >
        {state === "done" ? <Check className="size-3.5" /> : n}
      </span>
      <span className={`text-small font-semibold tabular ${state === "next" ? "text-ink-2" : "text-ink"}`}>{formatUsdc(amount)}</span>
      <span className="text-caption text-muted">
        {note}
        <span className="sr-only">{state === "done" ? " (paid)" : state === "current" ? " (next)" : ""}</span>
      </span>
    </li>
  );
}

/** One cent of mUSDC in base units; an installment that is not a whole number of cents is shown rounded. */
const CENT = 10n ** BigInt(USDC_DECIMALS - 2);

/** "1 month" or "N months". */
const monthsLabel = (months: number) => (months === 1 ? "1 month" : `${months} months`);

/** The fee of a tenor as the borrower reads it: "No fee", or the total percent over the whole loan. */
function feeLabel(months: number) {
  if (months <= FREE_MONTHS) return "No fee";
  const bps = Number(FEE_BPS_PER_MONTH) * months;
  return `${(bps / 100).toFixed(2)}% fee`;
}

/**
 * Picks the tenor: 1, 3, 6 or 12 months. Each option shows what the borrower pays per month and its
 * fee, and the line below gives the exact total and schedule, split exactly as the program splits the
 * debt. One month is one loan term, so the devnet demo runs a month in minutes.
 */
function PlanChooser({
  amount,
  termSecs,
  value,
  onChange,
  label = "Choose how long to pay",
}: {
  amount: bigint;
  termSecs: number;
  value: number;
  onChange: (months: number) => void;
  label?: string;
}) {
  const fee = loanFee(amount, value);
  const parts = splitInstallments(amount + fee, value);
  const first = parts[0];
  const last = parts[parts.length - 1];
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-small font-medium text-ink">{label}</p>
        <p className="text-caption text-muted">Devnet demo: 1 month = {formatSeconds(termSecs)}</p>
      </div>
      <div role="radiogroup" aria-label={label} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {TENORS.map((months) => {
          const checked = value === months;
          const perMonth = splitInstallments(amount + loanFee(amount, months), months)[0];
          const free = months <= FREE_MONTHS;
          return (
            <button
              key={months}
              type="button"
              role="radio"
              aria-checked={checked}
              onClick={() => onChange(months)}
              className={`flex cursor-pointer flex-col gap-1 rounded-2xl p-3.5 text-left transition-colors duration-150 ${checked ? "bg-bg ring-2 ring-primary" : "bg-surface ring-1 ring-line hover:ring-line-strong"}`}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="font-semibold text-ink">{monthsLabel(months)}</span>
                <span
                  aria-hidden
                  className={`flex size-5 items-center justify-center rounded-full ${checked ? "bg-primary text-on-primary" : "ring-1 ring-line-strong"}`}
                >
                  {checked && <Check className="size-3" />}
                </span>
              </span>
              <span className="text-small text-ink-2 tabular">
                {formatUsdc(perMonth)} {months === 1 ? "once" : "/ month"}
              </span>
              <span className={`w-fit rounded-full px-2 py-0.5 text-caption font-medium ${free ? "bg-positive-soft text-positive" : "bg-surface-2 text-ink-2"}`}>{feeLabel(months)}</span>
            </button>
          );
        })}
      </div>
      <p className="text-caption text-muted tabular">
        {fee === 0n
          ? `You pay back ${formatUsdc(amount)} mUSDC, no fee: `
          : `You pay back ${formatUsdc(amount + fee)} mUSDC: ${formatUsdc(amount)} + ${formatUsdc(fee)} fee to lenders (1.93% a month). `}
        {value === 1
          ? "one payment in 1 month."
          : `${value} monthly payments of ${first % CENT === 0n ? "" : "about "}${formatUsdc(first)}${last !== first ? ` (the last one ${formatUsdc(last)})` : ""}, the first in 1 month.`}
      </p>
    </div>
  );
}

function PayInvoice({ state }: { state: CreditState }) {
  const { credit, group, actions } = state;
  const [link, setLink] = useState("");
  const [pasteError, setPasteError] = useState<string | null>(null);
  const [count, setCount] = useState(3);
  const pay = useAction(actions.payInvoice);

  const parsed = useMemo((): { request?: TransferRequest; error?: string } => {
    if (!link.trim()) return {};
    try {
      return { request: actions.parseInvoice(link) };
    } catch (error) {
      return { error: error instanceof Error ? error.message : String(error) };
    }
  }, [link, actions]);

  const overLimit = Boolean(parsed.request && credit && parsed.request.amount > credit.limit);

  const paste = async () => {
    setPasteError(null);
    try {
      setLink((await navigator.clipboard.readText()).trim());
      pay.setError(null);
    } catch {
      setPasteError("Your browser blocked clipboard access. Paste the link into the field instead.");
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-3">
          {parsed.request ? (
            <p className="text-small font-medium text-ink">You are paying</p>
          ) : (
            <label htmlFor="invoice" className="text-small font-medium text-ink">
              Store payment link
            </label>
          )}
          {link ? (
            <button
              type="button"
              onClick={() => setLink("")}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full px-2 py-1 text-caption font-medium text-muted transition-colors hover:bg-surface-2 hover:text-ink"
            >
              <X aria-hidden className="size-3.5" />
              Clear
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void paste()}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full px-2 py-1 text-caption font-medium text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
            >
              <ClipboardPaste aria-hidden className="size-3.5" />
              Paste
            </button>
          )}
        </div>
        {!parsed.request && (
          <>
            <textarea
              id="invoice"
              rows={2}
              spellCheck={false}
              placeholder="Paste the Solana Pay link from the store's checkout"
              value={link}
              onChange={(e) => {
                setLink(e.target.value);
                pay.setError(null);
              }}
              aria-invalid={Boolean(parsed.error)}
              aria-describedby="invoice-hint"
              className={`${inputClass} h-auto resize-none py-3 font-mono text-caption [word-break:break-all] placeholder:font-sans placeholder:text-small`}
            />
            <p id="invoice-hint" className={`text-caption ${parsed.error || pasteError ? "text-danger" : "text-muted"}`}>
              {parsed.error ?? pasteError ?? (
                <>
                  Any Solana Pay checkout in mUSDC works. The store gets paid in full right away.{" "}
                  <Link href="/merchant" target="_blank" className="inline-flex items-center gap-0.5 font-medium text-ink underline-offset-2 hover:underline">
                    Open the demo store
                    <ArrowUpRight aria-hidden className="size-3" />
                  </Link>
                </>
              )}
            </p>
          </>
        )}
      </div>

      {parsed.request && (
        <div className="animate-fade-up rounded-2xl bg-surface p-5 ring-1 ring-line">
          <div className="flex items-start justify-between gap-4">
            <div className="flex min-w-0 gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-bg text-ink-2 ring-1 ring-line">
                <Store aria-hidden className="size-4" />
              </span>
              <div className="min-w-0">
                <p className="truncate font-medium text-ink">{parsed.request.label ?? "Merchant"}</p>
                <p className="truncate text-small text-muted">{parsed.request.message ?? `To ${shortKey(parsed.request.recipient.toBase58())}`}</p>
              </div>
            </div>
            <p className="text-right">
              <span className="text-2xl font-semibold tracking-tight text-ink tabular">{formatUsdc(parsed.request.amount)}</span>
              <span className="ml-1 text-small text-muted">mUSDC</span>
            </p>
          </div>
          {overLimit && <p className="mt-3 text-small text-danger">This is above your {formatUsdc(credit!.limit)} mUSDC limit.</p>}
        </div>
      )}

      {parsed.request && !overLimit && group && (
        <PlanChooser amount={parsed.request.amount} termSecs={Number(group.loanTermSecs)} value={count} onChange={setCount} />
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button
          size="lg"
          icon={<ReceiptText aria-hidden className="size-4" />}
          disabled={!parsed.request || overLimit}
          busy={pay.busy}
          busyLabel="Paying the store"
          onClick={async () => {
            if (parsed.request && (await pay.run(parsed.request, count))) setLink("");
          }}
        >
          {parsed.request ? `Pay ${formatUsdc(parsed.request.amount)} mUSDC · ${monthsLabel(count)}` : "Pay later"}
        </Button>
        <span className="text-caption text-muted">The store is paid in full now. Pay on time to move up a tier.</span>
      </div>
      {pay.error && <Notice tone="danger">{pay.error}</Notice>}
    </div>
  );
}

/**
 * Cash with no collateral: the amount (up to the limit) goes to the private wallet, or to any Solana
 * address the user types. The same loan rules apply as for a store payment.
 */
function GetCash({ state }: { state: CreditState }) {
  const { credit, group, actions } = state;
  const limit = credit?.limit ?? 0n;
  const [amountText, setAmountText] = useState(() => formatUsdc(limit));
  const [recipientText, setRecipientText] = useState("");
  const [count, setCount] = useState(3);
  const cash = useAction(actions.getCash);

  const amount = useMemo((): { value?: bigint; error?: string } => {
    try {
      const value = parseUnits(amountText, USDC_DECIMALS);
      if (value <= 0n) return { error: "Enter an amount above zero" };
      if (value > limit) return { error: `Your limit is ${formatUsdc(limit)} mUSDC` };
      return { value };
    } catch {
      return { error: "Enter an amount like 12.50" };
    }
  }, [amountText, limit]);

  const recipient = useMemo((): { value: PublicKey | null; error?: string } => {
    if (!recipientText.trim()) return { value: null };
    try {
      return { value: new PublicKey(recipientText.trim()) };
    } catch {
      return { value: null, error: "This is not a Solana address" };
    }
  }, [recipientText]);

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (amount.value && !recipient.error) void cash.run(amount.value, recipient.value, count);
      }}
    >
      <div className="grid gap-5 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)]">
        <Field id="cash-amount" label="Amount (mUSDC)" error={amount.error}>
          <div className="relative">
            <input
              id="cash-amount"
              inputMode="decimal"
              autoComplete="off"
              value={amountText}
              disabled={cash.busy}
              onChange={(e) => setAmountText(e.target.value)}
              aria-invalid={Boolean(amount.error)}
              aria-describedby={amount.error ? "cash-amount-error" : undefined}
              className={`${inputClass} pr-14 tabular`}
            />
            <button
              type="button"
              onClick={() => setAmountText(formatUsdc(limit))}
              className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer rounded-full px-2 py-1 text-caption font-medium text-ink-2 hover:bg-surface-2 hover:text-ink"
            >
              Max
            </button>
          </div>
        </Field>
        <Field
          id="cash-recipient"
          label="Send to"
          hint="Leave empty to keep it in your private wallet. Sending to your main wallet would link it to this ID."
          error={recipient.error}
        >
          <input
            id="cash-recipient"
            autoComplete="off"
            spellCheck={false}
            placeholder="Your private wallet"
            value={recipientText}
            disabled={cash.busy}
            onChange={(e) => setRecipientText(e.target.value)}
            aria-invalid={Boolean(recipient.error)}
            aria-describedby={recipient.error ? "cash-recipient-error" : "cash-recipient-hint"}
            className={`${inputClass} font-mono text-caption placeholder:font-sans placeholder:text-small`}
          />
        </Field>
      </div>
      {amount.value && group && (
        <PlanChooser
          amount={amount.value}
          termSecs={Number(group.loanTermSecs)}
          value={count}
          onChange={setCount}
          label="Choose how long to pay it back"
        />
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="lg" icon={<Banknote aria-hidden className="size-4" />} disabled={!amount.value || Boolean(recipient.error)} busy={cash.busy} busyLabel="Sending cash">
          {amount.value ? `Get ${formatUsdc(amount.value)} mUSDC · ${monthsLabel(count)}` : "Get cash"}
        </Button>
        <span className="text-caption text-muted">No collateral. Pay on time to move up a tier.</span>
      </div>
      {cash.error && <Notice tone="danger">{cash.error}</Notice>}
    </form>
  );
}

const USES = [
  { key: "store", label: "Pay later", icon: ShoppingBag },
  { key: "cash", label: "Get cash", icon: Banknote },
] as const;

/** One credit, two uses: a store payment from a Solana Pay link, or cash to a wallet of choice. */
function UseCredit({ state }: { state: CreditState }) {
  const [use, setUse] = useState<(typeof USES)[number]["key"]>("store");
  return (
    <Panel title="Use your credit" description="Both draw on the same Anuma ID and the same limit. One open loan at a time.">
      <div className="flex flex-col gap-6">
        <div role="group" aria-label="How to use your credit" className="flex w-fit rounded-full bg-surface-2 p-1 ring-1 ring-line">
          {USES.map((item) => {
            const Icon = item.icon;
            const active = use === item.key;
            return (
              <button
                key={item.key}
                type="button"
                aria-pressed={active}
                onClick={() => setUse(item.key)}
                className={`inline-flex cursor-pointer items-center gap-2 rounded-full px-4 py-1.5 text-small font-medium transition-colors duration-150 ${
                  active ? "bg-bg text-ink shadow-sm ring-1 ring-line" : "text-muted hover:text-ink"
                }`}
              >
                <Icon aria-hidden className="size-4" />
                {item.label}
              </button>
            );
          })}
        </div>
        {use === "store" ? <PayInvoice state={state} /> : <GetCash state={state} />}
      </div>
    </Panel>
  );
}

/** Grid columns for a plan's installments: one row up to 4, rows of 6 (3 on a phone) beyond. */
const PLAN_COLUMNS: Record<number, string> = { 1: "grid-cols-1", 2: "grid-cols-2", 3: "grid-cols-3", 4: "grid-cols-4" };

/**
 * The open plan: every installment with its state, then one button for the next installment and one
 * to pay off the rest. The program keeps the schedule; this only shows it.
 */
function Installments({ state }: { state: CreditState }) {
  const { credit, plan, now, actions } = state;
  const one = useAction(actions.payInstallments);
  const rest = useAction(actions.payInstallments);
  if (!credit || !plan) return null;
  const paidCount = plan.count - plan.remaining;
  const amounts = Array.from({ length: plan.count }, (_, i) => (i < plan.count - 1 ? plan.installment : 0n));
  amounts[plan.count - 1] = credit.debt - plan.installment * BigInt(Math.max(plan.remaining - 1, 0));
  const next = plan.remaining === 1 ? credit.debt : plan.installment;
  const due = Number(credit.dueTs);
  const busy = one.busy || rest.busy;

  return (
    <div className="flex flex-col gap-5">
      <ol aria-label="Installments" className={`grid gap-x-2 gap-y-4 rounded-2xl bg-surface p-4 ring-1 ring-line ${PLAN_COLUMNS[plan.count] ?? "grid-cols-3 sm:grid-cols-6"}`}>
        {amounts.map((amount, i) => (
          <Step
            key={i}
            n={i + 1}
            amount={amount}
            state={i < paidCount ? "done" : i === paidCount ? "current" : "next"}
            note={i < paidCount ? "Paid" : i === paidCount ? (now <= due ? `Due in ${formatSeconds(due - now)}` : "Late") : `+${formatSeconds(Number(plan.periodSecs) * (i - paidCount))}`}
          />
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-3">
        <Button size="lg" icon={<RotateCcw aria-hidden className="size-4" />} disabled={busy} busy={one.busy} busyLabel="Paying installment" onClick={() => void one.run(1)}>
          Pay installment {paidCount + 1} · {formatUsdc(next)} mUSDC
        </Button>
        {plan.remaining > 1 && (
          <Button variant="secondary" size="lg" disabled={busy} busy={rest.busy} busyLabel="Paying off" onClick={() => void rest.run(plan.remaining)}>
            Pay off the rest · {formatUsdc(credit.debt)} mUSDC
          </Button>
        )}
      </div>
      {[one.error, rest.error].filter(Boolean).map((message) => (
        <Notice key={message} tone="danger">
          {message}
        </Notice>
      ))}
    </div>
  );
}

/** Repays the whole loan in one action; the hook tops up demo funds when the private wallet is short. */
function Repay({ state, status }: { state: CreditState; status: LineStatus }) {
  const { credit, group, now, privateBalance, plan, actions } = state;
  const repay = useAction(actions.repay);
  if (!credit || !group) return null;
  const graceEnd = Number(credit.dueTs) + Number(group.graceSecs);

  return (
    <div className="flex flex-col gap-5">
      {status.key === "overdue" && (
        <Notice tone="warn" title="Payment is late">
          Pay within {formatSeconds(graceEnd - now)} to keep your ID in good standing. A late payment clears the loan but does not move you up a tier.
        </Notice>
      )}
      {status.key === "past-grace" && (
        <Notice tone="danger" title="Grace period over">
          This ID can now be marked as defaulted. A default stays with you, on every wallet you use.
        </Notice>
      )}

      {plan ? (
        <Installments state={state} />
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <Button size="lg" icon={<RotateCcw aria-hidden className="size-4" />} busy={repay.busy} busyLabel="Paying back" onClick={() => void repay.run()}>
            Repay {formatUsdc(credit.debt)} mUSDC
          </Button>
        </div>
      )}
      <p className="text-caption text-muted tabular">
        Private wallet holds {privateBalance === null ? "…" : formatUsdc(privateBalance)} mUSDC.{" "}
        {privateBalance !== null && privateBalance < credit.debt && "Demo: test mUSDC is added for you when you pay."}
      </p>
      <p className="text-small text-ink-2">You pay from your private wallet, never your main wallet, so the two stay unlinked.</p>
      {repay.error && <Notice tone="danger">{repay.error}</Notice>}
    </div>
  );
}

/** The next action for this ID: use the credit, repay the open loan, or nothing after a default. */
export function LineActions({ state, status }: { state: CreditState; status: LineStatus }) {
  if (status.key === "defaulted") {
    return (
      <Panel title="Credit closed by default">
        <p className="text-small text-ink-2">
          This loan was not paid back in time, so this Anuma ID can no longer borrow. The default stays with you: a new wallet cannot get a new ID.
        </p>
      </Panel>
    );
  }
  return status.key === "ready" ? (
    <UseCredit state={state} />
  ) : (
    <Panel
      title={state.plan ? `Repay over ${state.plan.count} months` : "Repay your loan"}
      description={state.credit ? `Next payment due at ${new Date((Number(state.credit.dueTs) - state.clockOffset) * 1000).toLocaleTimeString("en-GB")}` : undefined}
    >
      <Repay state={state} status={status} />
    </Panel>
  );
}
