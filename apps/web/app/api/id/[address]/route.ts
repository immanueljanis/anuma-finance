import { connection } from "next/server";
import { limitLadder, lineStatus, STANDING, tierOf } from "@/components/credit/line-status";
import { PROGRAM_ID, decodeCredit } from "@/lib/anuma/program";
import { fetchConfig, rpc } from "@/lib/anuma/server";
import { fail, messageOf, parsePubkey } from "@/lib/anuma/http";

/** The public record a partner gets for one Anuma ID, as `/api/id/[address]` returns it. */
export type IdRecord = {
  address: string;
  verified: true;
  tier: number | null;
  tiers: number;
  limit: string;
  debt: string;
  dueTs: number;
  repaidCount: number;
  defaulted: boolean;
  status: ReturnType<typeof lineStatus>["key"];
  standing: string;
  privateWallet: string;
};

/**
 * Public record of one Anuma ID for partner apps: what the chain stores in the Credit account, plus
 * the tier and standing derived from it at the cluster's clock. Every Credit account exists only
 * after an on-chain zero-knowledge check of a verified person, so `verified` is always true. It
 * reveals nothing the chain does not already show to anyone.
 */
export async function GET(_request: Request, { params }: RouteContext<"/api/id/[address]">) {
  await connection();
  const key = parsePubkey((await params).address);
  if (!key) return fail(400, "This is not a Solana address");
  try {
    const conn = rpc();
    const [info, config, slot] = await Promise.all([conn.getAccountInfo(key, "confirmed"), fetchConfig(conn), conn.getSlot("confirmed")]);
    if (!config) return fail(503, "The Anuma program is not initialized on this cluster yet");
    if (!info || !info.owner.equals(PROGRAM_ID)) return fail(404, "No Anuma ID at this address");
    let credit: ReturnType<typeof decodeCredit>;
    try {
      credit = decodeCredit(info.data);
    } catch {
      return fail(404, "No Anuma ID at this address");
    }
    const now = (await conn.getBlockTime(slot)) ?? Math.floor(Date.now() / 1000);
    const ladder = limitLadder(config.startLimit, config.maxUnsecuredLimit);
    const status = lineStatus(credit, config.graceSecs, now);
    const record: IdRecord = {
      address: key.toBase58(),
      verified: true,
      tier: credit.defaulted ? null : tierOf(credit.limit, ladder),
      tiers: ladder.length,
      limit: credit.limit.toString(),
      debt: credit.debt.toString(),
      dueTs: Number(credit.dueTs),
      repaidCount: credit.repaidCount,
      defaulted: credit.defaulted,
      status: status.key,
      standing: STANDING[status.key],
      privateWallet: credit.pseudonym.toBase58(),
    };
    return Response.json(record);
  } catch (error) {
    return fail(502, messageOf(error));
  }
}
