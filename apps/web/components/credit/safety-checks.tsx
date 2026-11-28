"use client";

import { Gavel, UserRoundX } from "lucide-react";
import type { ReactNode } from "react";
import { Address, Button, Notice, Panel } from "../ui";
import type { LineStatus } from "./line-status";
import { useAction } from "./use-action";
import type { CreditState } from "./use-credit";

function Rule({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 py-5 first:pt-0 last:pb-0">
      <h3 className="text-small font-semibold text-ink">{title}</h3>
      {children}
    </div>
  );
}

/**
 * The two rules that protect lenders, each run for real against the program. A second line from a
 * new wallet makes a valid proof that the program still refuses; an unpaid loan past its grace period
 * can be marked as defaulted by anyone, and the mark stays with the person.
 */
export function SafetyChecks({ state, status }: { state: CreditState; status: LineStatus }) {
  const { secondLine, progress, actions } = state;
  const attempt = useAction(actions.trySecondLine);
  const markDefault = useAction(actions.markDefault);

  return (
    <Panel title="Safety checks" description="Try the two rules that keep lending safe without knowing who you are.">
      <div className="divide-y divide-line">
        <Rule title="One person, one Anuma ID">
          <p className="text-small text-ink-2">
            Try to get a second ID from a brand-new wallet. The program refuses it on chain. A second main wallet with the same ID number is refused
            earlier, at verification.
          </p>
          <div>
            <Button
              variant="secondary"
              size="lg"
              icon={<UserRoundX aria-hidden className="size-4" />}
              busy={attempt.busy}
              busyLabel={progress?.phase === "proving" ? "Running the private check" : "Asking for a second ID"}
              onClick={() => void attempt.run()}
            >
              Try a second Anuma ID from a new wallet
            </Button>
          </div>
          {secondLine && (
            <Notice tone={secondLine.refused ? "primary" : "danger"} title={secondLine.refused ? "Second ID refused" : "Unexpected result"}>
              <p>{secondLine.message}</p>
              <p className="mt-1 inline-flex flex-wrap items-center gap-1">
                New wallet tried: <Address value={secondLine.pseudonym} head={4} tail={4} />
              </p>
            </Notice>
          )}
          {attempt.error && <Notice tone="danger">{attempt.error}</Notice>}
        </Rule>

        <Rule title="A default follows the person">
          {status.key === "defaulted" ? (
            <p className="text-small text-ink-2">This ID is in default. Try a second ID above: it is refused, so a new wallet is no escape.</p>
          ) : status.key === "past-grace" ? (
            <>
              <p className="text-small text-ink-2">This loan is past its grace period. Anyone can now mark the ID as defaulted, for good.</p>
              <div>
                <Button variant="danger" size="lg" icon={<Gavel aria-hidden className="size-4" />} busy={markDefault.busy} busyLabel="Marking default" onClick={() => void markDefault.run()}>
                  Mark as defaulted
                </Button>
              </div>
              {markDefault.error && <Notice tone="danger">{markDefault.error}</Notice>}
            </>
          ) : (
            <p className="text-small text-ink-2">
              If a loan stays unpaid after the due time and grace period, anyone can mark the ID as defaulted. The mark stays with you on every wallet.
              To see it, use your credit and do not pay back.
            </p>
          )}
        </Rule>
      </div>
    </Panel>
  );
}
