"use client";

import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { ArrowRight, Check, LoaderCircle, Wallet } from "lucide-react";
import { useState, type ReactNode } from "react";
import { shortKey } from "@/lib/format";
import { Button, Field, Notice, inputClass } from "../ui";
import { useAction } from "./use-action";
import type { CreditState, Progress } from "./use-credit";

type StepState = "done" | "current" | "locked";

function Step({ n, state, title, summary, children }: { n: number; state: StepState; title: string; summary: ReactNode; children?: ReactNode }) {
  return (
    <li className="group relative flex gap-4 pb-8 last:pb-0">
      <span aria-hidden className="absolute top-9 bottom-0 left-[1.0625rem] w-px bg-line group-last:hidden" />
      <span
        aria-hidden
        className={`relative z-10 flex size-[2.125rem] shrink-0 items-center justify-center rounded-full border text-small font-semibold tabular transition-colors duration-200 ${
          state === "done"
            ? "border-primary bg-primary text-on-primary"
            : state === "current"
              ? "border-primary bg-bg text-primary"
              : "border-line bg-surface text-muted"
        }`}
      >
        {state === "done" ? <Check className="size-4" /> : n}
      </span>
      <div className="min-w-0 flex-1 pt-1">
        <h3 className={`text-body font-semibold ${state === "locked" ? "text-muted" : "text-ink"}`}>
          {title}
          <span className="sr-only">{state === "done" ? " (done)" : state === "current" ? " (current step)" : " (not yet available)"}</span>
        </h3>
        <div className={`mt-1 text-small ${state === "locked" ? "text-muted" : "text-ink-2"}`}>{summary}</div>
        {state === "current" && children && <div className="mt-5 animate-fade-up">{children}</div>}
      </div>
    </li>
  );
}

const STAGES = [
  { title: "Sign in privately", detail: "Your wallet signs a message. Nothing is sent or paid." },
  { title: "Verify your ID", detail: "Checked once. Only a scrambled code goes on chain." },
  { title: "Private check", detail: "Your browser proves you are verified, without saying who you are." },
  { title: "Create your Anuma ID", detail: "On a new private wallet. Anuma pays the network fee." },
];

const stageOf = (progress: Progress) =>
  !progress ? -1 : progress.phase === "signing" ? 0 : progress.phase === "verifying" ? 1 : progress.phase === "sending" ? 3 : 2;

/** The four parts of the one-button setup. Parts already done show as done; the running one spins. */
function Checklist({ running, skipVerify }: { running: number; skipVerify: boolean }) {
  return (
    <ol aria-label="What happens" className="grid gap-3 sm:grid-cols-2">
      {STAGES.map((stage, i) => {
        const done = (i === 1 && skipVerify) || (running >= 0 && i < running);
        const active = i === running;
        return (
          <li key={stage.title} className="flex gap-3 rounded-2xl bg-surface p-4 ring-1 ring-line">
            <span
              aria-hidden
              className={`flex size-6 shrink-0 items-center justify-center rounded-full text-caption font-semibold tabular ${
                done ? "bg-primary text-on-primary" : active ? "bg-bg text-ink ring-1 ring-primary" : "bg-bg text-muted ring-1 ring-line"
              }`}
            >
              {done ? <Check className="size-3.5" /> : active ? <LoaderCircle className="size-3.5 animate-spin-slow" /> : i + 1}
            </span>
            <div className="min-w-0">
              <p className={`text-small font-medium ${done || active ? "text-ink" : "text-ink-2"}`}>
                {stage.title}
                <span className="sr-only">{done ? " (done)" : active ? " (in progress)" : ""}</span>
              </p>
              <p className="mt-0.5 text-caption text-muted">{stage.detail}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** Before a credit line exists: connect a wallet, then one button runs sign, verify, check and open. */
export function Onboarding({ state }: { state: CreditState }) {
  const { setVisible } = useWalletModal();
  const { walletAddress, identity, registered, progress, actions } = state;
  const [idInput, setIdInput] = useState("");
  const setup = useAction(actions.getCreditLine);

  const knownMember = Boolean(identity && registered);
  const idNumber = idInput.replace(/[\s-]+/g, "").toUpperCase();
  const idValid = /^[A-Z0-9]{6,20}$/.test(idNumber);
  const idProblem =
    !idInput || idValid ? undefined : /[^A-Z0-9]/.test(idNumber) ? "Use letters and digits only" : `Enter 6 to 20 characters (${idNumber.length} so far)`;
  const running = stageOf(progress);
  const busyLabel = running >= 0 ? `${STAGES[running].title}…` : "Starting";

  return (
    <section aria-labelledby="setup-title" className="rounded-panel bg-bg p-6 shadow-[var(--shadow-raise)] ring-1 ring-line sm:p-8">
      <h2 id="setup-title" className="text-xl font-semibold tracking-tight text-ink">
        Set up in about a minute
      </h2>
      <p className="mt-1 max-w-[60ch] text-small text-muted">
        Your government ID is checked once. After that, nobody can tell which verified person holds your Anuma ID, not even us.
      </p>

      <ol className="mt-7">
        <Step
          n={1}
          state={walletAddress ? "done" : "current"}
          title="Connect your wallet"
          summary={
            walletAddress ? (
              <>
                Connected as <span className="font-mono">{shortKey(walletAddress, 4, 4)}</span>.
              </>
            ) : (
              "Any Solana wallet. It only signs you in. It never borrows or pays."
            )
          }
        >
          <Button size="lg" icon={<Wallet aria-hidden className="size-4" />} onClick={() => setVisible(true)}>
            Connect wallet
          </Button>
        </Step>

        <Step
          n={2}
          state={walletAddress ? "current" : "locked"}
          title={knownMember ? "Create your Anuma ID" : "Verify once and get your Anuma ID"}
          summary={
            knownMember ? "Your government ID is already verified. One click creates your Anuma ID." : "Tier 1 starts at 25 mUSDC. Each on-time repayment moves you up a tier."
          }
        >
          <form
            className="flex flex-col gap-5"
            onSubmit={(e) => {
              e.preventDefault();
              if (knownMember) void setup.run(null);
              else if (idValid) void setup.run(idNumber);
            }}
          >
            {!knownMember && (
              <div className="max-w-md">
                <Field id="id-number" label="Government ID number" hint="Passport, national ID card or driver's licence. Demo: any 6 to 20 letters or digits." error={idProblem}>
                  <input
                    id="id-number"
                    autoComplete="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    placeholder="e.g. P12345678"
                    value={idInput}
                    disabled={setup.busy}
                    onChange={(e) => setIdInput(e.target.value)}
                    aria-invalid={Boolean(idProblem)}
                    aria-describedby={idProblem ? "id-number-error" : "id-number-hint"}
                    className={`${inputClass} font-mono tabular placeholder:font-sans`}
                  />
                </Field>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" size="lg" icon={<ArrowRight aria-hidden className="size-4" />} disabled={!knownMember && !idValid} busy={setup.busy} busyLabel={busyLabel}>
                Get my Anuma ID
              </Button>
              {progress?.provingMs !== undefined && (
                <span className="text-small text-muted tabular" role="status">
                  Private check done in {(progress.provingMs / 1000).toFixed(1)} s
                </span>
              )}
            </div>
            {setup.error && <Notice tone="danger">{setup.error}</Notice>}
            <Checklist running={running} skipVerify={knownMember} />
          </form>
        </Step>
      </ol>
    </section>
  );
}
