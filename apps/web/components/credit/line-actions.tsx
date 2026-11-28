"use client";

import { ArrowUpRight, ClipboardPaste, ReceiptText, RotateCcw, Store, X } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import type { TransferRequest } from "@/lib/solana-pay";
import { formatSeconds, formatUsdc, shortKey } from "@/lib/format";
import { Button, Notice, Panel, inputClass } from "../ui";
import type { LineStatus } from "./line-status";
import { useAction } from "./use-action";
import type { CreditState } from "./use-credit";

function PayInvoice({ state }: { state: CreditState }) {
  const { credit, actions } = state;
  const [link, setLink] = useState("");
  const [pasteError, setPasteError] = useState<string | null>(null);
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

      <div className="flex flex-wrap items-center gap-3">
        <Button
          size="lg"
          icon={<ReceiptText aria-hidden className="size-4" />}
          disabled={!parsed.request || overLimit}
          busy={pay.busy}
          busyLabel="Paying the store"
          onClick={async () => {
            if (parsed.request && (await pay.run(parsed.request))) setLink("");
          }}
        >
          {parsed.request ? `Pay ${formatUsdc(parsed.request.amount)} mUSDC` : "Pay later"}
        </Button>
        <span className="text-caption text-muted">Pay back on time to raise your limit.</span>
      </div>
      {pay.error && <Notice tone="danger">{pay.error}</Notice>}
    </div>
  );
}

/** Repays the whole loan in one action; the hook tops up demo funds when the private wallet is short. */
function Repay({ state, status }: { state: CreditState; status: LineStatus }) {
  const { credit, group, now, actions } = state;
  const repay = useAction(actions.repay);
  if (!credit || !group) return null;
  const graceEnd = Number(credit.dueTs) + Number(group.graceSecs);

  return (
    <div className="flex flex-col gap-5">
      {status.key === "overdue" && (
        <Notice tone="warn" title="Payment is late">
          Pay within {formatSeconds(graceEnd - now)} to keep your line. A late payment clears the loan but does not raise your limit.
        </Notice>
      )}
      {status.key === "past-grace" && (
        <Notice tone="danger" title="Grace period over">
          This line can now be marked as defaulted. A default stays with you, on every wallet you use.
        </Notice>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button size="lg" icon={<RotateCcw aria-hidden className="size-4" />} busy={repay.busy} busyLabel="Paying back" onClick={() => void repay.run()}>
          Repay {formatUsdc(credit.debt)} mUSDC
        </Button>
        <span className="text-caption text-muted">Demo: test mUSDC is added to your private wallet for you.</span>
      </div>
      <p className="text-small text-ink-2">You pay from your private wallet, never your main wallet, so the two stay unlinked.</p>
      {repay.error && <Notice tone="danger">{repay.error}</Notice>}
    </div>
  );
}

/** The next action for this line: pay a store, repay the open loan, or nothing after a default. */
export function LineActions({ state, status }: { state: CreditState; status: LineStatus }) {
  if (status.key === "defaulted") {
    return (
      <Panel title="Line closed by default">
        <p className="text-small text-ink-2">
          This loan was not paid back in time, so the line is closed. The default stays with you: a new wallet cannot open a new line.
        </p>
      </Panel>
    );
  }
  return status.key === "ready" ? (
    <Panel title="Pay later" description="Buy now at any Solana Pay store. Pay back within the term.">
      <PayInvoice state={state} />
    </Panel>
  ) : (
    <Panel title="Repay your loan" description={state.credit ? `Due at ${new Date((Number(state.credit.dueTs) - state.clockOffset) * 1000).toLocaleTimeString("en-GB")}` : undefined}>
      <Repay state={state} status={status} />
    </Panel>
  );
}
