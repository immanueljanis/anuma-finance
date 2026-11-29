import type { CreditAccount } from "@/lib/anuma/program";
import type { Tone } from "../ui";

export type LineStatus = { key: "ready" | "open" | "overdue" | "past-grace" | "defaulted"; label: string; tone: Tone };

/** The single status vocabulary for a credit line, shared by the card, the pool table and actions. */
export function lineStatus(credit: Pick<CreditAccount, "debt" | "dueTs" | "defaulted">, graceSecs: bigint, now: number): LineStatus {
  if (credit.defaulted) return { key: "defaulted", label: "Defaulted", tone: "danger" };
  if (credit.debt === 0n) return { key: "ready", label: "Available", tone: "primary" };
  const due = Number(credit.dueTs);
  if (now > due + Number(graceSecs)) return { key: "past-grace", label: "Past grace", tone: "danger" };
  if (now > due) return { key: "overdue", label: "Overdue", tone: "warn" };
  return { key: "open", label: "Loan open", tone: "info" };
}

/** Every limit the line can reach: start, then x1.5 per on-time repayment, capped at the maximum. */
export function limitLadder(start: bigint, max: bigint): bigint[] {
  const steps = [start];
  while (steps[steps.length - 1] < max) steps.push(min((steps[steps.length - 1] * 3n) / 2n, max));
  return steps;
}

const min = (a: bigint, b: bigint) => (a < b ? a : b);

/** The amounts of a loan split into `count` installments, as the program charges them: equal parts, the last one taking the remainder. */
export function splitInstallments(amount: bigint, count: number): bigint[] {
  const part = amount / BigInt(count);
  return Array.from({ length: count }, (_, i) => (i === count - 1 ? amount - part * BigInt(count - 1) : part));
}

/** Tier of an Anuma ID: the step its limit has reached on the ladder, from 1 (start limit) to the ladder length (maximum). */
export function tierOf(limit: bigint, ladder: bigint[]): number {
  return Math.max(1, ladder.findLastIndex((step) => step <= limit) + 1);
}

/** How a public record names each status: a lender or partner reads standing, not a button state. */
export const STANDING: Record<LineStatus["key"], string> = {
  ready: "Good standing",
  open: "Loan open",
  overdue: "Overdue",
  "past-grace": "Past grace",
  defaulted: "Defaulted",
};
