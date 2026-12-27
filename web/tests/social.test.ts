import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { socialStore, publicMember } from "../lib/server/social";
import { validateProfile } from "../lib/social/validation";
const a = "0x" + "1".repeat(40),
  b = "0x" + "2".repeat(40),
  c = "0x" + "3".repeat(40);
const input = (username: string) => ({
  username,
  displayName: username,
  bio: "Collector",
  role: "Collector",
  avatarSeed: "seed",
  avatarUrl: "",
  cover: 1,
  website: "",
  discoverable: true,
  showActivity: true,
  showCollection: true,
  messagePolicy: "connections",
});
function adapter(pg: any): any {
  const sql: any = async (strings: TemplateStringsArray, ...values: any[]) => {
    const text = strings.reduce((q, s, i) => q + (i ? "$" + i : "") + s, "");
    return (await pg.query(text, values)).rows;
  };
  sql.begin = async (fn: any) => pg.transaction((tx: any) => fn(adapter(tx)));
  return sql;
}
test("social permissions: unique identity, discovery, requests, private conversations, blocking and scope isolation", async () => {
  const pg = new PGlite();
  try {
    await pg.exec(readFileSync("db/schema.sql", "utf8"));
    await pg.exec(readFileSync("db/schema.sql", "utf8"));
    // Embedded Postgres has no concurrent sessions. Production uses real advisory locks.
    await pg.exec(
      "CREATE OR REPLACE FUNCTION pg_advisory_xact_lock(integer,integer) RETURNS void LANGUAGE SQL AS 'SELECT';",
    );
    const store = socialStore(adapter(pg), "test");
    await store.save(a, input("alice"));
    await store.save(b, input("bob"));
    await store.save(c, input("charlie"));
    await assert.rejects(store.save(c, input("alice")), /handle is taken/);
    assert.equal((await store.member(c))?.username, "charlie");
    await assert.rejects(store.send(a, b, "hello"), /Connect/);
    await store.changeConnection(a, b, "request");
    assert.equal(await store.relation(a, b), "outgoing");
    assert.equal(await store.relation(b, a), "incoming");
    await assert.rejects(store.changeConnection(a, b, "accept"), /No incoming/);
    await store.changeConnection(b, a, "accept");
    assert.equal(await store.relation(a, b), "connected");
    const id = await store.send(a, b, "private hello");
    assert.ok(id);
    assert.equal((await store.thread(b, a, "")).items[0].body, "private hello");
    assert.equal((await store.thread(c, a, "")).items.length, 0);
    assert.equal((await store.thread(c, b, "")).items.length, 0);
    assert.equal((await store.inbox(c)).length, 0);
    assert.equal((await store.inbox(b))[0].unread, 1);
    await store.markRead(b, a);
    assert.equal((await store.inbox(b))[0].unread, 0);
    await store.save(b, {
      ...input("bob"),
      discoverable: false,
      showActivity: false,
      showCollection: false,
      messagePolicy: "nobody",
    });
    assert.equal((await store.explore("bob", "", 0, null)).items.length, 0);
    assert.ok(await store.byUsername("bob")); // Hidden from Explore; direct public link remains.
    const pub = publicMember((await store.member(b))!);
    assert.equal("message_policy" in pub, false);
    assert.equal("discoverable" in pub, false);
    assert.equal("token_hash" in pub, false);
    await assert.rejects(store.send(a, b, "closed"), /closed their inbox/);
    await store.save(b, { ...input("bob"), messagePolicy: "everyone" });
    await store.send(c, b, "allowed");
    await store.changeConnection(b, a, "block");
    await assert.rejects(store.send(a, b, "blocked"), /unavailable/);
    await assert.rejects(store.thread(a, b, ""), /unavailable/);
    assert.equal((await store.connections(a)).length, 0);
    assert.equal((await store.explore("bob", "", 0, a)).items.length, 0);
    await store.changeConnection(b, a, "unblock");
    assert.equal(await store.relation(a, b), "none");
    const other = socialStore(adapter(pg), "other");
    assert.equal(await other.member(a), undefined);
    assert.equal((await other.explore("", "", 0, null)).items.length, 0);
    await assert.rejects(store.send(a, a, "self"), /another member/);
    await assert.rejects(store.send(a, b, " ".repeat(2)), /1–2,000/);
    await assert.rejects(store.send(a, b, "x".repeat(2001)), /1–2,000/);
    await pg.exec("CREATE ROLE cb_test_visitor; GRANT USAGE ON SCHEMA public TO cb_test_visitor; GRANT SELECT ON cb_members, cb_messages, cb_social_sessions TO cb_test_visitor; SET ROLE cb_test_visitor;");
    assert.equal((await pg.query('SELECT * FROM cb_messages')).rows.length, 0);
    assert.equal((await pg.query('SELECT * FROM cb_members')).rows.length, 0);
    await pg.exec('RESET ROLE');
  } finally {
    await pg.close();
  }
});
test("profile validation prevents script URLs, reserved handles and invalid privacy settings", () => {
  assert.throws(
    () =>
      validateProfile({ ...input("valid"), website: "javascript:alert(1)" }),
    /HTTPS/,
  );
  assert.throws(
    () =>
      validateProfile({
        ...input("valid"),
        avatarUrl: "data:image/svg+xml,test",
      }),
    /HTTPS/,
  );
  assert.throws(() => validateProfile(input("admin")), /reserved/);
  assert.throws(
    () => validateProfile({ ...input("valid"), messagePolicy: "anything" }),
    /message/,
  );
  assert.equal(
    validateProfile({ ...input("MiXeD"), website: "https://example.com" })
      .username,
    "mixed",
  );
});
