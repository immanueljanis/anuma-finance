"use client";

import { PublicKey } from "@solana/web3.js";
import { ArrowDownLeft, Send } from "lucide-react";
import { useMemo, useState } from "react";
import { USDC_DECIMALS, formatUsdc } from "@/lib/format";
import { parseUnits } from "@/lib/solana-pay";
import { Address, Button, Field, Notice, Panel, inputClass } from "../ui";
import { useAction } from "./use-action";
import type { CreditState } from "./use-credit";

/**
 * The private wallet that holds the ID's cash: its balance, a gasless Send to any address (the relayer
 * pays the fee), and how to receive mUSDC into it. Shown once the ID exists and this browser can
 * derive the private wallet.
 */
export function PrivateWallet({ state }: { state: CreditState }) {
  const { pseudonym, privateBalance, actions } = state;
  const [amountText, setAmountText] = useState("");
  const [recipientText, setRecipientText] = useState("");
  const send = useAction(actions.sendFromPrivate);
  const balance = privateBalance ?? 0n;

  const amount = useMemo((): { value?: bigint; error?: string } => {
    if (!amountText.trim()) return {};
    try {
      const value = parseUnits(amountText, USDC_DECIMALS);
      if (value <= 0n) return { error: "Enter an amount above zero" };
      if (value > balance) return { error: `Your private wallet holds ${formatUsdc(balance)} mUSDC` };
      return { value };
    } catch {
      return { error: "Enter an amount like 12.50" };
    }
  }, [amountText, balance]);

  const recipient = useMemo((): { value?: PublicKey; error?: string } => {
    if (!recipientText.trim()) return {};
    try {
      const value = new PublicKey(recipientText.trim());
      if (pseudonym && value.equals(pseudonym.publicKey)) return { error: "That is this private wallet" };
      return { value };
    } catch {
      return { error: "This is not a Solana address" };
    }
  }, [recipientText, pseudonym]);

  if (!pseudonym) return null;

  return (
    <Panel title="Private wallet" description="Holds your cash. It has no SOL; Anuma pays the network fee.">
      <div className="flex flex-col gap-5">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-caption text-muted">Balance</p>
            <p className="mt-0.5 text-2xl font-semibold tracking-tight text-ink tabular">
              {privateBalance === null ? "…" : formatUsdc(privateBalance)} <span className="text-small font-normal text-muted">mUSDC</span>
            </p>
          </div>
          <Address value={pseudonym.publicKey.toBase58()} head={4} tail={4} />
        </div>

        <form
          className="flex flex-col gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (amount.value && recipient.value && (await send.run(amount.value, recipient.value))) {
              setAmountText("");
              setRecipientText("");
            }
          }}
        >
          <Field id="send-amount" label="Amount to send" error={amount.error}>
            <div className="relative">
              <input
                id="send-amount"
                inputMode="decimal"
                autoComplete="off"
                placeholder="0.00"
                value={amountText}
                disabled={send.busy}
                onChange={(e) => setAmountText(e.target.value)}
                aria-invalid={Boolean(amount.error)}
                aria-describedby={amount.error ? "send-amount-error" : undefined}
                className={`${inputClass} pr-14 tabular`}
              />
              <button
                type="button"
                onClick={() => setAmountText(formatUsdc(balance))}
                className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer rounded-full px-2 py-1 text-caption font-medium text-ink-2 hover:bg-surface-2 hover:text-ink"
              >
                Max
              </button>
            </div>
          </Field>
          <Field id="send-recipient" label="Recipient address" hint="Any Solana wallet or exchange address. Sending to your main wallet links it to this ID." error={recipient.error}>
            <input
              id="send-recipient"
              autoComplete="off"
              spellCheck={false}
              placeholder="Paste a Solana address"
              value={recipientText}
              disabled={send.busy}
              onChange={(e) => setRecipientText(e.target.value)}
              aria-invalid={Boolean(recipient.error)}
              aria-describedby={recipient.error ? "send-recipient-error" : "send-recipient-hint"}
              className={`${inputClass} font-mono text-caption placeholder:font-sans placeholder:text-small`}
            />
          </Field>
          <div>
            <Button type="submit" icon={<Send aria-hidden className="size-4" />} disabled={!amount.value || !recipient.value} busy={send.busy} busyLabel="Sending">
              {amount.value ? `Send ${formatUsdc(amount.value)} mUSDC` : "Send"}
            </Button>
          </div>
          {send.error && <Notice tone="danger">{send.error}</Notice>}
        </form>

        <p className="flex gap-2 text-caption text-muted">
          <ArrowDownLeft aria-hidden className="mt-0.5 size-3.5 shrink-0" />
          To receive, send mUSDC to this address from any wallet. Use one that is not linked to you, or this ID is linked to it.
        </p>
      </div>
    </Panel>
  );
}
