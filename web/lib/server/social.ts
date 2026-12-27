import { db } from "./db";
import {
  SocialError,
  validateProfile,
  messageText,
} from "../social/validation";
import type { Member, Preferences, Relation } from "../social/types";
export const socialScope = () =>
  `${process.env.APP_ORIGIN || "unconfigured"}:${process.env.NEXT_PUBLIC_CHAIN_ID || 84532}`;
type Row = Record<string, any>;
export function publicMember(r: Row): Member {
  return {
    address: r.address,
    username: r.username,
    displayName: r.display_name,
    bio: r.bio,
    role: r.role,
    avatarSeed: r.avatar_seed,
    avatarUrl: r.avatar_url,
    cover: r.cover,
    website: r.website,
    createdAt: new Date(r.created_at).toISOString(),
    connections: Number(r.connections || 0),
  };
}
export function privateMember(r: Row) {
  return {
    ...publicMember(r),
    discoverable: r.discoverable,
    showActivity: r.show_activity,
    showCollection: r.show_collection,
    messagePolicy: r.message_policy,
  } as Member & Preferences;
}
// Factory allows integration tests to run the actual SQL and permission checks.
export function socialStore(
  sql: ReturnType<typeof db> = db(),
  scope = socialScope(),
) {
  const member = async (address: string) =>
    (
      await sql`SELECT m.*,(SELECT count(*)::int FROM cb_connections c WHERE c.scope=m.scope AND c.status='accepted' AND (c.requester=m.address OR c.recipient=m.address)) AS connections FROM cb_members m WHERE m.scope=${scope} AND m.address=${address}`
    )[0];
  const blocked = async (a: string, b: string) =>
    !!(
      await sql`SELECT 1 FROM cb_blocks WHERE scope=${scope} AND ((blocker=${a} AND blocked=${b}) OR (blocker=${b} AND blocked=${a}))`
    ).length;
  const connection = async (a: string, b: string) =>
    (
      await sql`SELECT * FROM cb_connections WHERE scope=${scope} AND ((requester=${a} AND recipient=${b}) OR (requester=${b} AND recipient=${a}))`
    )[0];
  const relation = async (a: string | null, b: string): Promise<Relation> => {
    if (a === b) return "self";
    if (!a) return "none";
    if (await blocked(a, b)) {
      return (
        await sql`SELECT 1 FROM cb_blocks WHERE scope=${scope} AND blocker=${a} AND blocked=${b}`
      ).length
        ? "blocked"
        : "unavailable";
    }
    const c = await connection(a, b);
    return !c
      ? "none"
      : c.status === "accepted"
        ? "connected"
        : c.requester === a
          ? "outgoing"
          : "incoming";
  };
  const pairLock = async (tx: any, a: string, b: string) => {
    await tx`SELECT pg_advisory_xact_lock(hashtext(${scope}),hashtext(${[a, b].sort().join(":")}))`;
  };
  const requireMembers = async (a: string, b: string) => {
    if (a === b) throw new SocialError("Choose another member");
    if (!(await member(a)) || !(await member(b)))
      throw new SocialError(
        "Complete your profile and choose an existing member",
        404,
      );
  };
  return {
    member,
    blocked,
    relation,
    async save(address: string, input: Record<string, unknown>) {
      const p = validateProfile(input);
      try {
        const rows =
          await sql`INSERT INTO cb_members(scope,address,username,display_name,bio,role,avatar_seed,avatar_url,cover,website,discoverable,show_activity,show_collection,message_policy) VALUES(${scope},${address},${p.username},${p.displayName},${p.bio},${p.role},${p.avatarSeed},${p.avatarUrl},${p.cover},${p.website},${p.discoverable},${p.showActivity},${p.showCollection},${p.messagePolicy}) ON CONFLICT(scope,address) DO UPDATE SET username=EXCLUDED.username,display_name=EXCLUDED.display_name,bio=EXCLUDED.bio,role=EXCLUDED.role,avatar_seed=EXCLUDED.avatar_seed,avatar_url=EXCLUDED.avatar_url,cover=EXCLUDED.cover,website=EXCLUDED.website,discoverable=EXCLUDED.discoverable,show_activity=EXCLUDED.show_activity,show_collection=EXCLUDED.show_collection,message_policy=EXCLUDED.message_policy,updated_at=now() RETURNING *`;
        return privateMember(rows[0]);
      } catch (e) {
        if ((e as { code?: string }).code === "23505")
          throw new SocialError("That handle is taken. Choose another.", 409);
        throw e;
      }
    },
    async explore(
      q: string,
      role: string,
      offset: number,
      viewer: string | null,
    ) {
      const rows =
        await sql`SELECT m.*,(SELECT count(*)::int FROM cb_connections c WHERE c.scope=m.scope AND c.status='accepted' AND (c.requester=m.address OR c.recipient=m.address)) AS connections FROM cb_members m WHERE m.scope=${scope} AND m.discoverable=true AND (${q}='' OR strpos(lower(m.username||' '||m.display_name),${q.toLowerCase()})>0) AND (${role}='' OR m.role=${role}) AND NOT EXISTS(SELECT 1 FROM cb_blocks b WHERE b.scope=m.scope AND ((b.blocker=${viewer} AND b.blocked=m.address) OR (b.blocked=${viewer} AND b.blocker=m.address))) ORDER BY m.created_at DESC,m.address LIMIT 25 OFFSET ${offset}`;
      return {
        items: rows.slice(0, 24).map(publicMember),
        nextOffset: rows.length > 24 ? offset + 24 : null,
      };
    },
    async byUsername(username: string) {
      return (
        await sql`SELECT * FROM cb_members WHERE scope=${scope} AND username=${username}`
      )[0];
    },
    async changeConnection(a: string, b: string, action: string) {
      await requireMembers(a, b);
      return sql.begin(async (tx) => {
        await pairLock(tx, a, b);
        const store = socialStore(
          tx as unknown as ReturnType<typeof db>,
          scope,
        );
        if (action === "block") {
          await tx`INSERT INTO cb_blocks(scope,blocker,blocked) VALUES(${scope},${a},${b}) ON CONFLICT DO NOTHING`;
          await tx`DELETE FROM cb_connections WHERE scope=${scope} AND ((requester=${a} AND recipient=${b}) OR (requester=${b} AND recipient=${a}))`;
          return;
        }
        if (action === "unblock") {
          await tx`DELETE FROM cb_blocks WHERE scope=${scope} AND blocker=${a} AND blocked=${b}`;
          return;
        }
        if (await store.blocked(a, b))
          throw new SocialError("This connection is unavailable", 403);
        if (action === "request") {
          await tx`INSERT INTO cb_connections(scope,requester,recipient) VALUES(${scope},${a},${b}) ON CONFLICT DO NOTHING`;
        } else if (action === "accept") {
          const rows =
            await tx`UPDATE cb_connections SET status='accepted' WHERE scope=${scope} AND requester=${b} AND recipient=${a} AND status='pending' RETURNING requester`;
          if (!rows.length) throw new SocialError("No incoming request", 409);
        } else if (action === "remove") {
          await tx`DELETE FROM cb_connections WHERE scope=${scope} AND ((requester=${a} AND recipient=${b}) OR (requester=${b} AND recipient=${a}))`;
        } else throw new SocialError("Unknown connection action");
      });
    },
    async connections(a: string) {
      const rows =
        await sql`SELECT m.*,c.status,c.requester FROM cb_connections c JOIN cb_members m ON m.scope=c.scope AND m.address=CASE WHEN c.requester=${a} THEN c.recipient ELSE c.requester END WHERE c.scope=${scope} AND (c.requester=${a} OR c.recipient=${a}) ORDER BY c.created_at DESC LIMIT 200`;
      return rows.map((r) => ({
        profile: publicMember(r),
        relation:
          r.status === "accepted"
            ? "connected"
            : r.requester === a
              ? "outgoing"
              : "incoming",
      }));
    },
    async blocks(a: string) {
      return (
        await sql`SELECT m.* FROM cb_blocks b JOIN cb_members m ON m.scope=b.scope AND m.address=b.blocked WHERE b.scope=${scope} AND b.blocker=${a}`
      ).map(publicMember);
    },
    async send(a: string, b: string, input: unknown) {
      const body = messageText(input);
      await requireMembers(a, b);
      return sql.begin(async (tx) => {
        await tx`SELECT pg_advisory_xact_lock(hashtext(${scope}),hashtext(${'send:'+a}))`;
        await pairLock(tx, a, b);
        const store = socialStore(
          tx as unknown as ReturnType<typeof db>,
          scope,
        );
        if (await store.blocked(a, b))
          throw new SocialError("Messaging is unavailable", 403);
        const target = await store.member(b);
        const rel = await store.relation(a, b);
        if (
          target.message_policy === "nobody" ||
          (target.message_policy === "connections" && rel !== "connected")
        )
          throw new SocialError(
            "Connect with this member before messaging. They may also have closed their inbox.",
            403,
          );
        const count =
          await tx`SELECT count(*)::int AS n FROM cb_messages WHERE scope=${scope} AND sender=${a} AND created_at>now()-interval '1 minute'`;
        if (count[0].n >= 15)
          throw new SocialError("Slow down. Try again in a minute.", 429);
        const rows =
          await tx`INSERT INTO cb_messages(scope,sender,recipient,body) VALUES(${scope},${a},${b},${body}) RETURNING id`;
        return String(rows[0].id);
      });
    },
    async thread(a: string, b: string, before: string) {
      await requireMembers(a, b);
      if (await blocked(a, b))
        throw new SocialError("Messaging is unavailable", 403);
      // The authenticated address is always one endpoint. Client-supplied sender is never used.
      const rows =
        await sql`SELECT * FROM cb_messages WHERE scope=${scope} AND ((sender=${a} AND recipient=${b}) OR (sender=${b} AND recipient=${a})) AND id<${before || "9223372036854775807"}::bigint ORDER BY id DESC LIMIT 51`;
      return {
        profile: publicMember((await member(b))!),
        items: rows
          .slice(0, 50)
          .reverse()
          .map((r) => ({
            id: String(r.id),
            sender: r.sender,
            recipient: r.recipient,
            body: r.body,
            createdAt: new Date(r.created_at).toISOString(),
            readAt: r.read_at ? new Date(r.read_at).toISOString() : null,
          })),
        nextBefore: rows.length > 50 ? String(rows[49].id) : null,
      };
    },
    async markRead(a: string, b: string) {
      if (await blocked(a, b))
        throw new SocialError("Messaging is unavailable", 403);
      await sql`UPDATE cb_messages SET read_at=now() WHERE scope=${scope} AND sender=${b} AND recipient=${a} AND read_at IS NULL`;
    },
    async inbox(a: string) {
      const rows =
        await sql`SELECT DISTINCT ON (peer) CASE WHEN sender=${a} THEN recipient ELSE sender END AS peer,body,created_at FROM cb_messages WHERE scope=${scope} AND (sender=${a} OR recipient=${a}) ORDER BY peer,id DESC`;
      const items = [];
      for (const r of rows) {
        if (await blocked(a, r.peer)) continue;
        const m = await member(r.peer);
        if (!m) continue;
        const unread =
          await sql`SELECT count(*)::int AS n FROM cb_messages WHERE scope=${scope} AND sender=${r.peer} AND recipient=${a} AND read_at IS NULL`;
        items.push({
          profile: publicMember(m),
          body: r.body,
          createdAt: new Date(r.created_at).toISOString(),
          unread: unread[0].n,
        });
      }
      return items
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 100);
    },
  };
}
