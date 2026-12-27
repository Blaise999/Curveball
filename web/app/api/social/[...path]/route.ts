import { accountSession } from "@/lib/server/account-auth";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { isAddress } from "viem";
import { db, scope as chainScope } from "@/lib/server/db";
import {
  socialStore,
  socialScope,
  publicMember,
  privateMember,
} from "@/lib/server/social";
import {
  sessionAddress,
  requireSession,
  openSession,
  closeSession,
  cookieOptions,
} from "@/lib/server/social-auth";
import { sameOrigin, rateLimit, newNonce } from "@/lib/server/security";
import { serverClient } from "@/lib/server/chain";
import { indexedEvents, aggregate } from "@/lib/server/profiles";
import { SocialError } from "@/lib/social/validation";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const json = (body: unknown, status = 200) =>
  NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store", Vary: "Cookie" },
  });
const target = (s: unknown) => {
  if (typeof s !== "string" || !isAddress(s))
    throw new SocialError("Invalid member address");
  return s.toLowerCase();
};
const fail = (e: unknown) =>
  e instanceof SocialError
    ? json({ error: e.message }, e.status)
    : json(
        {
          error:
            "Community service is unavailable. Check database setup or try again shortly.",
        },
        503,
      );
export async function GET(
  req: Request,
  { params }: { params: Promise<{ path: string[] }> },
) {
  try {
    const path = (await params).path,
      query = new URL(req.url).searchParams,
      store = socialStore();
    const viewer = await sessionAddress();
    if (path[0] === "me") {
      const p = viewer ? await store.member(viewer) : null;
      return json({ address: viewer, profile: p ? privateMember(p) : null });
    }
    if (path[0] === "explore") {
      const offset = Number(query.get("offset") || 0);
      if (!Number.isSafeInteger(offset) || offset < 0 || offset > 10000)
        throw new SocialError("Invalid page");
      return json(
        await store.explore(
          (query.get("q") || "").slice(0, 80),
          (query.get("role") || "").slice(0, 20),
          offset,
          viewer,
        ),
      );
    }
    if (path[0] === "profile" && path[1]) {
      const row = await store.byUsername(path[1].toLowerCase());
      if (!row) throw new SocialError("Profile not found", 404);
      if (
        viewer &&
        viewer !== row.address &&
        (await store.blocked(viewer, row.address))
      )
        throw new SocialError("Profile unavailable", 404);
      const p = await store.member(row.address);
      const owner = viewer === row.address && query.get("view") !== "public";
      const visitor = query.get("view") === "public" ? null : viewer;
      const rel = await store.relation(visitor, row.address);
      const cursor =
        await db()`SELECT block FROM cb_cursor WHERE scope=${chainScope()}`;
      const events =
        (row.show_activity || row.show_collection || owner) && cursor.length
          ? await indexedEvents()
          : [];
      const stats =
        (row.show_activity || owner) && cursor.length
          ? aggregate(events).find((p) => p.address === row.address) || {
              volumeWei: "0",
              tier: "Bronze",
              trades: 0,
              launches: 0,
              mints: 0,
              graduatedCount: 0,
              currentStreak: 0,
              longestStreak: 0,
              badges: [],
            }
          : null;
      const activity =
        row.show_activity || owner
          ? events
              .filter((e) =>
                Object.values(e.args).some(
                  (v) =>
                    typeof v === "string" && v.toLowerCase() === row.address,
                ),
              )
              .slice(-20)
              .reverse()
              .map((e) => ({
                name: e.name,
                contract: e.contract,
                ts: e.ts,
                tx: e.tx,
              }))
          : [];
      const facets = (row.show_activity || owner) ? {
        launched: events.filter(e => e.contract === "LAUNCHPAD" && e.name === "TokenCreated" && e.args.creator?.toLowerCase() === row.address)
          .map(e => ({ address: e.args.token, name: e.args.name, symbol: e.args.symbol, tx: e.tx })),
        traded: [...new Set(events.filter(e => e.contract === "LAUNCHPAD" && (e.name === "Bought" || e.name === "Sold") && (e.args.buyer || e.args.seller)?.toLowerCase() === row.address).map(e => e.args.token))],
        referrals: events.filter(e => e.contract === "LAUNCHPAD" && e.name === "ReferrerSet" && e.args.referrer?.toLowerCase() === row.address).length,
        feeEarnedWei: events.filter(e => e.contract === "LAUNCHPAD" && e.name === "FeeAccrued" && e.args.to?.toLowerCase() === row.address).reduce((n,e) => n + BigInt(e.args.amount), 0n).toString(),
        feeClaimedWei: events.filter(e => e.contract === "LAUNCHPAD" && e.name === "Claimed" && e.args.to?.toLowerCase() === row.address).reduce((n,e) => n + BigInt(e.args.amount), 0n).toString(),
        predictions: events.filter(e => e.contract === "PREDICTIONS" && e.name === "Picked" && e.args.user?.toLowerCase() === row.address).length,
        raffleWins: events.filter(e => e.contract === "RAFFLE" && e.name === "Winner" && Object.values(e.args).some(v => v?.toLowerCase() === row.address)).length,
      } : null;
      return json({
        profile: publicMember(p),
        relation: rel,
        canMessage:
          !!visitor &&
          visitor !== row.address &&
          !!(await store.member(visitor)) &&
          row.message_policy !== "nobody" &&
          (row.message_policy === "everyone" || rel === "connected"),
        stats,
        activity,
        facets,
        indexed: !!cursor.length,
        showActivity: row.show_activity || owner,
        showCollection: row.show_collection || owner,
      });
    }
    if (!viewer)
      throw new SocialError("Sign in with your wallet to continue", 401);
    if (path[0] === "connections")
      return json({ items: await store.connections(viewer) });
    if (path[0] === "blocks")
      return json({ items: await store.blocks(viewer) });
    if (path[0] === "inbox") return json({ items: await store.inbox(viewer) });
    if (path[0] === "messages") {
      const before = query.get("before") || "";
      if (before && !/^\d{1,18}$/.test(before))
        throw new SocialError("Invalid message cursor");
      return json(
        await store.thread(viewer, target(query.get("peer")), before),
      );
    }
    throw new SocialError("Not found", 404);
  } catch (e) {
    return fail(e);
  }
}
export async function POST(
  req: Request,
  { params }: { params: Promise<{ path: string[] }> },
) {
  try {
    if (!sameOrigin(req))
      throw new SocialError(
        "Open the app at its configured address and try again",
        403,
      );
    const path = (await params).path;
    const raw = await req.text();
    if (raw.length > 12000) throw new SocialError("Request is too large", 413);
    let body: Record<string, any>;
    try {
      body = raw ? JSON.parse(raw) : {};
      if (!body || Array.isArray(body) || typeof body !== "object")
        throw new Error();
    } catch {
      throw new SocialError("Invalid request");
    }
    const sql = db(),
      store = socialStore();
    if (path[0] === "challenge") {
      if (!(await rateLimit(req, "social-challenge", 60)))
        throw new SocialError(
          "Too many sign-in attempts. Try again later.",
          429,
        );
      const account = await accountSession();
      const address = target(body.address),
        nonce = newNonce();
      const origin = new URL(process.env.APP_ORIGIN!);
      const expires = new Date(Date.now() + 300000);
      const message = `${origin.host} wants you to sign in with your Ethereum account:\n${address}\n\nSign in to Curveball. This does not authorize transactions or access to your funds.\n\nURI: ${origin.origin}\nVersion: 1\nChain ID: ${process.env.NEXT_PUBLIC_CHAIN_ID || 84532}\nNonce: ${nonce}\nIssued At: ${new Date().toISOString()}\nExpiration Time: ${expires.toISOString()}`;
      await sql`DELETE FROM cb_challenges WHERE expires_at<now()`;
      await sql`INSERT INTO cb_challenges(nonce,address,purpose,message,expires_at,auth_account_id) VALUES(${nonce},${address},${"social:" + socialScope()},${message},${expires},${account?.id || null})`;
      (await cookies()).set("cb_login", nonce, {
        ...cookieOptions(),
        maxAge: 300,
      });
      return json({ nonce, message });
    }
    if (path[0] === "verify") {
      if (!(await rateLimit(req, "social-verify", 60)))
        throw new SocialError("Too many sign-in attempts", 429);
      const jar = await cookies(),
        nonce = jar.get("cb_login")?.value;
      if (!nonce || body.nonce !== nonce)
        throw new SocialError("Sign-in expired. Please try again.", 401);
      const rows =
        await sql`SELECT * FROM cb_challenges WHERE nonce=${nonce} AND purpose=${"social:" + socialScope()} AND expires_at>now()`;
      if (
        !rows.length ||
        typeof body.signature !== "string" ||
        !/^0x[0-9a-fA-F]+$/.test(body.signature) ||
        body.signature.length > 6000
      )
        throw new SocialError("Sign-in expired or invalid", 401);
      const c = rows[0];
      const account = await accountSession();
      if ((c.auth_account_id || null) !== (account?.id || null)) throw new SocialError("Account changed. Start wallet sign-in again.",401);
      let valid = false;
      try {
        valid = await serverClient().verifyMessage({
          address: c.address,
          message: c.message,
          signature: body.signature as `0x${string}`,
        });
      } catch {}
      if (!valid) throw new SocialError("Wallet signature did not match", 401);
      const used =
        await sql`DELETE FROM cb_challenges WHERE nonce=${nonce} AND expires_at>now() RETURNING nonce`;
      if (!used.length) throw new SocialError("Sign-in already used", 401);
      await openSession(c.address);
      jar.set("cb_login", "", { ...cookieOptions(), maxAge: 0 });
      return json({ ok: true });
    }
    if (path[0] === "logout") {
      await closeSession();
      return json({ ok: true });
    }
    const address = await requireSession();
    // A wallet-bound quota supplements the IP quota for public hosting setups.
    if (!(await rateLimit(req, "social-write:" + address, 240)))
      throw new SocialError("Too many requests. Try again later.", 429);
    if (path[0] === "profile")
      return json({ profile: await store.save(address, body) });
    if (path[0] === "connection") {
      await store.changeConnection(
        address,
        target(body.peer),
        String(body.action),
      );
      return json({ ok: true });
    }
    if (path[0] === "messages")
      return json({
        id: await store.send(address, target(body.peer), body.body),
      });
    if (path[0] === "read") {
      await store.markRead(address, target(body.peer));
      return json({ ok: true });
    }
    throw new SocialError("Not found", 404);
  } catch (e) {
    return fail(e);
  }
}
