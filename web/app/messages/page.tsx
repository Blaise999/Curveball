"use client";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSocial, SignInGate } from "@/components/social/SocialProvider";
import { Avatar, Icon } from "@/components/social/Identity";
import { socialApi } from "@/lib/social/client";
import type { Member, Message } from "@/lib/social/types";
export default function Messages() {
  return (
    <Suspense fallback={<p>Opening inbox…</p>}>
      <Inbox />
    </Suspense>
  );
}
function Inbox() {
  const { session } = useSocial(),
    params = useSearchParams(),
    qc = useQueryClient();
  const [peer, setPeer] = useState(params.get("peer") || ""),
    [name, setName] = useState(params.get("name") || ""),
    [tab, setTab] = useState("chats"),
    [draft, setDraft] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [before, setBefore] = useState("");
  const signed = !!session.profile;
  const inbox = useQuery({
    queryKey: ["social-inbox", session.address],
    queryFn: () =>
      socialApi<{
        items: {
          profile: Member;
          body: string;
          createdAt: string;
          unread: number;
        }[];
      }>("inbox"),
    enabled: signed,
    refetchInterval: 10000,
    retry: false,
  });
  const connections = useQuery({
    queryKey: ["social-connections", session.address],
    queryFn: () =>
      socialApi<{ items: { profile: Member; relation: string }[] }>(
        "connections",
      ),
    enabled: signed,
    refetchInterval: 15000,
    retry: false,
  });
  const blocks = useQuery({
    queryKey: ["social-blocks", session.address],
    queryFn: () => socialApi<{ items: Member[] }>("blocks"),
    enabled: signed && tab === "blocked",
    refetchInterval: false,
    retry: false,
  });
  const thread = useQuery({
    queryKey: ["social-thread", session.address, peer, before],
    queryFn: () =>
      socialApi<{
        profile: Member;
        items: Message[];
        nextBefore: string | null;
      }>(`messages?peer=${peer}&before=${before}`),
    enabled: signed && !!peer,
    refetchInterval: before ? false : 5000,
    retry: false,
  });
  useEffect(() => {
    setDraft("");
    setError("");
    setBefore("");
  }, [peer, session.address]);
  useEffect(() => {
    if (
      !signed ||
      !peer ||
      !thread.data?.items.some(
        (m) => m.recipient === session.address && !m.readAt,
      )
    )
      return;
    socialApi("read", { peer })
      .then(() => qc.invalidateQueries({ queryKey: ["social-inbox"] }))
      .catch(() => {});
  }, [thread.data, peer, signed, session.address, qc]);
  const choose = (p: Member) => {
    setPeer(p.address);
    setName(p.username);
    setBefore("");
    setTab("chats");
  };
  async function action(p: Member, action: string) {
    setBusy(true);
    setError("");
    try {
      await socialApi("connection", { peer: p.address, action });
      for (const key of ["social-connections", "social-blocks", "social-inbox"])
        await qc.invalidateQueries({ queryKey: [key] });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function send(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await socialApi("messages", { peer, body: draft });
      setDraft("");
      setBefore("");
      await qc.invalidateQueries({ queryKey: ["social-thread"] });
      await qc.invalidateQueries({ queryKey: ["social-inbox"] });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (!session.address) return <SignInGate />;
  if (!session.profile)
    return (
      <div className="panel empty">
        <h2>Give your wallet a name first.</h2>
        <Link href="/profile" className="btn btn-buy">
          Set up profile
        </Link>
      </div>
    );
  const peerName = thread.data?.profile.username;
  const incoming =
    connections.data?.items.filter((c) => c.relation === "incoming").length ||
    0;
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">GOOD CONVERSATIONS START HERE</span>
          <h1>Your inner circle.</h1>
          <p className="mute">
            Connect over an idea. Stay for the conversation.
          </p>
        </div>
        <Link href="/explore" className="btn btn-quiet">
          <Icon name="plus" size={17} />
          Find people
        </Link>
      </div>
      <div className="inbox-layout">
        <aside className="panel inbox-sidebar">
          <div className="inbox-tabs">
            {[
              ["chats", "Inbox"],
              ["connections", `Connections${incoming ? ` (${incoming})` : ""}`],
              ["blocked", "Blocked"],
            ].map(([key, label]) => (
              <button
                key={key}
                aria-pressed={tab === key}
                onClick={() => setTab(key)}
              >
                {label}
              </button>
            ))}
          </div>
          {tab === "chats" ? (
            <>
              {inbox.isLoading && (
                <p className="mute inbox-note">Opening conversations…</p>
              )}
              {inbox.error && <p className="err">{inbox.error.message}</p>}
              {inbox.data?.items.map((c) => (
                <button
                  key={c.profile.address}
                  className="conversation"
                  data-on={peer === c.profile.address}
                  onClick={() => choose(c.profile)}
                >
                  <Avatar
                    seed={c.profile.avatarSeed}
                    url={c.profile.avatarUrl}
                    size={44}
                  />
                  <div>
                    <strong>{c.profile.displayName}</strong>
                    <p>{c.body}</p>
                  </div>
                  {c.unread > 0 && <span className="unread">{c.unread}</span>}
                </button>
              ))}
              {inbox.data?.items.length === 0 && (
                <div className="empty">
                  <Icon name="message" size={30} />
                  <h3>No conversations yet.</h3>
                  <p className="small mute">
                    Open a connection’s profile to say hello.
                  </p>
                </div>
              )}
            </>
          ) : tab === "connections" ? (
            <>
              {connections.error && (
                <p className="err">{connections.error.message}</p>
              )}
              {connections.data?.items.map((c) => (
                <div className="connection-row" key={c.profile.address}>
                  <Link
                    href={`/u/${c.profile.username}`}
                    className="connection-person"
                  >
                    <Avatar
                      seed={c.profile.avatarSeed}
                      url={c.profile.avatarUrl}
                      size={40}
                    />
                    <div>
                      <strong>{c.profile.displayName}</strong>
                      <small>
                        {c.relation === "incoming"
                          ? "Wants to connect"
                          : c.relation === "outgoing"
                            ? "Request sent"
                            : "Connected"}
                      </small>
                    </div>
                  </Link>
                  <div className="feature-actions">
                    {c.relation === "incoming" ? (
                      <>
                        <button
                          disabled={busy}
                          className="mini-btn"
                          onClick={() => action(c.profile, "accept")}
                        >
                          Accept
                        </button>
                        <button
                          disabled={busy}
                          className="mini-btn quiet"
                          onClick={() => action(c.profile, "remove")}
                        >
                          Decline
                        </button>
                      </>
                    ) : c.relation === "connected" ? (
                      <>
                        <button
                          className="mini-btn"
                          onClick={() => choose(c.profile)}
                        >
                          Message
                        </button>
                        <button
                          disabled={busy}
                          className="mini-btn quiet"
                          onClick={() => action(c.profile, "remove")}
                        >
                          Remove
                        </button>
                      </>
                    ) : (
                      <button
                        disabled={busy}
                        className="mini-btn quiet"
                        onClick={() => action(c.profile, "remove")}
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </div>
              ))}
              {connections.data?.items.length === 0 && (
                <p className="inbox-note mute">
                  Your connections and pending requests will appear here.
                </p>
              )}
            </>
          ) : (
            <>
              {blocks.error && <p className="err">{blocks.error.message}</p>}
              {blocks.data?.items.map((p) => (
                <div className="connection-row" key={p.address}>
                  <strong>{p.displayName}</strong>
                  <button
                    disabled={busy}
                    className="mini-btn quiet"
                    onClick={() => action(p, "unblock")}
                  >
                    Unblock
                  </button>
                </div>
              ))}
              {blocks.data?.items.length === 0 && (
                <p className="inbox-note mute">No blocked members.</p>
              )}
            </>
          )}
        </aside>
        <section className="panel chat-panel">
          {peer ? (
            <>
              <div className="chat-heading">
                <div>
                  <span className="eyebrow">DIRECT MESSAGE</span>
                  <h3>
                    {peerName
                      ? `@${peerName}`
                      : `${peer.slice(0, 6)}…${peer.slice(-4)}`}
                  </h3>
                </div>
                {peerName && (
                  <Link
                    href={`/u/${encodeURIComponent(peerName)}`}
                    className="text-link"
                  >
                    View profile ↗
                  </Link>
                )}
              </div>
              <div className="chat-scroll" aria-live="polite">
                {thread.data?.nextBefore && (
                  <button
                    className="mini-btn quiet"
                    onClick={() => setBefore(thread.data!.nextBefore!)}
                  >
                    Older messages
                  </button>
                )}
                {before && (
                  <button className="mini-btn" onClick={() => setBefore("")}>
                    Back to latest
                  </button>
                )}
                {thread.isLoading && (
                  <p className="mute">Opening conversation…</p>
                )}
                {thread.error && <p className="err">{thread.error.message}</p>}
                {thread.data?.items.length === 0 && (
                  <div className="empty">
                    <Icon name="message" size={34} />
                    <h2>Break the ice.</h2>
                    <p className="mute">A thoughtful hello goes a long way.</p>
                  </div>
                )}
                {thread.data?.items.map((m) => (
                  <div
                    className="message-bubble"
                    data-own={m.sender === session.address}
                    key={m.id}
                  >
                    <p>{m.body}</p>
                    <time>
                      {new Date(m.createdAt).toLocaleString("en-US", {
                        month: "short",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                      {m.sender === session.address && m.readAt
                        ? " · Read"
                        : ""}
                    </time>
                  </div>
                ))}
              </div>
              {error && (
                <p className="err" role="alert">
                  {error}
                </p>
              )}
              <form className="message-compose" onSubmit={send}>
                <textarea
                  aria-label="Your message"
                  rows={2}
                  value={draft}
                  maxLength={2000}
                  placeholder="Say something worth connecting over…"
                  onChange={(e) => setDraft(e.target.value)}
                />
                <button
                  aria-label="Send message"
                  className="btn btn-buy"
                  disabled={busy || !draft.trim()}
                >
                  <Icon name="arrow" />
                </button>
              </form>
              <p className="chat-privacy">
                <Icon name="lock" size={12} />
                Private to participants. Server-stored, not end-to-end
                encrypted.
              </p>
            </>
          ) : (
            <div className="empty chat-empty">
              <div className="chat-orbit">
                <Icon name="message" size={46} />
              </div>
              <span className="eyebrow">A LITTLE LESS ANONYMOUS</span>
              <h2>More than an address.</h2>
              <p className="mute">
                Choose a conversation or discover someone new.
              </p>
              <Link className="btn btn-buy" href="/explore">
                Explore the community <Icon name="arrow" size={17} />
              </Link>
              {error && <p className="err">{error}</p>}
            </div>
          )}
        </section>
      </div>
    </>
  );
}
