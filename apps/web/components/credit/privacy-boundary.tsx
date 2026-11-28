import { ChevronDown, Globe, Lock } from "lucide-react";
import type { ReactNode } from "react";
import { shortKey } from "@/lib/format";
import { Address, Panel } from "../ui";

function Group({ icon, title, caption, rows }: { icon: ReactNode; title: string; caption: string; rows: [string, ReactNode][] }) {
  return (
    <div>
      <h3 className="flex items-center gap-2 text-small font-semibold text-ink">
        {icon}
        {title}
      </h3>
      <dl className="mt-3 divide-y divide-line">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-center justify-between gap-4 py-2.5">
            <dt className="text-small text-ink-2">{label}</dt>
            <dd className="text-right text-small text-ink">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-caption text-muted">{caption}</p>
    </div>
  );
}

const quiet = (text: string) => <span className="text-muted">{text}</span>;

/**
 * The privacy boundary with this user's real values: what any Solana observer can read, and what
 * never leaves the user and the issuer. The technical terms sit in a closed "How it works" section.
 */
export function PrivacyBoundary({
  pseudonym,
  nullifierHex,
  walletAddress,
  memberCount,
}: {
  pseudonym?: string;
  nullifierHex?: string;
  walletAddress?: string | null;
  memberCount?: number;
}) {
  const crowd = memberCount ? `${memberCount} verified ${memberCount === 1 ? "person" : "people"}` : "all verified people";
  return (
    <Panel title="Who sees what" description="Lenders check a private proof, not your papers.">
      <div className="flex flex-col gap-6">
        <Group
          icon={<Globe aria-hidden className="size-4 text-muted" />}
          title="Public on Solana"
          caption="Anyone can read these. None of them points to you."
          rows={[
            ["Your private wallet", pseudonym ? <Address value={pseudonym} head={4} tail={4} /> : quiet("Made when you open")],
            ["Limit, loan and due date", quiet("Public")],
            ["Repayment record", quiet("Public")],
          ]}
        />
        <Group
          icon={<Lock aria-hidden className="size-4 text-muted" />}
          title="Only you"
          caption={`Nothing links these to your Anuma ID. You are hidden among ${crowd}.`}
          rows={[
            ["Your name and ID", quiet("Issuer only")],
            ["Your main wallet", walletAddress ? <span className="font-mono">{shortKey(walletAddress, 4, 4)}</span> : quiet("Not connected")],
            ["Which person you are", quiet("Hidden")],
          ]}
        />
        <details className="group rounded-2xl bg-surface px-4 py-3 ring-1 ring-line">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-small font-medium text-ink [&::-webkit-details-marker]:hidden">
            How it works
            <ChevronDown aria-hidden className="size-4 text-muted transition-transform duration-200 group-open:rotate-180" />
          </summary>
          <div className="mt-3 flex flex-col gap-2.5 text-caption text-ink-2">
            <p>
              Your browser makes a Semaphore zero-knowledge proof (Groth16) that you are on the list of verified people. The Anuma program checks it on
              Solana, in one transaction.
            </p>
            <p>
              The proof carries a nullifier: a number that is the same every time for you and says nothing else.
              {nullifierHex && (
                <>
                  {" "}
                  Yours is <span className="font-mono text-ink">{shortKey(nullifierHex, 6, 4)}</span>.
                </>
              )}{" "}
              Your Anuma ID is stored under it, so a second wallet gets the same number and is refused.
            </p>
            <p>A relayer pays the network fees, so your private wallet never needs SOL from your main wallet.</p>
          </div>
        </details>
      </div>
    </Panel>
  );
}
